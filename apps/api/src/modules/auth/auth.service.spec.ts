import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ForbiddenException, ServiceUnavailableException } from '@nestjs/common';
import { Department, UserRole } from '@knowledge/shared';
import { PrismaService } from '../prisma/prisma.service';
import { AuthService } from './auth.service';

describe('AuthService (Demo HMAC Tokens & Multi-Tenant Context Resolution)', () => {
  let service: AuthService;
  let mockPrisma: {
    client: {
      organization: { upsert: ReturnType<typeof vi.fn> };
      user: { upsert: ReturnType<typeof vi.fn> };
    };
  };

  const savedEnv: Record<string, string | undefined> = {};
  const envKeys = [
    'NODE_ENV',
    'DEMO_AUTH_ENABLED',
    'DEMO_SESSION_SECRET',
    'ENCRYPTION_SECRET',
    'CLERK_SECRET_KEY',
    'DEMO_AUTH_ROLE',
    'DEMO_ORG_ID',
    'DEMO_USER_ID',
  ] as const;

  beforeEach(() => {
    for (const key of envKeys) {
      savedEnv[key] = process.env[key];
    }
    delete process.env.DEMO_AUTH_ENABLED;
    delete process.env.CLERK_SECRET_KEY;
    delete process.env.DEMO_AUTH_ROLE;
    delete process.env.DEMO_ORG_ID;
    delete process.env.DEMO_USER_ID;
    process.env.DEMO_SESSION_SECRET = 'unit-test-hmac-secret-key-at-least-32-chars';

    mockPrisma = {
      client: {
        organization: {
          upsert: vi.fn().mockResolvedValue({
            id: 'org-db-uuid-1',
            clerkOrgId: 'clerk-org-acme',
          }),
        },
        user: {
          upsert: vi.fn().mockResolvedValue({
            id: 'user-db-uuid-1',
            clerkUserId: 'clerk-user-1',
            organizationId: 'org-db-uuid-1',
            email: 'alice@acme.internal',
            role: UserRole.ADMIN,
            department: Department.ENGINEERING,
          }),
        },
      },
    };

    service = new AuthService(mockPrisma as unknown as PrismaService);
  });

  afterEach(() => {
    vi.useRealTimers();
    for (const key of envKeys) {
      const prev = savedEnv[key];
      if (prev === undefined) delete process.env[key];
      else process.env[key] = prev;
    }
  });

  describe('Layer 1: Demo Session Token Issuance & Verification', () => {
    it('issues a signed HMAC-SHA256 demo token with 24h TTL and verifies it cleanly', () => {
      vi.useFakeTimers();
      vi.setSystemTime(new Date('2026-11-28T00:00:00.000Z'));

      process.env.DEMO_AUTH_ROLE = UserRole.MEMBER;
      process.env.DEMO_ORG_ID = 'org-portfolio-demo';
      process.env.DEMO_USER_ID = 'demo-member-01';

      const issued = service.issueDemoSessionToken();

      expect(issued.token).toMatch(/^demo\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/);
      expect(issued.organizationId).toBe('org-portfolio-demo');
      expect(issued.userId).toBe('demo-member-01');
      expect(issued.userRole).toBe(UserRole.MEMBER);
      expect(issued.expiresAt).toBe('2026-11-29T00:00:00.000Z');

      const verified = service.verifyDemoSessionToken(issued.token);
      expect(verified).toMatchObject({
        sub: 'demo-member-01',
        org: 'org-portfolio-demo',
        role: UserRole.MEMBER,
        dept: Department.ALL,
      });
      expect(verified ? verified.exp - verified.iat : 0).toBe(86400);
    });

    it('rejects expired demo tokens after the 24-hour TTL window', () => {
      vi.useFakeTimers();
      vi.setSystemTime(new Date('2026-11-28T00:00:00.000Z'));

      const issued = service.issueDemoSessionToken();
      expect(service.verifyDemoSessionToken(issued.token)).not.toBeNull();

      // Advance exactly 24 hours -> exp <= now must return null
      vi.advanceTimersByTime(24 * 60 * 60 * 1000);
      expect(service.verifyDemoSessionToken(issued.token)).toBeNull();
    });

    it('rejects empty, non-prefixed, malformed, and signature-tampered tokens', () => {
      const issued = service.issueDemoSessionToken();

      expect(service.verifyDemoSessionToken('')).toBeNull();
      expect(service.verifyDemoSessionToken('Bearer invalid.token')).toBeNull();
      expect(service.verifyDemoSessionToken('demo.onlyonepart')).toBeNull();
      expect(service.verifyDemoSessionToken('demo.a.b.c')).toBeNull();
      expect(service.verifyDemoSessionToken('demo..sig')).toBeNull();
      expect(service.verifyDemoSessionToken(`${issued.token}x`)).toBeNull();

      // Different secret rejects previously issued token
      process.env.DEMO_SESSION_SECRET = 'completely-different-secret-key-32chars!';
      expect(service.verifyDemoSessionToken(issued.token)).toBeNull();
    });
  });

  describe('Layer 3: Security & Production Fail-Closed Controls', () => {
    it('blocks demo issuance and verification when DEMO_AUTH_ENABLED is explicitly false', () => {
      const issued = service.issueDemoSessionToken();
      process.env.DEMO_AUTH_ENABLED = 'false';

      expect(() => service.issueDemoSessionToken()).toThrow(ForbiddenException);
      expect(service.verifyDemoSessionToken(issued.token)).toBeNull();
    });

    it('blocks demo auth automatically when live Clerk production key is present unless opted in', () => {
      process.env.CLERK_SECRET_KEY = 'sk_live_prod_secret_999';
      delete process.env.DEMO_AUTH_ENABLED;

      expect(() => service.issueDemoSessionToken()).toThrow(ForbiddenException);

      process.env.DEMO_AUTH_ENABLED = 'true';
      const issued = service.issueDemoSessionToken();
      expect(service.verifyDemoSessionToken(issued.token)).not.toBeNull();
    });
  });

  describe('Layer 2 & 4: Tenant Context Resolution & Datastore Failure Modes', () => {
    it('upserts organization and user records and returns resolved TenantContext', async () => {
      const ctx = await service.resolveTenantContext({
        clerkUserId: 'clerk-user-1',
        clerkOrgId: 'clerk-org-acme',
        email: 'alice@acme.internal',
        name: 'Alice Admin',
        role: UserRole.ADMIN,
      });

      expect(ctx).toEqual({
        organizationId: 'org-db-uuid-1',
        userId: 'user-db-uuid-1',
        userRole: UserRole.ADMIN,
        userEmail: 'alice@acme.internal',
        department: Department.ENGINEERING,
      });
      expect(mockPrisma.client.organization.upsert).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { clerkOrgId: 'clerk-org-acme' },
        }),
      );
      expect(mockPrisma.client.user.upsert).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { clerkUserId: 'clerk-user-1' },
        }),
      );
    });

    it('creates personal workspace identifier when clerkOrgId is omitted and defaults null department to ALL', async () => {
      mockPrisma.client.user.upsert.mockResolvedValueOnce({
        id: 'user-personal-1',
        clerkUserId: 'clerk-solo-1',
        organizationId: 'org-db-uuid-1',
        email: 'solo@acme.internal',
        role: UserRole.MEMBER,
        department: null,
      });

      const ctx = await service.resolveTenantContext({
        clerkUserId: 'clerk-solo-1',
        email: 'solo@acme.internal',
      });

      expect(mockPrisma.client.organization.upsert).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { clerkOrgId: 'personal-clerk-solo-1' },
        }),
      );
      expect(ctx.department).toBe(Department.ALL);
      expect(ctx.userRole).toBe(UserRole.MEMBER);
    });

    it('fails closed with 503 ServiceUnavailableException in production when Prisma is unreachable', async () => {
      process.env.NODE_ENV = 'production';
      mockPrisma.client.organization.upsert.mockRejectedValueOnce(
        new Error('Connection terminated unexpectedly'),
      );

      await expect(
        service.resolveTenantContext({
          clerkUserId: 'clerk-user-1',
          clerkOrgId: 'clerk-org-acme',
          email: 'alice@acme.internal',
          role: UserRole.ADMIN,
        }),
      ).rejects.toThrow(ServiceUnavailableException);
    });

    it('returns non-production fallback TenantContext when Prisma is offline in dev/test', async () => {
      process.env.NODE_ENV = 'development';
      mockPrisma.client.organization.upsert.mockRejectedValueOnce(new Error('DB offline'));

      const fallback = await service.resolveTenantContext({
        clerkUserId: 'dev-user-99',
        clerkOrgId: 'dev-org-99',
        email: 'dev@acme.internal',
        role: UserRole.ADMIN,
      });

      expect(fallback).toEqual({
        organizationId: 'dev-org-99',
        userId: 'dev-user-99',
        userRole: UserRole.ADMIN,
        userEmail: 'dev@acme.internal',
        department: Department.ALL,
      });
    });
  });
});
