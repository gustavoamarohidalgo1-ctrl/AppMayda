import { useMemo } from 'react';

import { isLocalAdminModeEnabled } from '@appmayda/shared/admin';
import type { AdminSession } from '@appmayda/shared/admin';
import { shouldUseSupabaseAdminAuth } from '@appmayda/shared/admin';
import {
  getAdminLoginLockStatus,
  getAdminSessionExpiryStatus,
  type AdminLoginLockState,
} from '@appmayda/shared/admin';
import { canRolePerform } from '@appmayda/shared/admin';

type UseAdminSessionParams = {
  adminSession: AdminSession | null;
  loginLockState: AdminLoginLockState;
  sessionClock: Date;
};

export function useAdminSession({
  adminSession,
  loginLockState,
  sessionClock,
}: UseAdminSessionParams) {
  const adminRole = adminSession?.role ?? 'owner';
  const loginLockStatus = getAdminLoginLockStatus(loginLockState, sessionClock);
  const sessionExpiryStatus = getAdminSessionExpiryStatus(adminSession?.expiresAt, sessionClock);

  const permissions = useMemo(
    () => ({
      canCreateProducts: canRolePerform(adminRole, 'product.create'),
      canDeleteProducts: canRolePerform(adminRole, 'product.delete'),
      canEditProductDetails: canRolePerform(adminRole, 'product.basic.write'),
      canEditProductPrice: canRolePerform(adminRole, 'product.price.write'),
      canEditProductStock: canRolePerform(adminRole, 'product.stock.write'),
      canEditProductVisibility: canRolePerform(adminRole, 'product.visibility.write'),
      canExportProducts: canRolePerform(adminRole, 'product.export'),
      canManageCash: canRolePerform(adminRole, 'cash.manage'),
      canManageBackups: canRolePerform(adminRole, 'backup.manage'),
      canManageCatalog: canRolePerform(adminRole, 'product.read'),
      canManageOrderPayment: canRolePerform(adminRole, 'orders.payment.write'),
      canManagePromotions: canRolePerform(adminRole, 'promotions.manage'),
      canManageTeam: canRolePerform(adminRole, 'team.manage'),
      canReadAudit: canRolePerform(adminRole, 'audit.read'),
      canViewReports: canRolePerform(adminRole, 'reports.view'),
    }),
    [adminRole],
  );

  return {
    adminRole,
    ...permissions,
    localAdminEnabled: isLocalAdminModeEnabled(),
    loginLockStatus,
    sessionExpiryStatus,
    useSupabaseAuth: shouldUseSupabaseAdminAuth(),
  };
}
