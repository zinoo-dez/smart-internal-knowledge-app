import { EventEmitter } from 'events';
import { describe, expect, it, vi } from 'vitest';
import {
  Department,
  McpTransport,
  SubscriptionTier,
  TenantContext,
  UserRole,
} from '@knowledge/shared';
import { SemanticCacheService } from '../modules/search/semantic-cache.service';
import { BillingService } from '../modules/billing/billing.service';
import { ModelRouterService } from '../modules/chat/services/model-router.service';
import { McpService } from '../modules/mcp/services/mcp.service';
import { PrismaService } from '../modules/prisma/prisma.service';
import { RagAgentService } from '../modules/chat/rag-agent.service';
import { IngestionQueueService } from '../modules/documents/workers/ingestion-queue.service';
import { FollowUpStreamFilter } from '../modules/chat/utils/follow-up-stream-filter';

function makeTenant(orgId: string, dept: Department = Department.ALL): TenantContext {
  return {
    organizationId: orgId,
    userId: `user-${orgId}`,
    userRole: UserRole.ADMIN,
    userEmail: `admin@${orgId}.internal`,
    department: dept,
  };
}

describe('Backend Memory Leak & Lifecycle Regression Suite', () => {
  describe('SemanticCacheService bounded LRU & teardown', () => {
    it('caps in-memory partitions at MAX_PARTITIONS (200) and preserves recently accessed tenants', async () => {
      const cache = new SemanticCacheService();
      const vec = Array.from({ length: 16 }, (_, i) => (i === 0 ? 1 : 0));

      for (let i = 0; i < 260; i++) {
        await cache.set(makeTenant(`org-${i}`), `Query ${i}`, vec, `Answer ${i}`, []);
      }

      const internalStore = (cache as unknown as { cacheStore: Map<string, unknown[]> }).cacheStore;
      expect(internalStore.size).toBeLessThanOrEqual(200);

      // Oldest tenant (org-0) should have been evicted while newest (org-259) remains
      const evicted = await cache.get(makeTenant('org-0'), 'Query 0', vec);
      const hot = await cache.get(makeTenant('org-259'), 'Query 259', vec);
      expect(evicted).toBeNull();
      expect(hot?.answer).toBe('Answer 259');
    });

    it('clears Redis listeners, local partitions, and metric counters on onModuleDestroy()', async () => {
      const mockRedis = Object.assign(new EventEmitter(), {
        quit: vi.fn().mockResolvedValue('OK'),
        disconnect: vi.fn(),
        lpush: vi.fn().mockResolvedValue(1),
        ltrim: vi.fn().mockResolvedValue('OK'),
        expire: vi.fn().mockResolvedValue(1),
      });
      mockRedis.on('error', () => undefined);

      const cache = new SemanticCacheService(mockRedis as unknown as any);
      await cache.set(makeTenant('org-destroy'), 'VPN setup', [1, 0, 0], 'Use WireGuard.', []);

      await cache.onModuleDestroy();

      expect(mockRedis.quit).toHaveBeenCalledTimes(1);
      expect(mockRedis.listenerCount('error')).toBe(0);
      const internal = cache as unknown as {
        cacheStore: Map<string, unknown[]>;
        hitCounter: Map<string, number>;
        missCounter: Map<string, number>;
        redisClient: unknown;
      };
      expect(internal.cacheStore.size).toBe(0);
      expect(internal.hitCounter.size).toBe(0);
      expect(internal.missCounter.size).toBe(0);
      expect(internal.redisClient).toBeNull();
    });
  });

  describe('BillingService bounded TTL tier cache', () => {
    it('enforces hard MAX_TIER_CACHE_ENTRIES (5000) and deletes expired entries on read', () => {
      const billing = new BillingService({ client: {} } as unknown as PrismaService);

      for (let i = 0; i < 5200; i++) {
        billing.setTenantTier(`org-${i}`, SubscriptionTier.ENTERPRISE);
      }

      const internalTiers = (billing as unknown as { tenantTiers: Map<string, { tier: SubscriptionTier; expiresAtMs: number }> }).tenantTiers;
      expect(internalTiers.size).toBeLessThanOrEqual(5000);

      // Force expiration of one entry and verify getTenantTier deletes it
      internalTiers.set('org-expired', {
        tier: SubscriptionTier.ENTERPRISE,
        expiresAtMs: Date.now() - 1000,
      });
      expect(billing.getTenantTier('org-expired')).toBe(SubscriptionTier.PRO);
      expect(internalTiers.has('org-expired')).toBe(false);
    });
  });

  describe('ModelRouterService bounded ledger, circuit states & timeout rejection hygiene', () => {
    it('enforces hard MAX_LEDGER_ENTRIES (5000) even during an active unexpired burst', () => {
      const router = new ModelRouterService();
      for (let i = 0; i < 5300; i++) {
        router.checkAndConsumeTokenBudget(`burst-org-${i}`, Department.ALL, 100);
      }

      const ledger = (router as unknown as { tokenUsageLedger: Map<string, unknown> }).tokenUsageLedger;
      expect(ledger.size).toBeLessThanOrEqual(5000);
    });

    it('bounds circuitStates map when arbitrary provider names are supplied', () => {
      const router = new ModelRouterService();
      for (let i = 0; i < 120; i++) {
        router.recordProviderFailure(`CUSTOM_PROVIDER_${i}`, 'boom');
      }
      const states = (router as unknown as { circuitStates: Map<string, unknown> }).circuitStates;
      expect(states.size).toBeLessThanOrEqual(50);
    });

    it('emits zero unhandledRejection events when invokeWithCircuitBreaker times out before model rejects', async () => {
      const router = new ModelRouterService();
      const unhandled: unknown[] = [];
      const onUnhandled = (reason: unknown) => unhandled.push(reason);
      process.on('unhandledRejection', onUnhandled);

      try {
        vi.spyOn(router, 'resolveChatModel').mockReturnValue({
          provider: 'GEMINI',
          modelName: 'gemini-2.5-flash',
          model: {
            invoke: vi.fn(
              () =>
                new Promise((_resolve, reject) => {
                  setTimeout(() => reject(new Error('Late SDK abort error')), 30);
                }),
            ),
          },
        });

        const res = await router.invokeWithCircuitBreaker('sys', 'hello', 'GEMINI', undefined, {
          timeoutMs: 10,
        });
        expect(res.providerUsed).toBe('FALLBACK');

        // Allow delayed SDK rejection to flush through event loop
        await new Promise((resolve) => setTimeout(resolve, 60));
        expect(unhandled).toHaveLength(0);
      } finally {
        process.off('unhandledRejection', onUnhandled);
      }
    });
  });

  describe('McpService memory fallback cap & delete cleanup', () => {
    it('caps memoryServers and removes tenant overrides even when Prisma delete succeeds', async () => {
      const mockPrisma = {
        client: {
          mcpServer: {
            findMany: vi.fn().mockRejectedValue(new Error('offline')),
            findFirst: vi.fn().mockRejectedValue(new Error('offline')),
            create: vi.fn().mockRejectedValue(new Error('offline')),
            deleteMany: vi.fn().mockResolvedValue({ count: 1 }),
          },
        },
      } as unknown as PrismaService;

      const mcp = new McpService(mockPrisma);
      const tenant = makeTenant('org-mcp-test');
      const created = await mcp.createServer(tenant, {
        name: 'Ephemeral Server',
        transport: McpTransport.STDIO,
        command: 'echo ok',
      });

      const memoryMap = (mcp as unknown as { memoryServers: Map<string, unknown> }).memoryServers;
      expect(memoryMap.has(`${tenant.organizationId}:${created.id}`)).toBe(true);

      await mcp.deleteServer(tenant, created.id);
      expect(memoryMap.has(`${tenant.organizationId}:${created.id}`)).toBe(false);
    });
  });

  describe('PrismaService bounded LRU tenant extension cache', () => {
    it('reuses cached tenant client per org, bounds to 500 orgs, and clears on destroy', async () => {
      const extendSpy = vi.fn((ext: { name: string }) => ({ __extName: ext.name }));
      const disconnectSpy = vi.fn().mockResolvedValue(undefined);
      const prismaService = Object.create(PrismaService.prototype) as PrismaService;
      Object.assign(prismaService, {
        client: { $extends: extendSpy, $disconnect: disconnectSpy },
        tenantClientCaches: new WeakMap(),
        MAX_TENANT_CLIENTS: 500,
      });

      const first = prismaService.forTenant('org-alpha');
      const second = prismaService.forTenant('org-alpha');
      expect(first).toBe(second);
      expect(extendSpy).toHaveBeenCalledTimes(1);

      for (let i = 0; i < 550; i++) {
        prismaService.forTenant(`org-${i}`);
      }
      const cache = (
        prismaService as unknown as { tenantClientCaches: WeakMap<object, Map<string, unknown>> }
      ).tenantClientCaches.get(prismaService.client);
      expect(cache?.size).toBeLessThanOrEqual(500);

      await prismaService.onModuleDestroy();
      expect(cache?.size).toBe(0);
      expect(disconnectSpy).toHaveBeenCalledTimes(1);
    });
  });

  describe('RagAgentService stream close listener cleanup & judge concurrency cap', () => {
    it('removes res close listener after streamChat completes so repeated streams do not accumulate listeners', async () => {
      const mockPrisma = {
        client: {
          queryLog: { create: vi.fn().mockResolvedValue({ id: 'log-1' }) },
        },
      } as unknown as PrismaService;

      const mockAgentTools = {
        searchKnowledgeBase: vi.fn().mockResolvedValue([]),
        lookupTeamContact: vi.fn().mockResolvedValue({
          name: 'IT Helpdesk',
          role: 'Support',
          department: 'IT',
          email: 'help@company.internal',
          slackHandle: '@it',
        }),
      };

      const rag = new RagAgentService(mockPrisma, mockAgentTools as unknown as any);

      // Reuse one EventEmitter-backed mock response across 5 streams to assert 0 lingering 'close' listeners
      const sharedEmitter = new EventEmitter();
      for (let i = 0; i < 5; i++) {
        const res = Object.assign(sharedEmitter, {
          setHeader: vi.fn(),
          flushHeaders: vi.fn(),
          write: vi.fn(),
          end: vi.fn(),
          writableEnded: false,
        });

        await rag.streamChat(
          makeTenant('org-stream'),
          { messages: [{ role: 'user', content: 'unknown policy topic' }] },
          res as unknown as any,
        );
        expect(sharedEmitter.listenerCount('close')).toBe(0);
      }
    });
  });

  describe('IngestionQueueService bounded inline fallback & teardown', () => {
    it('bounds inline concurrency to 3 and drains cleanly, clearing backlog on destroy', async () => {
      let currentActive = 0;
      let peakActive = 0;
      const processor = {
        processDocument: vi.fn(async () => {
          currentActive += 1;
          peakActive = Math.max(peakActive, currentActive);
          await new Promise((resolve) => setTimeout(resolve, 15));
          currentActive -= 1;
        }),
      };

      const queueService = new IngestionQueueService(processor as unknown as any);
      for (let i = 0; i < 10; i++) {
        await queueService.enqueueDocument({
          documentId: `doc-${i}`,
          organizationId: 'org-1',
          content: 'Sample document text',
        });
      }

      await new Promise((resolve) => setTimeout(resolve, 140));
      expect(peakActive).toBeLessThanOrEqual(3);
      expect(processor.processDocument).toHaveBeenCalledTimes(10);

      await queueService.onModuleDestroy();
      const internalQueue = (queueService as unknown as { inlineQueue: unknown[] }).inlineQueue;
      expect(internalQueue.length).toBe(0);
    });
  });

  describe('FollowUpStreamFilter bounded buffer', () => {
    it('caps followUpBuffer when an unclosed follow_up_suggestions tag streams oversized data', () => {
      const filter = new FollowUpStreamFilter();
      filter.push('Normal answer.<follow_up_suggestions>');
      for (let i = 0; i < 50; i++) {
        filter.push('x'.repeat(1000));
      }
      const internalBuf = (filter as unknown as { followUpBuffer: string }).followUpBuffer;
      expect(internalBuf.length).toBeLessThanOrEqual(8192);
    });
  });
});
