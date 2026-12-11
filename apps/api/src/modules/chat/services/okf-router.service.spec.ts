import { describe, expect, it } from 'vitest';
import { Department, TenantContext, UserRole } from '@knowledge/shared';
import { OkfRouterService } from './okf-router.service';

describe('OkfRouterService', () => {
  const router = new OkfRouterService();

  const memberTenant: TenantContext = {
    organizationId: 'org-1',
    userId: 'user-member',
    userRole: UserRole.MEMBER,
    userEmail: 'member@veriknow.io',
    department: Department.ENGINEERING,
  };

  const adminTenant: TenantContext = {
    organizationId: 'org-1',
    userId: 'user-admin',
    userRole: UserRole.ADMIN,
    userEmail: 'admin@veriknow.io',
    department: Department.ALL,
  };

  it('routes static English policy allowance questions to Tier 1 OKF with >= 0.82 confidence', () => {
    const result = router.route('How many annual leave days do employees get?', memberTenant);
    expect(result.decision).toBe('tier1_okf');
    expect(result.language).toBe('en');
    expect(result.topScore).toBeGreaterThanOrEqual(0.82);
    expect(result.requiresLiveContext).toBe(false);
    expect(result.matchedEntry?.id).toBe('hr-001');
  });

  it('routes static Myanmar Unicode policy questions to Tier 1 OKF without whitespace dependency', () => {
    const result = router.route('ဝန်ထမ်းခွင့်ရက် ဘယ်နှစ်ရက် ခံစားခွင့်ရှိလဲ။', memberTenant);
    expect(result.decision).toBe('tier1_okf');
    expect(result.language).toBe('my');
    expect(result.topScore).toBeGreaterThanOrEqual(0.82);
    expect(result.requiresLiveContext).toBe(false);
    expect(result.matchedEntry?.id).toBe('hr-001');
  });

  it('bypasses Tier 1 to Tier 3 when temporal or personal live signals are present', () => {
    const enLive = router.route('How many remaining leave days do I have left today?', memberTenant);
    expect(enLive.decision).toBe('tier3_agent');
    expect(enLive.requiresLiveContext).toBe(true);

    const myLive = router.route('ဒီနေ့ ကျွန်တော့် ခွင့်ရက် လက်ကျန် ဘယ်နှစ်ရက် ကျန်သေးလဲ', memberTenant);
    expect(myLive.decision).toBe('tier3_agent');
    expect(myLive.requiresLiveContext).toBe(true);
  });

  it('bypasses Tier 1 to Tier 3 when state-mutation signals are present', () => {
    const mutation = router.route('Please create an IT support ticket for my VPN issue', memberTenant);
    expect(mutation.decision).toBe('tier3_agent');
    expect(mutation.requiresLiveContext).toBe(true);
  });

  it('enforces allowed_roles RBAC filtering so MEMBER cannot match ADMIN-only OKF entries', () => {
    const memberRes = router.route(
      'What is the executive compensation and payroll audit policy?',
      memberTenant,
    );
    expect(memberRes.matchedEntry?.id).not.toBe('hr-002');
    expect(memberRes.decision).not.toBe('tier1_okf');

    const adminRes = router.route(
      'What is the executive compensation and payroll audit policy?',
      adminTenant,
    );
    expect(adminRes.decision).toBe('tier1_okf');
    expect(adminRes.matchedEntry?.id).toBe('hr-002');
  });

  it('flattens OKF v1 advice arrays with deterministic stable IDs', () => {
    const flattened = router.flattenDocument({
      okf_version: '1.0',
      domain: 'legacy',
      language: ['en', 'my'],
      knowledge_areas: {
        ops: {
          title: 'Operations',
          policies: [],
          procedures: [],
          sops: [],
          tips: [],
          advice: ['Always back up before migration.'],
          advice_my: ['Migration မလုပ်မီ backup အမြဲယူပါ။'],
        },
      },
      faqs: [],
    });

    expect(flattened).toHaveLength(1);
    expect(flattened[0]?.id).toBe('ops-advice-0');
    expect(flattened[0]?.contentHash).toMatch(/^[a-f0-9]{64}$/);
  });
});
