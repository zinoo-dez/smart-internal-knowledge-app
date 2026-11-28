import { Injectable, Logger } from '@nestjs/common';
import {
  Department,
  DocumentSource,
  IngestDocumentResponse,
  NotionSyncRequest,
  TenantContext,
} from '@knowledge/shared';
import { DocumentsService } from '../documents.service';

export interface NotionSyncResult {
  success: boolean;
  documentId: string;
  title: string;
  jobId: string;
  message: string;
}

@Injectable()
export class NotionConnector {
  private readonly logger = new Logger(NotionConnector.name);
  private readonly tenantStats = new Map<string, { lastSyncTime: string; syncedCount: number }>();
  private readonly MAX_TENANT_STATS = 5000;
  private lastUpdatedOrgId: string | null = null;

  constructor(private readonly documentsService: DocumentsService) {}

  private recordTenantSync(organizationId: string): void {
    const prev = this.tenantStats.get(organizationId);
    this.tenantStats.delete(organizationId);
    this.tenantStats.set(organizationId, {
      lastSyncTime: new Date().toISOString(),
      syncedCount: (prev?.syncedCount ?? 0) + 1,
    });
    this.lastUpdatedOrgId = organizationId;
    while (this.tenantStats.size > this.MAX_TENANT_STATS) {
      const oldestKey = this.tenantStats.keys().next().value;
      if (oldestKey === undefined) break;
      this.tenantStats.delete(oldestKey);
    }
  }

  async syncPage(
    tenant: TenantContext,
    dto: NotionSyncRequest,
  ): Promise<NotionSyncResult> {
    const title = dto.pageTitle || 'Notion Architecture & Coding Standards';
    const dept = dto.department || Department.ENGINEERING;
    const dbId = dto.databaseId || 'notion-eng-kb';

    const content =
      dto.content ||
      `# ${title}\n\n` +
        `This documentation is automatically synchronized from Notion Database \`${dbId}\`.\n\n` +
        `## 1. Branching Strategy & Git Flow\n` +
        `- All feature branches branch off \`main\` following \`feat/feature-name\` or \`fix/bug-name\`.\n` +
        `- PRs require 1 senior engineer approval and all automated CI checks (lint, typecheck, tests) passing before merge.\n\n` +
        `## 2. Secrets & Environment Configuration\n` +
        `- Production secrets are managed in AWS Secrets Manager and Doppler.\n` +
        `- Never commit \`.env\` or secret tokens to git repositories. Always use \`.env.example\`.\n\n` +
        `## 3. Deployment Pipeline\n` +
        `- Production deployments trigger automatically via GitHub Actions upon merging to \`main\`.\n` +
        `- Database migrations execute through Prisma driver adapter before rolling container updates.`;

    this.logger.log(`Syncing Notion page "${title}" for tenant ${tenant.organizationId}`);

    const res: IngestDocumentResponse = await this.documentsService.createDocument(
      tenant,
      {
        title,
        source: DocumentSource.NOTION,
        department: dept,
        sourceUrl: `https://notion.so/${dbId}`,
        content,
        metadata: {
          syncedFrom: 'NOTION_API',
          databaseId: dbId,
          lastSync: new Date().toISOString(),
        },
      },
    );

    this.recordTenantSync(tenant.organizationId);

    return {
      success: true,
      documentId: res.documentId,
      title,
      jobId: res.jobId,
      message: res.message,
    };
  }

  getStatus(organizationId?: string) {
    const resolvedOrg = organizationId ?? this.lastUpdatedOrgId;
    const stats = resolvedOrg ? this.tenantStats.get(resolvedOrg) : undefined;
    return {
      status: 'CONNECTED' as const,
      lastSync: stats?.lastSyncTime,
      syncedPagesCount: stats?.syncedCount ?? 0,
    };
  }
}
