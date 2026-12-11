import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { createHash, randomUUID } from 'node:crypto';
import Redis from 'ioredis';
import {
  AuditAction,
  CreateTicketParams,
  PendingActionPayload,
  TenantContext,
} from '@knowledge/shared';
import { McpService } from '../../mcp/services/mcp.service';
import { McpClientManagerService } from '../../mcp/services/mcp-client-manager.service';
import { AuditLogService } from '../../audit/audit-log.service';
import { AgentToolsService } from '../tools/agent-tools.service';

export type PendingActionKind = 'mcp' | 'ticket';

export interface StoredPendingAction {
  actionId: string;
  organizationId: string;
  userId: string;
  kind: PendingActionKind;
  serverId?: string;
  toolName: string;
  args: Record<string, unknown>;
  argsHash: string;
  summary: string;
  expiresAtMs: number;
  expiresAt: string;
}

export interface CreatePendingActionInput {
  kind: PendingActionKind;
  serverId?: string;
  toolName: string;
  args: Record<string, unknown>;
  summary: string;
  ttlSeconds?: number;
}

export interface ConfirmedActionResult {
  actionId: string;
  toolName: string;
  latencyMs: number;
  result: unknown;
  message: string;
}

@Injectable()
export class HitlActionService {
  private readonly logger = new Logger(HitlActionService.name);
  private readonly DEFAULT_TTL_SECONDS = 300;
  private readonly MAX_IN_MEMORY_ACTIONS = 1000;
  private readonly memoryStore = new Map<string, StoredPendingAction>();
  private readonly redis: Redis | null = null;

  constructor(
    @Optional() private readonly mcpService?: McpService,
    @Optional() private readonly mcpClientManager?: McpClientManagerService,
    @Optional() private readonly agentToolsService?: AgentToolsService,
    @Optional() private readonly auditLogService?: AuditLogService,
  ) {
    if (process.env.REDIS_URL && process.env.NODE_ENV !== 'test') {
      try {
        this.redis = new Redis(process.env.REDIS_URL, {
          maxRetriesPerRequest: 1,
          lazyConnect: true,
        });
      } catch {
        this.redis = null;
      }
    }
  }

  private getRedisKey(actionId: string): string {
    return `ai_action_confirm:${actionId}`;
  }

  public canonicalizeArgsHash(args: Record<string, unknown>): string {
    const sortedKeys = Object.keys(args).sort();
    const canonical: Record<string, unknown> = {};
    for (const key of sortedKeys) {
      canonical[key] = args[key];
    }
    return createHash('sha256').update(JSON.stringify(canonical)).digest('hex');
  }

  private pruneExpiredMemory(now: number = Date.now()): void {
    for (const [key, item] of this.memoryStore.entries()) {
      if (now >= item.expiresAtMs) {
        this.memoryStore.delete(key);
      }
    }
    while (this.memoryStore.size >= this.MAX_IN_MEMORY_ACTIONS) {
      const oldest = this.memoryStore.keys().next().value;
      if (!oldest) break;
      this.memoryStore.delete(oldest);
    }
  }

  public async createPendingAction(
    tenant: TenantContext,
    input: CreatePendingActionInput,
  ): Promise<PendingActionPayload> {
    const ttlSeconds = input.ttlSeconds ?? this.DEFAULT_TTL_SECONDS;
    const actionId = randomUUID();
    const expiresAtMs = Date.now() + ttlSeconds * 1000;
    const expiresAt = new Date(expiresAtMs).toISOString();
    const argsHash = this.canonicalizeArgsHash(input.args);

    const record: StoredPendingAction = {
      actionId,
      organizationId: tenant.organizationId,
      userId: tenant.userId,
      kind: input.kind,
      serverId: input.serverId,
      toolName: input.toolName,
      args: input.args,
      argsHash,
      summary: input.summary,
      expiresAtMs,
      expiresAt,
    };

    if (this.redis) {
      try {
        await this.redis.set(
          this.getRedisKey(actionId),
          JSON.stringify(record),
          'EX',
          ttlSeconds,
        );
      } catch (err: unknown) {
        this.logger.warn(
          `Redis unavailable for HITL token storage; using bounded memory store: ${err instanceof Error ? err.message : String(err)}`,
        );
        this.pruneExpiredMemory();
        this.memoryStore.set(actionId, record);
      }
    } else {
      this.pruneExpiredMemory();
      this.memoryStore.set(actionId, record);
    }

    return {
      action_id: actionId,
      summary: input.summary,
      args_preview: input.args,
      expires_at: expiresAt,
    };
  }

  private async getRecordWithoutConsume(actionId: string): Promise<StoredPendingAction | null> {
    if (this.redis) {
      try {
        const raw = await this.redis.get(this.getRedisKey(actionId));
        if (raw) {
          return JSON.parse(raw) as StoredPendingAction;
        }
      } catch {
        // fall through to memoryStore
      }
    }
    return this.memoryStore.get(actionId) ?? null;
  }

  private async consumeRecordAtomically(actionId: string): Promise<StoredPendingAction | null> {
    if (this.redis) {
      try {
        const raw = await this.redis.getdel(this.getRedisKey(actionId));
        if (raw) {
          return JSON.parse(raw) as StoredPendingAction;
        }
      } catch {
        // fall through to memoryStore
      }
    }
    const existing = this.memoryStore.get(actionId) ?? null;
    if (existing) {
      this.memoryStore.delete(actionId);
    }
    return existing;
  }

  public async confirmAndConsume(
    tenant: TenantContext,
    actionId: string,
  ): Promise<ConfirmedActionResult> {
    const startTime = Date.now();
    // Peek first to verify ownership before consuming so another user cannot burn a victim's token
    const peeked = await this.getRecordWithoutConsume(actionId);
    if (!peeked) {
      throw new NotFoundException('Pending action not found, already consumed, or expired.');
    }

    if (
      peeked.organizationId !== tenant.organizationId ||
      peeked.userId !== tenant.userId
    ) {
      throw new ForbiddenException(
        'Access denied: pending action belongs to a different user or organization.',
      );
    }

    if (Date.now() >= peeked.expiresAtMs) {
      await this.consumeRecordAtomically(actionId);
      throw new BadRequestException('Pending action token has expired (TTL 300s).');
    }

    // Atomic single-use consume
    const record = await this.consumeRecordAtomically(actionId);
    if (!record) {
      throw new NotFoundException('Pending action was already consumed.');
    }

    if (record.kind === 'mcp') {
      if (!record.serverId || !this.mcpService || !this.mcpClientManager) {
        throw new BadRequestException('MCP execution services are unavailable.');
      }

      await this.mcpService.authorizeToolExecution(
        tenant,
        record.serverId,
        record.toolName,
      );
      const remoteCtx =
        typeof this.mcpService.getExecutionContext === 'function'
          ? await this.mcpService.getExecutionContext(tenant, record.serverId)
          : await this.mcpService.findServer(tenant, record.serverId).then((server) => ({
              transport: server.transport,
              endpointUrl: server.endpointUrl,
            }));

      const execResult = await this.mcpClientManager.executeTool(
        {
          serverId: record.serverId,
          toolName: record.toolName,
          arguments: record.args,
        },
        remoteCtx,
      );

      if (this.auditLogService) {
        await this.auditLogService.recordEvent({
          organizationId: tenant.organizationId,
          userId: tenant.userId,
          action: AuditAction.MCP_TOOL_EXECUTED,
          resource: `McpServer:${record.serverId}:${record.toolName}`,
          details: {
            actionId: record.actionId,
            serverId: record.serverId,
            toolName: record.toolName,
            argsHash: record.argsHash,
            latencyMs: execResult.latencyMs,
          },
        });
      }

      return {
        actionId: record.actionId,
        toolName: record.toolName,
        latencyMs: execResult.latencyMs,
        result: execResult.result,
        message: `Action confirmed: Executed ${record.toolName} (${execResult.latencyMs}ms).`,
      };
    }

    if (record.kind === 'ticket') {
      if (!this.agentToolsService) {
        throw new BadRequestException('Ticket tool service is unavailable.');
      }
      const ticketParams: CreateTicketParams = {
        title: String(record.args.title || 'Support Request'),
        description: String(record.args.description || ''),
        priority: (['LOW', 'MEDIUM', 'HIGH'].includes(String(record.args.priority))
          ? String(record.args.priority)
          : 'MEDIUM') as CreateTicketParams['priority'],
        category: (['IT', 'HR', 'OPS'].includes(String(record.args.category))
          ? String(record.args.category)
          : 'IT') as CreateTicketParams['category'],
      };
      const ticketRes = await this.agentToolsService.createInternalTicket(
        tenant,
        ticketParams,
      );
      const latencyMs = Date.now() - startTime;

      if (this.auditLogService) {
        await this.auditLogService.recordEvent({
          organizationId: tenant.organizationId,
          userId: tenant.userId,
          action: AuditAction.MCP_TOOL_EXECUTED,
          resource: `InProcessTool:create_internal_ticket:${ticketRes.ticketId}`,
          details: {
            actionId: record.actionId,
            toolName: record.toolName,
            argsHash: record.argsHash,
            latencyMs,
          },
        });
      }

      return {
        actionId: record.actionId,
        toolName: record.toolName,
        latencyMs,
        result: ticketRes,
        message: ticketRes.message,
      };
    }

    throw new BadRequestException(`Unsupported pending action kind: ${String(record.kind)}`);
  }

  public async cancelPendingAction(
    tenant: TenantContext,
    actionId: string,
  ): Promise<{ cancelled: boolean; actionId: string }> {
    const peeked = await this.getRecordWithoutConsume(actionId);
    if (!peeked) {
      return { cancelled: false, actionId };
    }
    if (
      peeked.organizationId !== tenant.organizationId ||
      peeked.userId !== tenant.userId
    ) {
      throw new ForbiddenException(
        'Access denied: pending action belongs to a different user or organization.',
      );
    }
    await this.consumeRecordAtomically(actionId);
    return { cancelled: true, actionId };
  }
}
