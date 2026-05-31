import type { AdminRole } from '../services/adminAuthService';
import type { AdminTeamMember } from '../services/adminTeamService';
import type { AuditEvent } from '../services/auditService';
import type { AdminLoginLockStatus, StrongConfirmationAction } from './adminOperationalSecurity';
import {
  adminPermissionLabels,
  adminPermissions,
  canRolePerform,
  getRolePermissions,
  roleLabels,
  type AdminPermission,
} from './adminPermissions';
import { DEFAULT_STORE_ID, normalizeStoreId } from './multiStore';

export type AdminSecurityRiskLevel = 'high' | 'low' | 'medium';

export type AdminSecurityPermissionLine = {
  enabled: boolean;
  key: AdminPermission;
  label: string;
};

export type AdminBlockedActionLine = {
  label: string;
  permission: AdminPermission;
  reason: string;
};

export type AdminSecurityRoleLine = {
  activeUsers: number;
  blockedActions: AdminBlockedActionLine[];
  grantedCount: number;
  permissions: AdminSecurityPermissionLine[];
  role: AdminRole;
  roleLabel: string;
};

export type AdminSecuritySessionLine = {
  action: string;
  actorEmail: string;
  createdAt: string;
  deviceId: string;
  id: string;
  riskLevel: AuditEvent['riskLevel'];
  sessionId?: string;
  storeId: string;
};

export type AdminSecurityStoreScopeLine = {
  adminCount: number;
  ownerCount: number;
  roles: AdminRole[];
  storeId: string;
};

export type AdminSensitiveActionLine = {
  action: StrongConfirmationAction;
  audited: boolean;
  label: string;
  permission: AdminPermission;
  requiresStrongConfirmation: boolean;
};

export type AdminSecurityGovernanceReport = {
  currentRoleBlockedActions: AdminBlockedActionLine[];
  currentRolePermissions: AdminSecurityPermissionLine[];
  generatedAt: string;
  highRiskEvents: AuditEvent[];
  loginGuard: {
    attemptsLeft: number;
    failedAttempts: number;
    isLocked: boolean;
    label: string;
    lockedUntil?: string;
  };
  roleMatrix: AdminSecurityRoleLine[];
  riskLevel: AdminSecurityRiskLevel;
  sensitiveActions: AdminSensitiveActionLine[];
  sessionHistory: AdminSecuritySessionLine[];
  storeScopes: AdminSecurityStoreScopeLine[];
  summary: {
    failedLoginCount: number;
    globalOwnerCount: number;
    highRiskEventCount: number;
    lockedLoginCount: number;
    permissionCount: number;
    sensitiveActionCount: number;
    sessionEventCount: number;
    storeScopedUserCount: number;
  };
};

const roles: AdminRole[] = ['owner', 'seller', 'cashier', 'courier', 'accountant'];
const sessionActionSignals = ['admin_login', 'admin_logout', 'admin_session'];

const sensitiveActionDefinitions: AdminSensitiveActionLine[] = [
  {
    action: 'approve_payment_refund',
    audited: true,
    label: 'Aprobar reembolso',
    permission: 'orders.payment.write',
    requiresStrongConfirmation: true,
  },
  {
    action: 'approve_price_change',
    audited: true,
    label: 'Cambio grande de precio',
    permission: 'product.price.write',
    requiresStrongConfirmation: true,
  },
  {
    action: 'cancel_order',
    audited: true,
    label: 'Cancelar pedido',
    permission: 'orders.cancel',
    requiresStrongConfirmation: true,
  },
  {
    action: 'change_admin_role',
    audited: true,
    label: 'Cambiar rol admin',
    permission: 'team.manage',
    requiresStrongConfirmation: true,
  },
  {
    action: 'change_payment_status',
    audited: true,
    label: 'Cambiar estado de pago',
    permission: 'orders.payment.write',
    requiresStrongConfirmation: true,
  },
  {
    action: 'close_cash_day',
    audited: true,
    label: 'Cerrar caja',
    permission: 'cash.manage',
    requiresStrongConfirmation: true,
  },
  {
    action: 'archive_product',
    audited: true,
    label: 'Archivar producto',
    permission: 'product.delete',
    requiresStrongConfirmation: true,
  },
  {
    action: 'remove_admin_user',
    audited: true,
    label: 'Quitar acceso admin',
    permission: 'team.manage',
    requiresStrongConfirmation: true,
  },
  {
    action: 'restore_catalog',
    audited: true,
    label: 'Restaurar catalogo',
    permission: 'backup.manage',
    requiresStrongConfirmation: true,
  },
  {
    action: 'restore_full_backup',
    audited: true,
    label: 'Restaurar respaldo completo',
    permission: 'backup.manage',
    requiresStrongConfirmation: true,
  },
];

const getAuditStoreId = (event: AuditEvent) => {
  const metadataStoreId = event.metadata?.storeId;
  const metadataSnakeStoreId = event.metadata?.store_id;

  if (typeof metadataStoreId === 'string') {
    return normalizeStoreId(metadataStoreId);
  }

  if (typeof metadataSnakeStoreId === 'string') {
    return normalizeStoreId(metadataSnakeStoreId);
  }

  return DEFAULT_STORE_ID;
};

const createPermissionLines = (role: AdminRole): AdminSecurityPermissionLine[] =>
  adminPermissions.map((permission) => ({
    enabled: canRolePerform(role, permission),
    key: permission,
    label: adminPermissionLabels[permission],
  }));

const createBlockedActionLines = (role: AdminRole): AdminBlockedActionLine[] =>
  createPermissionLines(role)
    .filter((permission) => !permission.enabled)
    .map((permission) => ({
      label: permission.label,
      permission: permission.key,
      reason: `El rol ${roleLabels[role]} no incluye el permiso ${permission.label}. Pide a un dueno cambiar el rol o ejecutar la accion.`,
    }));

const isSessionAuditEvent = (event: AuditEvent) =>
  sessionActionSignals.some((signal) => event.action.includes(signal));

export const buildAdminSecurityGovernanceReport = ({
  auditEvents,
  currentRole,
  loginLockStatus,
  now = new Date(),
  teamMembers,
}: {
  auditEvents: AuditEvent[];
  currentRole: AdminRole;
  loginLockStatus?: AdminLoginLockStatus;
  now?: Date;
  teamMembers: AdminTeamMember[];
}): AdminSecurityGovernanceReport => {
  const normalizedTeamMembers = teamMembers.map((member) => ({
    ...member,
    storeId: normalizeStoreId(member.storeId),
  }));
  const highRiskEvents = auditEvents.filter((event) => event.riskLevel === 'high');
  const failedLoginEvents = auditEvents.filter((event) => event.action.includes('admin_login_failed'));
  const lockedLoginEvents = auditEvents.filter((event) => event.action.includes('admin_login_locked'));
  const sessionHistory = auditEvents
    .filter(isSessionAuditEvent)
    .sort((first, second) => Date.parse(second.createdAt) - Date.parse(first.createdAt))
    .slice(0, 8)
    .map((event) => ({
      action: event.action,
      actorEmail: event.actorEmail,
      createdAt: event.createdAt,
      deviceId: event.deviceId,
      id: event.id,
      riskLevel: event.riskLevel,
      sessionId: event.sessionId,
      storeId: getAuditStoreId(event),
    }));
  const storeScopeMap = normalizedTeamMembers.reduce<Map<string, AdminSecurityStoreScopeLine>>((summary, member) => {
    const storeId = normalizeStoreId(member.storeId);
    const current = summary.get(storeId) ?? {
      adminCount: 0,
      ownerCount: 0,
      roles: [],
      storeId,
    };

    current.adminCount += 1;

    if (member.role === 'owner') {
      current.ownerCount += 1;
    }

    if (!current.roles.includes(member.role)) {
      current.roles.push(member.role);
    }

    summary.set(storeId, current);
    return summary;
  }, new Map<string, AdminSecurityStoreScopeLine>());
  const roleMatrix = roles.map((role) => ({
    activeUsers: normalizedTeamMembers.filter((member) => member.role === role).length,
    blockedActions: createBlockedActionLines(role),
    grantedCount: getRolePermissions(role).length,
    permissions: createPermissionLines(role),
    role,
    roleLabel: roleLabels[role],
  }));
  const riskLevel: AdminSecurityRiskLevel =
    (loginLockStatus?.isLocked ?? false) || highRiskEvents.length >= 3
      ? 'high'
      : failedLoginEvents.length > 0 || highRiskEvents.length > 0
        ? 'medium'
        : 'low';

  return {
    currentRoleBlockedActions: createBlockedActionLines(currentRole),
    currentRolePermissions: createPermissionLines(currentRole),
    generatedAt: now.toISOString(),
    highRiskEvents: highRiskEvents.slice(0, 8),
    loginGuard: {
      attemptsLeft: loginLockStatus?.attemptsLeft ?? 0,
      failedAttempts: loginLockStatus?.failedAttempts ?? failedLoginEvents.length,
      isLocked: loginLockStatus?.isLocked ?? lockedLoginEvents.length > 0,
      label: loginLockStatus?.isLocked
        ? 'Bloqueado temporalmente'
        : failedLoginEvents.length > 0
          ? 'Intentos fallidos recientes'
          : 'Acceso estable',
      lockedUntil: loginLockStatus?.lockedUntil,
    },
    riskLevel,
    roleMatrix,
    sensitiveActions: sensitiveActionDefinitions,
    sessionHistory,
    storeScopes: [...storeScopeMap.values()].sort((first, second) => first.storeId.localeCompare(second.storeId)),
    summary: {
      failedLoginCount: failedLoginEvents.length,
      globalOwnerCount: normalizedTeamMembers.filter((member) => member.role === 'owner').length,
      highRiskEventCount: highRiskEvents.length,
      lockedLoginCount: lockedLoginEvents.length,
      permissionCount: adminPermissions.length,
      sensitiveActionCount: sensitiveActionDefinitions.length,
      sessionEventCount: sessionHistory.length,
      storeScopedUserCount: normalizedTeamMembers.filter((member) => normalizeStoreId(member.storeId) !== DEFAULT_STORE_ID).length,
    },
  };
};
