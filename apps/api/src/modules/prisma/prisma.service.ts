import { Injectable, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { createPrismaClient, PrismaClient } from '@knowledge/database';
import { getTenantPrisma } from './tenant-prisma.extension';

@Injectable()
export class PrismaService implements OnModuleInit, OnModuleDestroy {
  public client: PrismaClient;
  private readonly tenantClientCaches = new WeakMap<
    PrismaClient,
    Map<string, ReturnType<typeof getTenantPrisma>>
  >();
  private readonly MAX_TENANT_CLIENTS = 500;

  constructor() {
    this.client = createPrismaClient();
  }

  async onModuleInit(): Promise<void> {
    await this.client.$connect();
  }

  async onModuleDestroy(): Promise<void> {
    this.tenantClientCaches.get(this.client)?.clear();
    await this.client.$disconnect();
  }

  /**
   * Returns a cached, bounded LRU tenant-scoped Prisma client that automatically injects
   * where: { organizationId } into all queries, preventing cross-tenant leakage without
   * allocating a new Prisma $extends proxy tree on every request.
   */
  forTenant(organizationId: string) {
    let cache = this.tenantClientCaches.get(this.client);
    if (!cache) {
      cache = new Map<string, ReturnType<typeof getTenantPrisma>>();
      this.tenantClientCaches.set(this.client, cache);
    }

    const existing = cache.get(organizationId);
    if (existing) {
      cache.delete(organizationId);
      cache.set(organizationId, existing);
      return existing;
    }

    const extended = getTenantPrisma(this.client, organizationId);
    cache.set(organizationId, extended);
    while (cache.size > this.MAX_TENANT_CLIENTS) {
      const oldestKey = cache.keys().next().value;
      if (oldestKey === undefined) break;
      cache.delete(oldestKey);
    }
    return extended;
  }
}
