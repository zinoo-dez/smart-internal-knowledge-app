import { Injectable, Logger } from '@nestjs/common';
import {
  Department,
  DocumentSource,
  IngestDocumentResponse,
  SlackWebhookPayload,
  TenantContext,
} from '@knowledge/shared';
import { DocumentsService } from '../documents.service';

export interface SlackWebhookResult {
  ok: boolean;
  challenge?: string;
  documentId?: string;
  message: string;
}

@Injectable()
export class SlackConnector {
  private readonly logger = new Logger(SlackConnector.name);
  private readonly tenantStats = new Map<string, { lastMessageTime: string; messageCount: number }>();
  private readonly MAX_TENANT_STATS = 5000;
  private lastUpdatedOrgId: string | null = null;

  constructor(private readonly documentsService: DocumentsService) {}

  private recordTenantMessage(organizationId: string): void {
    const prev = this.tenantStats.get(organizationId);
    this.tenantStats.delete(organizationId);
    this.tenantStats.set(organizationId, {
      lastMessageTime: new Date().toISOString(),
      messageCount: (prev?.messageCount ?? 0) + 1,
    });
    this.lastUpdatedOrgId = organizationId;
    while (this.tenantStats.size > this.MAX_TENANT_STATS) {
      const oldestKey = this.tenantStats.keys().next().value;
      if (oldestKey === undefined) break;
      this.tenantStats.delete(oldestKey);
    }
  }

  async handleWebhook(
    tenant: TenantContext,
    payload: SlackWebhookPayload,
  ): Promise<SlackWebhookResult> {
    // 1. Handle Slack URL verification challenge handshake
    if (payload.type === 'url_verification' && payload.challenge) {
      this.logger.log('Responding to Slack Events API URL verification challenge');
      return {
        ok: true,
        challenge: payload.challenge,
        message: 'Slack challenge verified',
      };
    }

    const channel = payload.channel || 'engineering-announcements';
    const text =
      payload.text ||
      'Deployment of v2.4.0 completed successfully. Zero downtime migration verified.';
    const dept = payload.department || Department.ENGINEERING;
    const user = payload.user || 'slack-bot';

    const title = `Slack Knowledge Share [#${channel}]`;
    const content =
      `# Archived Slack Message from #${channel}\n\n` +
      `**Author:** @${user}\n` +
      `**Channel:** #${channel}\n` +
      `**Timestamp:** ${new Date().toISOString()}\n\n` +
      `---\n\n` +
      `${text}`;

    this.logger.log(
      `Ingesting Slack message from channel #${channel} for tenant ${tenant.organizationId}`,
    );

    const res: IngestDocumentResponse = await this.documentsService.createDocument(
      tenant,
      {
        title,
        source: DocumentSource.SLACK,
        department: dept,
        sourceUrl: `https://slack.com/archives/${channel}`,
        content,
        metadata: {
          syncedFrom: 'SLACK_WEBHOOK',
          channel,
          author: user,
          ingestedAt: new Date().toISOString(),
        },
      },
    );

    this.recordTenantMessage(tenant.organizationId);

    return {
      ok: true,
      documentId: res.documentId,
      message: `Slack message indexed into knowledge base under ${title}`,
    };
  }

  getStatus(organizationId?: string) {
    const resolvedOrg = organizationId ?? this.lastUpdatedOrgId;
    const stats = resolvedOrg ? this.tenantStats.get(resolvedOrg) : undefined;
    return {
      status: 'CONNECTED' as const,
      lastSync: stats?.lastMessageTime,
      channelName: '#engineering-announcements',
      syncedMessagesCount: stats?.messageCount ?? 0,
    };
  }
}
