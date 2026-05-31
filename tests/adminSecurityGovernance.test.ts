import assert from 'node:assert/strict';
import test from 'node:test';

import type { AdminTeamMember } from '../packages/shared/src/services/adminTeamService';
import type { AuditEvent } from '../packages/shared/src/services/auditService';
import { buildAdminSecurityGovernanceReport } from '../packages/shared/src/utils/adminSecurityGovernance';
import { canRolePerform, getRolePermissions } from '../packages/shared/src/utils/adminPermissions';

const teamMembers: AdminTeamMember[] = [
  {
    createdAt: '2026-05-27T09:00:00.000Z',
    email: 'dueno@mayda.test',
    role: 'owner',
    storeId: 'main',
  },
  {
    createdAt: '2026-05-27T09:00:00.000Z',
    email: 'caja@mayda.test',
    role: 'cashier',
    storeId: 'sur',
  },
];

const auditEvents: AuditEvent[] = [
  {
    action: 'admin_login_failed',
    actorEmail: 'intruso@mayda.test',
    createdAt: '2026-05-27T10:00:00.000Z',
    detail: 'Intento fallido',
    deviceId: 'dev-1',
    entityId: 'intruso@mayda.test',
    entityType: 'admin_user',
    id: 'audit-1',
    metadata: { storeId: 'sur' },
    riskLevel: 'high',
  },
  {
    action: 'admin_login_succeeded',
    actorEmail: 'dueno@mayda.test',
    createdAt: '2026-05-27T10:05:00.000Z',
    detail: 'Owner',
    deviceId: 'dev-2',
    entityId: 'dueno@mayda.test',
    entityType: 'admin_user',
    id: 'audit-2',
    metadata: { storeId: 'main' },
    riskLevel: 'normal',
    sessionId: 'session-1',
  },
];

test('admin security governance summarizes granular permissions, store scopes and sessions', () => {
  const report = buildAdminSecurityGovernanceReport({
    auditEvents,
    currentRole: 'cashier',
    loginLockStatus: {
      attemptsLeft: 2,
      failedAttempts: 3,
      isLocked: false,
      remainingMs: 0,
    },
    now: new Date('2026-05-27T11:00:00.000Z'),
    teamMembers,
  });

  assert.equal(canRolePerform('cashier', 'cash.manage'), true);
  assert.equal(canRolePerform('cashier', 'team.manage'), false);
  assert.equal(getRolePermissions('owner').includes('team.manage'), true);
  assert.equal(report.riskLevel, 'medium');
  assert.equal(report.summary.failedLoginCount, 1);
  assert.equal(report.storeScopes.some((scope) => scope.storeId === 'sur'), true);
  assert.equal(report.sessionHistory[0]?.actorEmail, 'dueno@mayda.test');
  assert.equal(report.currentRolePermissions.some((permission) => permission.key === 'cash.manage' && permission.enabled), true);
  assert.equal(report.currentRoleBlockedActions.some((action) => action.permission === 'team.manage'), true);
  assert.match(report.currentRoleBlockedActions.find((action) => action.permission === 'team.manage')?.reason ?? '', /Cajero/);
  assert.equal(report.roleMatrix.find((role) => role.role === 'cashier')?.blockedActions.some((action) => action.permission === 'team.manage'), true);
  assert.equal(report.sensitiveActions.every((action) => action.requiresStrongConfirmation), true);
});
