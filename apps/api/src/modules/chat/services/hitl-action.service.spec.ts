import { BadRequestException, ForbiddenException, NotFoundException } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import { Department, TenantContext, TicketStatus, UserRole } from '@knowledge/shared';
import { HitlActionService } from './hitl-action.service';

describe('HitlActionService', () => {
  const userA: TenantContext = {
    organizationId: 'org-alpha',
    userId: 'user-1',
    userRole: UserRole.ADMIN,
    userEmail: 'u1@alpha.io',
    department: Department.ALL,
  };

  const userBSameOrg: TenantContext = {
    organizationId: 'org-alpha',
    userId: 'user-2',
    userRole: UserRole.ADMIN,
    userEmail: 'u2@alpha.io',
    department: Department.ALL,
  };

  const userOtherOrg: TenantContext = {
    organizationId: 'org-beta',
    userId: 'user-1',
    userRole: UserRole.ADMIN,
    userEmail: 'u1@beta.io',
    department: Department.ALL,
  };

  it('creates a pending action token and executes once atomically on confirm', async () => {
    const createTicketMock = vi.fn().mockResolvedValue({
      ticketId: 't-100',
      status: TicketStatus.OPEN,
      message: 'Ticket created',
    });
    const auditMock = { recordEvent: vi.fn().mockResolvedValue(undefined) };

    const service = new HitlActionService(
      undefined,
      undefined,
      { createInternalTicket: createTicketMock } as any,
      auditMock as any,
    );

    const pending = await service.createPendingAction(userA, {
      kind: 'ticket',
      toolName: 'create_internal_ticket',
      args: { title: 'VPN Down', description: 'Cannot connect', priority: 'HIGH', category: 'IT' },
      summary: 'Create IT ticket',
    });

    expect(pending.action_id).toBeTruthy();

    const confirmed = await service.confirmAndConsume(userA, pending.action_id);
    expect(confirmed.toolName).toBe('create_internal_ticket');
    expect(createTicketMock).toHaveBeenCalledTimes(1);
    expect(auditMock.recordEvent).toHaveBeenCalledTimes(1);

    // Replay attempt must fail
    await expect(service.confirmAndConsume(userA, pending.action_id)).rejects.toThrow(
      NotFoundException,
    );
  });

  it('rejects cross-user and cross-tenant confirmation without consuming the token', async () => {
    const createTicketMock = vi.fn().mockResolvedValue({
      ticketId: 't-101',
      status: TicketStatus.OPEN,
      message: 'Ticket created',
    });
    const service = new HitlActionService(
      undefined,
      undefined,
      { createInternalTicket: createTicketMock } as any,
    );

    const pending = await service.createPendingAction(userA, {
      kind: 'ticket',
      toolName: 'create_internal_ticket',
      args: { title: 'Test', description: 'Desc', priority: 'LOW', category: 'OPS' },
      summary: 'Create OPS ticket',
    });

    await expect(service.confirmAndConsume(userBSameOrg, pending.action_id)).rejects.toThrow(
      ForbiddenException,
    );
    await expect(service.confirmAndConsume(userOtherOrg, pending.action_id)).rejects.toThrow(
      ForbiddenException,
    );

    // Original owner can still confirm after blocked attempts
    const res = await service.confirmAndConsume(userA, pending.action_id);
    expect(res.toolName).toBe('create_internal_ticket');
  });

  it('rejects expired pending action tokens', async () => {
    const service = new HitlActionService(undefined, undefined, {
      createInternalTicket: vi.fn(),
    } as any);

    const pending = await service.createPendingAction(userA, {
      kind: 'ticket',
      toolName: 'create_internal_ticket',
      args: { title: 'Expired', description: 'Desc', priority: 'LOW', category: 'IT' },
      summary: 'Expired action',
      ttlSeconds: -1,
    });

    await expect(service.confirmAndConsume(userA, pending.action_id)).rejects.toThrow(
      BadRequestException,
    );
  });
});
