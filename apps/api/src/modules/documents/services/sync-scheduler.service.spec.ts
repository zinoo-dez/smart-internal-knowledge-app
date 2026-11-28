import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Department, DocumentSource, TenantContext, UserRole } from '@knowledge/shared';
import { PrismaService } from '../../prisma/prisma.service';
import { NotionConnector } from '../connectors/notion.connector';
import { SyncSchedulerService } from './sync-scheduler.service';

describe('SyncSchedulerService (Scheduled SaaS Sync & Stale Document Tracking)', () => {
  let service: SyncSchedulerService;
  let mockPrisma: {
    client: {
      document: {
        count: ReturnType<typeof vi.fn>;
        findMany: ReturnType<typeof vi.fn>;
      };
    };
  };
  let mockNotionConnector: {
    syncPage: ReturnType<typeof vi.fn>;
  };

  const tenantAlpha: TenantContext = {
    organizationId: 'org-alpha-sync',
    userId: 'admin-alpha',
    userRole: UserRole.ADMIN,
    userEmail: 'admin@alpha.internal',
    department: Department.ALL,
  };

  beforeEach(() => {
    vi.useFakeTimers();
    mockPrisma = {
      client: {
        document: {
          count: vi.fn().mockResolvedValue(4),
          findMany: vi.fn().mockResolvedValue([]),
        },
      },
    };
    mockNotionConnector = {
      syncPage: vi.fn().mockResolvedValue({
        success: true,
        documentId: 'doc-synced',
        title: 'Synced Page',
        chunksCount: 3,
      }),
    };

    service = new SyncSchedulerService(
      mockPrisma as unknown as PrismaService,
      mockNotionConnector as unknown as NotionConnector,
    );
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('computes 180-day stale count scoped to tenant and schedules next 02:00 UTC run on the same day when before 02:00 UTC', async () => {
    vi.setSystemTime(new Date('2026-11-28T01:15:00.000Z'));

    const status = await service.getScheduleStatus(tenantAlpha);

    expect(status).toEqual({
      enabled: true,
      cronSchedule: '0 2 * * *',
      lastRunAt: undefined,
      nextRunAt: '2026-11-28T02:00:00.000Z',
      staleDocumentsCount: 4,
    });

    expect(mockPrisma.client.document.count).toHaveBeenCalledTimes(1);
    const callArg = mockPrisma.client.document.count.mock.calls[0]?.[0] as {
      where: { organizationId: string; updatedAt: { lt: Date } };
    };
    expect(callArg.where.organizationId).toBe('org-alpha-sync');
    const expectedThreshold = new Date('2026-11-28T01:15:00.000Z').getTime() - 180 * 24 * 60 * 60 * 1000;
    expect(callArg.where.updatedAt.lt.getTime()).toBe(expectedThreshold);
  });

  it('rolls nextRunAt to tomorrow 02:00 UTC when current time is at or past 02:00 UTC', async () => {
    vi.setSystemTime(new Date('2026-11-28T02:00:00.000Z'));

    const status = await service.getScheduleStatus(tenantAlpha);

    expect(status.nextRunAt).toBe('2026-11-29T02:00:00.000Z');
  });

  it('syncs tenant Notion documents with metadata databaseId fallback, skips Google Drive docs, and records lastRunAt', async () => {
    vi.setSystemTime(new Date('2026-11-28T05:30:00.000Z'));
    mockPrisma.client.document.findMany.mockResolvedValueOnce([
      {
        id: 'doc-1',
        title: 'Engineering Runbook',
        source: DocumentSource.NOTION,
        department: Department.ENGINEERING,
        metadata: { databaseId: 'db-eng-99' },
      },
      {
        id: 'doc-2',
        title: 'Company Policies',
        source: DocumentSource.NOTION,
        department: Department.HR,
        metadata: null,
      },
      {
        id: 'doc-3',
        title: 'Q4 Budget Sheet',
        source: DocumentSource.GOOGLE_DRIVE,
        department: Department.OPERATIONS,
        metadata: null,
      },
    ]);
    mockPrisma.client.document.count.mockResolvedValueOnce(1);

    const result = await service.runScheduledSync(tenantAlpha);

    expect(result).toEqual({
      success: true,
      syncedCount: 2,
      staleCount: 1,
    });

    expect(mockPrisma.client.document.findMany).toHaveBeenCalledWith({
      where: {
        organizationId: 'org-alpha-sync',
        source: { in: [DocumentSource.NOTION, DocumentSource.GOOGLE_DRIVE] },
      },
    });
    expect(mockNotionConnector.syncPage).toHaveBeenCalledTimes(2);
    expect(mockNotionConnector.syncPage).toHaveBeenNthCalledWith(1, tenantAlpha, {
      databaseId: 'db-eng-99',
      pageTitle: 'Engineering Runbook',
      department: Department.ENGINEERING,
    });
    expect(mockNotionConnector.syncPage).toHaveBeenNthCalledWith(2, tenantAlpha, {
      databaseId: 'cron-workspace',
      pageTitle: 'Company Policies',
      department: Department.HR,
    });

    const postStatus = await service.getScheduleStatus(tenantAlpha);
    expect(postStatus.lastRunAt).toBe('2026-11-28T05:30:00.000Z');
  });

  it('returns syncedCount 0 cleanly when tenant has no connected SaaS documents', async () => {
    vi.setSystemTime(new Date('2026-11-28T06:00:00.000Z'));
    mockPrisma.client.document.findMany.mockResolvedValueOnce([]);
    mockPrisma.client.document.count.mockResolvedValueOnce(0);

    const result = await service.runScheduledSync(tenantAlpha);

    expect(result).toEqual({
      success: true,
      syncedCount: 0,
      staleCount: 0,
    });
    expect(mockNotionConnector.syncPage).not.toHaveBeenCalled();
  });

  it('propagates Notion sync failures without falsely updating lastRunAt', async () => {
    vi.setSystemTime(new Date('2026-11-28T06:00:00.000Z'));
    mockPrisma.client.document.findMany.mockResolvedValueOnce([
      {
        id: 'doc-fail',
        title: 'Broken Notion Page',
        source: DocumentSource.NOTION,
        department: Department.ALL,
        metadata: { databaseId: 'db-1' },
      },
    ]);
    mockNotionConnector.syncPage.mockRejectedValueOnce(new Error('Notion API 503 Unavailable'));

    await expect(service.runScheduledSync(tenantAlpha)).rejects.toThrow(
      'Notion API 503 Unavailable',
    );

    const status = await service.getScheduleStatus(tenantAlpha);
    expect(status.lastRunAt).toBeUndefined();
  });
});
