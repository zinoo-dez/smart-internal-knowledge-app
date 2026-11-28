import { Injectable, Logger, OnModuleDestroy, OnModuleInit, Optional } from '@nestjs/common';
import {
  ClearanceLevel,
  Department,
  DocumentCitation,
  SemanticCacheStats,
  TenantContext,
  UserRole,
} from '@knowledge/shared';
import Redis from 'ioredis';

export type CacheLanguage = 'en' | 'my';

export interface SemanticCacheEntry {
  id: string;
  query: string;
  vector: number[];
  answer: string;
  citations: DocumentCitation[];
  createdAt: number;
  department: Department;
  clearanceLevel?: ClearanceLevel;
  language: CacheLanguage;
}

export interface SemanticCacheMatch {
  answer: string;
  citations: DocumentCitation[];
  similarity: number;
  cachedQuery: string;
}

@Injectable()
export class SemanticCacheService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(SemanticCacheService.name);

  // In-memory fallback / local fast-path store
  // Key format: `${organizationId}:${department}:${clearanceLevel}:${language}`
  private cacheStore = new Map<string, SemanticCacheEntry[]>();

  // Distributed Redis client (optional, auto-instantiated if REDIS_URL exists)
  private redisClient: Redis | null = null;
  private isRedisConnected = false;

  // Local metrics trackers (synced or fallback)
  private hitCounter = new Map<string, number>();
  private missCounter = new Map<string, number>();

  private readonly COSINE_SIMILARITY_THRESHOLD = 0.96;
  private readonly MAX_ENTRIES_PER_PARTITION = 250;
  private readonly MAX_PARTITIONS = 200;
  private readonly MAX_METRIC_ORGS = 5000;
  private readonly REDIS_CACHE_TTL_SECONDS = 604800; // 7 days TTL
  private readonly IN_MEMORY_TTL_MS = 604800 * 1000; // 7 days TTL matching Redis

  constructor(@Optional() customRedis?: Redis) {
    if (customRedis) {
      this.redisClient = customRedis;
      this.isRedisConnected = true;
    }
  }

  onModuleInit(): void {
    if (!this.redisClient && process.env.REDIS_URL && process.env.NODE_ENV !== 'test') {
      try {
        const rawUrl = process.env.REDIS_URL;
        const redisUrl =
          rawUrl.includes('upstash.io') && rawUrl.startsWith('redis://')
            ? rawUrl.replace('redis://', 'rediss://')
            : rawUrl;
        const rejectUnauthorized = process.env.REDIS_TLS_REJECT_UNAUTHORIZED !== 'false';

        this.redisClient = new Redis(redisUrl, {
          maxRetriesPerRequest: 1,
          connectTimeout: 2000,
          retryStrategy: (times) => (times > 3 ? null : Math.min(times * 200, 1000)),
          lazyConnect: true,
          tls: redisUrl.startsWith('rediss://') ? { rejectUnauthorized } : undefined,
        });

        this.redisClient.on('connect', () => {
          this.isRedisConnected = true;
          this.logger.log('Connected to Distributed Redis Semantic Cache Cluster.');
        });

        this.redisClient.on('error', (err: Error) => {
          this.isRedisConnected = false;
          this.logger.warn(
            `Redis Semantic Cache disconnected (${err.message}). Using local in-memory fallback.`,
          );
        });

        this.redisClient.connect().catch((err: Error) => {
          this.isRedisConnected = false;
          this.logger.warn(
            `Initial Redis connection skipped (${err.message}). Running in-memory mode.`,
          );
        });
      } catch (err: unknown) {
        const error = err as Error;
        this.logger.warn(
          `Could not initialize Redis client (${error.message}). Running in-memory mode.`,
        );
      }
    }
  }

  async onModuleDestroy(): Promise<void> {
    if (this.redisClient) {
      const client = this.redisClient;
      this.redisClient = null;
      this.isRedisConnected = false;
      try {
        await client.quit();
      } catch {
        client.disconnect();
      } finally {
        if (typeof client.removeAllListeners === 'function') {
          client.removeAllListeners();
        }
      }
    }
    this.cacheStore.clear();
    this.hitCounter.clear();
    this.missCounter.clear();
  }

  /**
   * Reusable Redis connectivity health probe — avoids connection churn from HealthController.
   */
  async ping(): Promise<'connected' | 'offline' | 'unconfigured'> {
    if (!this.redisClient) {
      return process.env.REDIS_URL ? 'offline' : 'unconfigured';
    }
    try {
      const pong = await this.redisClient.ping();
      return pong === 'PONG' ? 'connected' : 'offline';
    } catch {
      return 'offline';
    }
  }

  private resolveEffectiveClearance(tenant: TenantContext): ClearanceLevel {
    if (tenant.clearanceLevel) {
      return tenant.clearanceLevel;
    }
    return tenant.userRole === UserRole.ADMIN
      ? ClearanceLevel.RESTRICTED
      : ClearanceLevel.INTERNAL;
  }

  private hasFineGrainedMatterScope(tenant: TenantContext): boolean {
    return Boolean(
      (tenant.matterIds && tenant.matterIds.length > 0) ||
        (tenant.deniedMatterIds && tenant.deniedMatterIds.length > 0),
    );
  }

  public detectQueryLanguage(query: string): CacheLanguage {
    if (!query) return 'en';
    const myanmarUnicode = /[\u1000-\u109F\uAA60-\uAA7F\uA9E0-\uA9FF]/;
    const explicitMyanmarRequest = /\b(burmese|myanmar|ဗမာလို|မြန်မာလို|ရှင်းပြပေး|မြန်မာဘာသာ)\b/i;
    return myanmarUnicode.test(query) || explicitMyanmarRequest.test(query) ? 'my' : 'en';
  }

  private buildPartitionKey(
    orgId: string,
    dept: Department,
    clearance: ClearanceLevel,
    language: CacheLanguage,
  ): string {
    return `${orgId}:${dept}:${clearance}:${language}`;
  }

  /**
   * Looks up query in the semantic cache using Cosine Similarity on embedding vectors.
   * Enforces strict multi-tenant, department, clearance-level, language, and ethical wall ABAC isolation.
   */
  async get(
    tenant: TenantContext,
    query: string,
    queryVector: number[],
    explicitLanguage?: CacheLanguage,
  ): Promise<SemanticCacheMatch | null> {
    const orgId = tenant.organizationId;

    // Zero-leakage ABAC guardrail: bypass shared cache when matter-level ethical walls apply
    if (this.hasFineGrainedMatterScope(tenant)) {
      this.recordMiss(orgId);
      return null;
    }

    if (!queryVector || queryVector.length === 0) {
      this.recordMiss(orgId);
      return null;
    }

    const dept = tenant.department || Department.ALL;
    const clearance = this.resolveEffectiveClearance(tenant);
    const language = explicitLanguage || this.detectQueryLanguage(query);
    const partitionKey = this.buildPartitionKey(orgId, dept, clearance, language);

    const entries = [...(await this.loadPartitionEntries(partitionKey))];

    // Also check company-wide partition at the exact same clearance level & response language
    if (dept !== Department.ALL) {
      const allEntries = await this.loadPartitionEntries(
        this.buildPartitionKey(orgId, Department.ALL, clearance, language),
      );
      entries.push(...allEntries);
    }

    if (entries.length === 0) {
      this.recordMiss(orgId);
      return null;
    }

    let bestMatch: SemanticCacheEntry | null = null;
    let highestSim = -1.0;

    for (const entry of entries) {
      const sim = this.computeCosineSimilarity(queryVector, entry.vector);
      if (sim > highestSim) {
        highestSim = sim;
        bestMatch = entry;
      }
    }

    if (bestMatch && highestSim >= this.COSINE_SIMILARITY_THRESHOLD) {
      this.recordHit(orgId);
      this.logger.log(
        `Semantic Cache HIT! Similarity: ${highestSim.toFixed(4)} for query: "${query}" (Cached: "${bestMatch.query}")`,
      );
      return {
        answer: bestMatch.answer,
        citations: bestMatch.citations,
        similarity: Number(highestSim.toFixed(4)),
        cachedQuery: bestMatch.query,
      };
    }

    this.recordMiss(orgId);
    return null;
  }

  /**
   * Stores a generated answer and citations in the semantic cache.
   * Persists to distributed Redis cluster with TTL and in-memory partition.
   */
  async set(
    tenant: TenantContext,
    query: string,
    queryVector: number[],
    answer: string,
    citations: DocumentCitation[],
    explicitLanguage?: CacheLanguage,
  ): Promise<void> {
    // Do not cache responses scoped by matter-specific ethical walls
    if (this.hasFineGrainedMatterScope(tenant)) {
      return;
    }

    if (!queryVector || queryVector.length === 0 || !answer) {
      return;
    }

    const orgId = tenant.organizationId;
    const dept = tenant.department || Department.ALL;
    const clearance = this.resolveEffectiveClearance(tenant);
    const language = explicitLanguage || this.detectQueryLanguage(query);
    const partitionKey = this.buildPartitionKey(orgId, dept, clearance, language);

    const newEntry: SemanticCacheEntry = {
      id: `cache-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      query: query.trim(),
      vector: queryVector,
      answer,
      citations,
      createdAt: Date.now(),
      department: dept,
      clearanceLevel: clearance,
      language,
    };

    // 1. Update in-memory store (bounded LRU partitions + TTL pruning)
    const existingEntries = this.pruneExpiredEntries(this.cacheStore.get(partitionKey) || []);
    const updated = [newEntry, ...existingEntries].slice(0, this.MAX_ENTRIES_PER_PARTITION);
    this.setPartitionEntries(partitionKey, updated);

    // 2. Persist to Redis if available
    if (this.isRedisConnected && this.redisClient) {
      try {
        const redisKey = `semcache:${partitionKey}`;
        await this.redisClient.lpush(redisKey, JSON.stringify(newEntry));
        await this.redisClient.ltrim(redisKey, 0, this.MAX_ENTRIES_PER_PARTITION - 1);
        await this.redisClient.expire(redisKey, this.REDIS_CACHE_TTL_SECONDS);
      } catch (err: unknown) {
        const error = err as Error;
        this.logger.warn(`Redis cache set failed: ${error.message}. Local memory kept.`);
      }
    }

    this.logger.log(
      `Cached answer in Semantic Cache for query: "${query}" (Partition: ${partitionKey}, Total: ${updated.length})`,
    );
  }

  /**
   * Invalidates cached entries when documents are ingested, updated, or deleted.
   * Uses non-blocking Redis SCAN cursor iteration instead of blocking KEYS.
   */
  async invalidate(organizationId: string, department?: Department): Promise<number> {
    let evictedCount = 0;
    for (const [key, entries] of this.cacheStore.entries()) {
      const [entryOrgId, entryDept] = key.split(':');
      if (entryOrgId === organizationId) {
        if (!department || department === Department.ALL || entryDept === department) {
          evictedCount += entries.length;
          this.cacheStore.delete(key);
        }
      }
    }

    // Invalidate in Redis using non-blocking SCAN (falls back to keys only on minimal mock clients)
    if (this.isRedisConnected && this.redisClient) {
      try {
        const pattern =
          department && department !== Department.ALL
            ? `semcache:${organizationId}:${department}:*`
            : `semcache:${organizationId}:*`;

        const matchedKeys: string[] = [];
        if (typeof this.redisClient.scan === 'function') {
          let cursor = '0';
          do {
            const [nextCursor, batch] = await this.redisClient.scan(
              cursor,
              'MATCH',
              pattern,
              'COUNT',
              100,
            );
            cursor = nextCursor;
            if (Array.isArray(batch) && batch.length > 0) {
              matchedKeys.push(...batch);
            }
          } while (cursor !== '0');
        } else if (typeof this.redisClient.keys === 'function') {
          const fallbackKeys = await this.redisClient.keys(pattern);
          if (fallbackKeys?.length) {
            matchedKeys.push(...fallbackKeys);
          }
        }

        if (matchedKeys.length > 0) {
          await this.redisClient.del(...matchedKeys);
        }
      } catch (err: unknown) {
        const error = err as Error;
        this.logger.warn(`Redis cache invalidation failed: ${error.message}`);
      }
    }

    this.logger.log(
      `Invalidated Semantic Cache for org: ${organizationId} (Evicted ${evictedCount} entries)`,
    );
    return evictedCount;
  }

  /**
   * Returns live semantic cache efficiency metrics.
   */
  getStats(organizationId: string): SemanticCacheStats {
    const hits = this.hitCounter.get(organizationId) || 0;
    const misses = this.missCounter.get(organizationId) || 0;
    const total = hits + misses;
    const hitRate = total > 0 ? Number(((hits / total) * 100).toFixed(1)) : 0;

    let cachedQueriesCount = 0;
    for (const [key, entries] of this.cacheStore.entries()) {
      if (key.startsWith(`${organizationId}:`)) {
        cachedQueriesCount += entries.length;
      }
    }

    // Estimated $0.002 savings per cached question (LLM token generation avoided)
    const estimatedCostSavingsUsd = Number((hits * 0.002).toFixed(3));

    return {
      hits,
      misses,
      hitRate,
      cachedQueriesCount,
      estimatedCostSavingsUsd,
    };
  }

  /**
   * High-performance Cosine Similarity calculation between two dense vectors.
   */
  computeCosineSimilarity(a: number[], b: number[]): number {
    if (!a || !b || a.length !== b.length || a.length === 0) {
      return 0.0;
    }

    let dotProduct = 0.0;
    let normA = 0.0;
    let normB = 0.0;

    for (let i = 0; i < a.length; i++) {
      dotProduct += a[i] * b[i];
      normA += a[i] * a[i];
      normB += b[i] * b[i];
    }

    if (normA === 0.0 || normB === 0.0) {
      return 0.0;
    }

    return dotProduct / (Math.sqrt(normA) * Math.sqrt(normB));
  }

  private pruneExpiredEntries(entries: SemanticCacheEntry[], now: number = Date.now()): SemanticCacheEntry[] {
    return entries.filter((entry) => now - entry.createdAt <= this.IN_MEMORY_TTL_MS);
  }

  private setPartitionEntries(partitionKey: string, entries: SemanticCacheEntry[]): void {
    const fresh = this.pruneExpiredEntries(entries).slice(0, this.MAX_ENTRIES_PER_PARTITION);
    this.cacheStore.delete(partitionKey);
    if (fresh.length === 0) {
      return;
    }
    this.cacheStore.set(partitionKey, fresh);
    while (this.cacheStore.size > this.MAX_PARTITIONS) {
      const oldestKey = this.cacheStore.keys().next().value;
      if (oldestKey === undefined) break;
      this.cacheStore.delete(oldestKey);
    }
  }

  private async loadPartitionEntries(partitionKey: string): Promise<SemanticCacheEntry[]> {
    // 1. Check Redis if active
    if (this.isRedisConnected && this.redisClient) {
      try {
        const redisKey = `semcache:${partitionKey}`;
        const rawItems = await this.redisClient.lrange(redisKey, 0, -1);
        if (rawItems && rawItems.length > 0) {
          const parsed = rawItems
            .map((item) => {
              try {
                return JSON.parse(item) as SemanticCacheEntry;
              } catch {
                return null;
              }
            })
            .filter((e): e is SemanticCacheEntry => e !== null);

          this.setPartitionEntries(partitionKey, parsed);
          return this.cacheStore.get(partitionKey) || [];
        }
      } catch (err: unknown) {
        const error = err as Error;
        this.logger.warn(`Redis read failed: ${error.message}. Falling back to memory.`);
      }
    }

    // 2. Return from in-memory fallback (pruning expired entries and refreshing LRU position)
    const cached = this.cacheStore.get(partitionKey);
    if (!cached) return [];
    const fresh = this.pruneExpiredEntries(cached);
    this.cacheStore.delete(partitionKey);
    if (fresh.length === 0) {
      return [];
    }
    this.cacheStore.set(partitionKey, fresh);
    return fresh;
  }

  private incrementBoundedCounter(counter: Map<string, number>, orgId: string): void {
    const nextValue = (counter.get(orgId) || 0) + 1;
    counter.delete(orgId);
    counter.set(orgId, nextValue);
    while (counter.size > this.MAX_METRIC_ORGS) {
      const oldestKey = counter.keys().next().value;
      if (oldestKey === undefined) break;
      counter.delete(oldestKey);
    }
  }

  private recordHit(orgId: string): void {
    this.incrementBoundedCounter(this.hitCounter, orgId);
  }

  private recordMiss(orgId: string): void {
    this.incrementBoundedCounter(this.missCounter, orgId);
  }
}
