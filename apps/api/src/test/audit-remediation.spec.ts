import { EventEmitter } from 'events';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { BadRequestException, ForbiddenException } from '@nestjs/common';
import {
  AuditAction,
  Department,
  DocumentSource,
  FeedbackType,
  IngestionStatus,
  McpTransport,
  TenantContext,
  UserRole,
} from '@knowledge/shared';
import { AuthService } from '../modules/auth/auth.service';
import { McpService } from '../modules/mcp/services/mcp.service';
import { McpController } from '../modules/mcp/mcp.controller';
import { McpClientManagerService } from '../modules/mcp/services/mcp-client-manager.service';
import { AuditLogService } from '../modules/audit/audit-log.service';
import { NotionConnector } from '../modules/documents/connectors/notion.connector';
import { ConfluenceConnector } from '../modules/documents/connectors/confluence.connector';
import { SlackConnector } from '../modules/documents/connectors/slack.connector';
import { ConnectorsController } from '../modules/documents/connectors/connectors.controller';
import { SlackEventsController } from '../modules/documents/connectors/slack-events.controller';
import { SyncSchedulerService } from '../modules/documents/services/sync-scheduler.service';
import { DocumentsService } from '../modules/documents/documents.service';
import { FeedbackService } from '../modules/feedback/feedback.service';
import { RagAgentService } from '../modules/chat/rag-agent.service';
import { ChatCompletionDto } from '../modules/chat/dto/chat-completion.dto';
import { PrismaService } from '../modules/prisma/prisma.service';

const tenantA: TenantContext = {
  organizationId: 'org-alpha',
  userId: 'user-alpha-1',
  userRole: UserRole.ADMIN,
  userEmail: 'admin@alpha.internal',
  department: Department.ENGINEERING,
};

const tenantB: TenantContext = {
  organizationId: 'org-beta',
  userId: 'user-beta-1',
  userRole: UserRole.ADMIN,
  userEmail: 'admin@beta.internal',
  department: Department.HR,
};

describe('Phase 41 Audit Remediation Regression Suite', () => {
  const savedNodeEnv = process.env.NODE_ENV;
  const savedDemoEnabled = process.env.DEMO_AUTH_ENABLED;
  const savedClerkSecret = process.env.CLERK_SECRET_KEY;

  beforeEach(() => {
    delete process.env.DEMO_AUTH_ENABLED;
    delete process.env.CLERK_SECRET_KEY;
  });

  afterEach(() => {
    if (savedNodeEnv === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = savedNodeEnv;
    if (savedDemoEnabled === undefined) delete process.env.DEMO_AUTH_ENABLED;
    else process.env.DEMO_AUTH_ENABLED = savedDemoEnabled;
    if (savedClerkSecret === undefined) delete process.env.CLERK_SECRET_KEY;
    else process.env.CLERK_SECRET_KEY = savedClerkSecret;
  });

  describe('Critical 1: AuthService production fail-closed & bounded tenant context cache', () => {
    it('fails closed in NODE_ENV=production even when CLERK_SECRET_KEY is sk_test_ or unset unless explicitly opted in', () => {
      const auth = new AuthService({ client: {} } as unknown as PrismaService);
      process.env.NODE_ENV = 'production';
      process.env.CLERK_SECRET_KEY = 'sk_test_staging_key';
      delete process.env.DEMO_AUTH_ENABLED;

      expect(() => auth.issueDemoSessionToken()).toThrow(ForbiddenException);

      process.env.DEMO_AUTH_ENABLED = 'true';
      const issued = auth.issueDemoSessionToken();
      expect(auth.verifyDemoSessionToken(issued.token)).not.toBeNull();
    });

    it('caches resolved TenantContext across repeated requests and syncs organizationId on Clerk org switch', async () => {
      const orgUpsert = vi
        .fn()
        .mockResolvedValueOnce({ id: 'org-db-1', clerkOrgId: 'clerk-org-1' })
        .mockResolvedValueOnce({ id: 'org-db-2', clerkOrgId: 'clerk-org-2' });
      const userUpsert = vi
        .fn()
        .mockResolvedValueOnce({
          id: 'u-1',
          organizationId: 'org-db-1',
          email: 'alice@acme.io',
          role: UserRole.ADMIN,
          department: Department.ALL,
        })
        .mockResolvedValueOnce({
          id: 'u-1',
          organizationId: 'org-db-2',
          email: 'alice@acme.io',
          role: UserRole.ADMIN,
          department: Department.ALL,
        });

      const auth = new AuthService({
        client: {
          organization: { upsert: orgUpsert },
          user: { upsert: userUpsert },
        },
      } as unknown as PrismaService);

      const first = await auth.resolveTenantContext({
        clerkUserId: 'clerk-u-1',
        clerkOrgId: 'clerk-org-1',
        email: 'alice@acme.io',
        role: UserRole.ADMIN,
      });
      const cached = await auth.resolveTenantContext({
        clerkUserId: 'clerk-u-1',
        clerkOrgId: 'clerk-org-1',
        email: 'alice@acme.io',
        role: UserRole.ADMIN,
      });

      expect(first).toEqual(cached);
      expect(orgUpsert).toHaveBeenCalledTimes(1);
      expect(userUpsert).toHaveBeenCalledTimes(1);

      // Switching Clerk orgs must bypass cache for org-1 and sync organizationId in user.upsert.update
      const switched = await auth.resolveTenantContext({
        clerkUserId: 'clerk-u-1',
        clerkOrgId: 'clerk-org-2',
        email: 'alice@acme.io',
        role: UserRole.ADMIN,
      });
      expect(switched.organizationId).toBe('org-db-2');
      expect(userUpsert).toHaveBeenLastCalledWith(
        expect.objectContaining({
          update: expect.objectContaining({ organizationId: 'org-db-2' }),
        }),
      );
    });
  });

  describe('Critical 2: MCP decrypted headers forwarding & audit logging', () => {
    it('decrypts AES-256-GCM envSecrets in getExecutionContext() and forwards headers in McpController.executeTool()', async () => {
      const prismaMock = {
        client: {
          mcpServer: {
            findFirst: vi.fn(),
          },
        },
      };
      const mcpService = new McpService(prismaMock as unknown as PrismaService);
      const encrypted = mcpService.encryptSecrets({
        Authorization: 'Bearer super-secret-mcp-token',
      });

      prismaMock.client.mcpServer.findFirst.mockResolvedValueOnce({
        id: 'srv-custom-1',
        organizationId: tenantA.organizationId,
        transport: McpTransport.SSE,
        endpointUrl: 'https://mcp.partner.example/sse',
        envSecrets: encrypted,
      });

      const execCtx = await mcpService.getExecutionContext(tenantA, 'srv-custom-1');
      expect(execCtx).toEqual({
        transport: McpTransport.SSE,
        endpointUrl: 'https://mcp.partner.example/sse',
        headers: { Authorization: 'Bearer super-secret-mcp-token' },
      });

      const authorizeSpy = vi
        .spyOn(mcpService, 'authorizeToolExecution')
        .mockResolvedValueOnce({
          id: 'tool-1',
          serverId: 'srv-custom-1',
          name: 'query_inventory',
          description: 'Query inventory',
          inputSchema: { type: 'object' },
          isEnabled: true,
          requireApproval: false,
          createdAt: new Date().toISOString(),
        });
      const getCtxSpy = vi.spyOn(mcpService, 'getExecutionContext').mockResolvedValueOnce(execCtx);
      const clientManagerMock = {
        executeTool: vi.fn().mockResolvedValueOnce({
          toolName: 'query_inventory',
          latencyMs: 42,
          result: { stock: 99 },
        }),
      };
      const auditMock = { recordEvent: vi.fn().mockResolvedValueOnce(undefined) };

      const controller = new McpController(
        mcpService,
        clientManagerMock as unknown as McpClientManagerService,
        auditMock as unknown as AuditLogService,
      );

      await controller.executeTool(tenantA, {
        serverId: 'srv-custom-1',
        toolName: 'query_inventory',
        arguments: { sku: 'SKU-1' },
      });

      expect(authorizeSpy).toHaveBeenCalledTimes(1);
      expect(getCtxSpy).toHaveBeenCalledWith(tenantA, 'srv-custom-1');
      expect(clientManagerMock.executeTool).toHaveBeenCalledWith(
        {
          serverId: 'srv-custom-1',
          toolName: 'query_inventory',
          arguments: { sku: 'SKU-1' },
        },
        execCtx,
      );
      expect(auditMock.recordEvent).toHaveBeenCalledWith(
        expect.objectContaining({
          organizationId: tenantA.organizationId,
          action: AuditAction.MCP_TOOL_EXECUTED,
        }),
      );
    });
  });

  describe('High 3: Cross-tenant connector status & cron scheduler isolation', () => {
    it('isolates Notion, Confluence, Slack, and SyncScheduler status strictly by organizationId', async () => {
      const docsMock = {
        createDocument: vi.fn().mockResolvedValue({
          documentId: 'doc-1',
          status: IngestionStatus.PENDING,
          jobId: 'job-1',
          message: 'queued',
        }),
      };
      const notion = new NotionConnector(docsMock as unknown as DocumentsService);
      const confluence = new ConfluenceConnector(docsMock as unknown as DocumentsService);
      const slack = new SlackConnector(docsMock as unknown as DocumentsService);
      const scheduler = new SyncSchedulerService(
        {
          client: {
            document: {
              count: vi.fn().mockResolvedValue(0),
              findMany: vi.fn().mockResolvedValue([]),
            },
          },
        } as unknown as PrismaService,
        notion,
      );
      const controller = new ConnectorsController(notion, confluence, slack, scheduler);

      await notion.syncPage(tenantA, { pageTitle: 'Alpha Spec' });
      await confluence.syncSpace(tenantA, { spaceKey: 'ALPHA' });
      await slack.handleWebhook(tenantA, { channel: 'alpha', text: 'Release shipped' });
      await scheduler.runScheduledSync(tenantA);

      const statusA = await controller.getStatus(tenantA);
      const statusB = await controller.getStatus(tenantB);

      expect(statusA.notion.syncedPagesCount).toBe(1);
      expect(statusA.confluence?.syncedPagesCount).toBe(1);
      expect(statusA.slack.syncedMessagesCount).toBe(1);
      expect(statusA.schedule?.lastRunAt).toBeDefined();

      // Tenant B must NEVER observe Tenant A's sync counts or timestamps
      expect(statusB.notion.syncedPagesCount).toBe(0);
      expect(statusB.notion.lastSync).toBeUndefined();
      expect(statusB.confluence?.syncedPagesCount).toBe(0);
      expect(statusB.confluence?.lastSync).toBeUndefined();
      expect(statusB.slack.syncedMessagesCount).toBe(0);
      expect(statusB.slack.lastSync).toBeUndefined();
      expect(statusB.schedule?.lastRunAt).toBeUndefined();
    });
  });

  describe('High 5, 6, 7 & 8: Sync idempotency, Feedback dedup, QueryLog reconciliation & DTO caps', () => {
    it('updates existing NOTION document in place instead of duplicating rows on repeated sync', async () => {
      const prismaMock = {
        client: {
          document: {
            findFirst: vi.fn().mockResolvedValueOnce({ id: 'existing-doc-99' }),
            update: vi.fn().mockResolvedValueOnce({ id: 'existing-doc-99' }),
            create: vi.fn(),
            findMany: vi.fn().mockResolvedValueOnce([]),
          },
        },
      };
      const queueMock = {
        enqueueDocument: vi.fn().mockResolvedValueOnce({ jobId: 'job-existing-doc-99', mode: 'inline' }),
      };
      const service = new DocumentsService(
        prismaMock as unknown as PrismaService,
        { processDocument: vi.fn() } as unknown as any,
        { sanitizeText: (t: string) => t } as unknown as any,
        undefined,
        undefined,
        queueMock as unknown as any,
      );

      const res = await service.createDocument(tenantA, {
        title: 'Engineering Runbook',
        source: DocumentSource.NOTION,
        department: Department.ENGINEERING,
        content: 'Updated runbook content',
      });

      expect(res.documentId).toBe('existing-doc-99');
      expect(prismaMock.client.document.update).toHaveBeenCalledTimes(1);
      expect(prismaMock.client.document.create).not.toHaveBeenCalled();

      // listDocuments enforces bounded `take`
      await service.listDocuments(tenantA);
      expect(prismaMock.client.document.findMany).toHaveBeenCalledWith(
        expect.objectContaining({ take: 200 }),
      );
    });

    it('updates existing feedback record instead of allowing duplicate spam votes per (queryLogId, userId)', async () => {
      const prismaMock = {
        client: {
          queryLog: {
            findUnique: vi.fn().mockResolvedValue({ id: 'log-1', organizationId: tenantA.organizationId }),
          },
          feedback: {
            findFirst: vi.fn().mockResolvedValueOnce({ id: 'fb-existing-1' }),
            update: vi.fn().mockResolvedValueOnce({ id: 'fb-existing-1' }),
            create: vi.fn(),
          },
        },
      };

      const feedbackService = new FeedbackService(prismaMock as unknown as PrismaService);
      const res = await feedbackService.submitFeedback(tenantA, {
        queryLogId: 'log-1',
        feedbackType: FeedbackType.THUMBS_DOWN,
        comment: 'Changed my vote',
      });

      expect(res).toEqual({ success: true, feedbackId: 'fb-existing-1' });
      expect(prismaMock.client.feedback.update).toHaveBeenCalledTimes(1);
      expect(prismaMock.client.feedback.create).not.toHaveBeenCalled();
    });

    it('reconciles QueryLog.conversationId with the real created Conversation.id on first turn', async () => {
      const updateManySpy = vi.fn().mockResolvedValue({ count: 1 });
      const prismaMock = {
        client: {
          queryLog: {
            create: vi.fn().mockResolvedValue({ id: 'real-qlog-1' }),
            updateMany: updateManySpy,
          },
        },
      };
      const agentToolsMock = {
        searchKnowledgeBase: vi.fn().mockResolvedValue([]),
        lookupTeamContact: vi.fn().mockResolvedValue({
          name: 'IT Desk',
          role: 'Support',
          department: 'IT',
          email: 'it@company.internal',
          slackHandle: '@it',
        }),
      };
      const conversationsMock = {
        saveTurn: vi.fn().mockResolvedValue('real-conv-uuid-777'),
      };

      const rag = new RagAgentService(
        prismaMock as unknown as PrismaService,
        agentToolsMock as unknown as any,
        conversationsMock as unknown as any,
      );

      const res = Object.assign(new EventEmitter(), {
        setHeader: vi.fn(),
        flushHeaders: vi.fn(),
        write: vi.fn(),
        end: vi.fn(),
        writableEnded: false,
      });

      await rag.streamChat(
        tenantA,
        { messages: [{ role: 'user', content: 'unknown policy question' }] },
        res as unknown as any,
      );

      expect(updateManySpy).toHaveBeenCalledWith({
        where: { id: 'real-qlog-1', organizationId: tenantA.organizationId },
        data: { conversationId: 'real-conv-uuid-777' },
      });
    });

    it('rejects empty or oversized ChatCompletionDto payloads and malformed Slack webhook envelopes', async () => {
      const emptyDto = plainToInstance(ChatCompletionDto, { messages: [] });
      const emptyErrors = await validate(emptyDto);
      expect(emptyErrors.length).toBeGreaterThan(0);

      const hugeDto = plainToInstance(ChatCompletionDto, {
        messages: Array.from({ length: 55 }, () => ({ role: 'user', content: 'hi' })),
      });
      const hugeErrors = await validate(hugeDto);
      expect(hugeErrors.length).toBeGreaterThan(0);

      const slackController = new SlackEventsController({
        handleSlackEvent: vi.fn(),
      } as unknown as any);
      expect(Reflect.getMetadata('THROTTLER:LIMITdefault', slackController.handleSlackEvents)).toBe(60);
      await expect(
        slackController.handleSlackEvents(null as unknown as any),
      ).rejects.toThrow(BadRequestException);
    });
  });
});
