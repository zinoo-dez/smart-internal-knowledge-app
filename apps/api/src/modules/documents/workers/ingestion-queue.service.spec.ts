import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Department } from '@knowledge/shared';

const redisInstances: Array<{
  url: string;
  options: Record<string, unknown>;
  handlers: Record<string, (...args: unknown[]) => void>;
  quit: ReturnType<typeof vi.fn>;
}> = [];

const mockQueueAdd = vi.fn();
const mockQueueClose = vi.fn().mockResolvedValue(undefined);
const mockWorkerClose = vi.fn().mockResolvedValue(undefined);
const mockWorkerOn = vi.fn();

vi.mock('ioredis', () => {
  class MockRedis {
    url: string;
    options: Record<string, unknown>;
    handlers: Record<string, (...args: unknown[]) => void> = {};
    quit = vi.fn().mockResolvedValue('OK');

    constructor(url: string, options: Record<string, unknown>) {
      this.url = url;
      this.options = options;
      redisInstances.push(this);
    }

    on(event: string, cb: (...args: unknown[]) => void): this {
      this.handlers[event] = cb;
      return this;
    }
  }

  return { default: MockRedis };
});

vi.mock('bullmq', () => {
  class MockQueue {
    add = mockQueueAdd;
    close = mockQueueClose;
  }

  class MockWorker {
    on = mockWorkerOn;
    close = mockWorkerClose;
  }

  return {
    Queue: MockQueue,
    Worker: MockWorker,
  };
});

import { IngestionJobData, IngestionProcessor } from './ingestion.processor';
import { IngestionQueueService } from './ingestion-queue.service';

describe('IngestionQueueService (Hybrid BullMQ & Inline Fallback)', () => {
  let service: IngestionQueueService;
  let mockProcessor: {
    processDocument: ReturnType<typeof vi.fn>;
  };

  const origEnv = process.env.NODE_ENV;
  const origRedis = process.env.REDIS_URL;
  const origTlsReject = process.env.REDIS_TLS_REJECT_UNAUTHORIZED;

  const sampleJob: IngestionJobData = {
    documentId: 'doc-queue-1',
    organizationId: 'org-alpha',
    documentTitle: 'VPN Setup Guide',
    content: 'Install WireGuard client and import the profile.',
    department: Department.ENGINEERING,
  };

  beforeEach(() => {
    vi.clearAllMocks();
    redisInstances.length = 0;
    mockProcessor = {
      processDocument: vi.fn().mockResolvedValue(undefined),
    };
    service = new IngestionQueueService(mockProcessor as unknown as IngestionProcessor);
  });

  afterEach(async () => {
    await service.onModuleDestroy();
    process.env.NODE_ENV = origEnv;
    if (origRedis !== undefined) process.env.REDIS_URL = origRedis;
    else delete process.env.REDIS_URL;
    if (origTlsReject !== undefined) process.env.REDIS_TLS_REJECT_UNAUTHORIZED = origTlsReject;
    else delete process.env.REDIS_TLS_REJECT_UNAUTHORIZED;
  });

  it('stays in inline fallback mode when REDIS_URL is missing or NODE_ENV is test', async () => {
    delete process.env.REDIS_URL;
    process.env.NODE_ENV = 'test';

    service.onModuleInit();
    expect(redisInstances).toHaveLength(0);

    const enqueued = await service.enqueueDocument(sampleJob);
    expect(enqueued).toEqual({ jobId: 'job-doc-queue-1', mode: 'inline' });

    await new Promise((resolve) => setImmediate(resolve));
    expect(mockProcessor.processDocument).toHaveBeenCalledTimes(1);
    expect(mockProcessor.processDocument).toHaveBeenCalledWith(sampleJob);
  });

  it('upgrades Upstash redis:// URL to rediss:// with TLS verification and enqueues onto BullMQ when ready', async () => {
    process.env.NODE_ENV = 'production';
    process.env.REDIS_URL = 'redis://default:token@demo-cache.upstash.io:6379';
    delete process.env.REDIS_TLS_REJECT_UNAUTHORIZED;
    mockQueueAdd.mockResolvedValueOnce({ id: 'bull-job-42' });

    service.onModuleInit();

    expect(redisInstances).toHaveLength(2);
    expect(redisInstances[0]?.url).toBe('rediss://default:token@demo-cache.upstash.io:6379');
    expect(redisInstances[0]?.options.tls).toEqual({ rejectUnauthorized: true });

    // Simulate Redis ready event activating BullMQ
    redisInstances[0]?.handlers.ready?.();

    const result = await service.enqueueDocument(sampleJob);
    expect(result).toEqual({ jobId: 'bull-job-42', mode: 'bullmq' });
    expect(mockQueueAdd).toHaveBeenCalledWith('ingest-document', sampleJob, {
      jobId: 'job-doc-queue-1',
    });
    expect(mockProcessor.processDocument).not.toHaveBeenCalled();
  });

  it('falls back gracefully to inline execution when Redis emits error or BullMQ queue.add throws', async () => {
    process.env.NODE_ENV = 'development';
    process.env.REDIS_URL = 'redis://localhost:6379';
    mockQueueAdd.mockRejectedValueOnce(new Error('READONLY You cannot write against a read only replica'));

    service.onModuleInit();
    redisInstances[0]?.handlers.ready?.();

    // 1. BullMQ throws during enqueue -> falls back to inline
    const fallbackResult = await service.enqueueDocument(sampleJob);
    expect(fallbackResult).toEqual({ jobId: 'job-doc-queue-1', mode: 'inline' });

    await new Promise((resolve) => setImmediate(resolve));
    expect(mockProcessor.processDocument).toHaveBeenCalledTimes(1);

    // 2. Redis degrades via error event -> bypasses BullMQ directly to inline
    mockQueueAdd.mockClear();
    redisInstances[0]?.handlers.error?.(new Error('ECONNRESET'));
    const afterDegrade = await service.enqueueDocument({
      ...sampleJob,
      documentId: 'doc-queue-2',
    });
    expect(afterDegrade).toEqual({ jobId: 'job-doc-queue-2', mode: 'inline' });
    expect(mockQueueAdd).not.toHaveBeenCalled();
  });

  it('absorbs inline ingestion processor errors cleanly without crashing the event loop', async () => {
    delete process.env.REDIS_URL;
    mockProcessor.processDocument.mockRejectedValueOnce(new Error('Embedding quota exhausted'));

    service.onModuleInit();
    const res = await service.enqueueDocument(sampleJob);
    expect(res).toEqual({ jobId: 'job-doc-queue-1', mode: 'inline' });

    await new Promise((resolve) => setImmediate(resolve));
    expect(mockProcessor.processDocument).toHaveBeenCalledTimes(1);
  });

  it('closes worker, queue, and Redis connections safely on module destroy even if one fails', async () => {
    process.env.NODE_ENV = 'development';
    process.env.REDIS_URL = 'redis://localhost:6379';
    mockWorkerClose.mockRejectedValueOnce(new Error('Worker already closed'));

    service.onModuleInit();
    await expect(service.onModuleDestroy()).resolves.toBeUndefined();

    expect(mockWorkerClose).toHaveBeenCalledTimes(1);
    expect(mockQueueClose).toHaveBeenCalledTimes(1);
    expect(redisInstances[0]?.quit).toHaveBeenCalledTimes(1);
    expect(redisInstances[1]?.quit).toHaveBeenCalledTimes(1);
  });
});
