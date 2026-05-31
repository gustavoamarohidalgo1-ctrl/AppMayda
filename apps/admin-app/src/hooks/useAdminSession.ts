import { useMemo } from 'react';

import { isLocalAdminModeEnabled } from '@appmayda/shared/admin';
import type { AdminSession } from '@appmayda/shared/admin';
import { shouldUseSupabaseAdminAuth } from '@appmayda/shared/admin';
import {
  getAdminLoginLockStatus,
  getAdminSessionExpiryStatus,
  type AdminLoginLockState,
} from '@appmayda/shared/admin';
import {
  canAdminAccessTabWithOverrides,
  canAdminPerformWithOverrides,
  getAdminEffectivePermissions,
  type AdminPermissionOverride,
  type AdminTab,
} from '@appmayda/shared/admin';

type UseAdminSessionParams = {
  adminSession: AdminSession | null;
  loginLockState: AdminLoginLockState;
  permissionOverrides?: AdminPermissionOverride[];
  sessionClock: Date;
};

export function useAdminSession({
  adminSession,
  loginLockState,
  permissionOverrides = [],
  sessionClock,
}: UseAdminSessionParams) {
  const adminRole = adminSession?.role ?? 'owner';
  const adminEmail = adminSession?.email;
  const loginLockStatus = getAdminLoginLockStatus(loginLockState, sessionClock);
  const sessionExpiryStatus = getAdminSessionExpiryStatus(adminSession?.expiresAt, sessionClock);

  const permissions = useMemo(
    () => ({
      canCreateProducts: canAdminPerformWithOverrides({ overrides: permissionOverrides, permission: 'product.create', role: adminRole, userEmail: adminEmail }),
      canDeleteProducts: canAdminPerformWithOverrides({ overrides: permissionOverrides, permission: 'product.delete', role: adminRole, userEmail: adminEmail }),
      canEditProductDetails: canAdminPerformWithOverrides({ overrides: permissionOverrides, permission: 'product.basic.write', role: adminRole, userEmail: adminEmail }),
      canEditProductPrice: canAdminPerformWithOverrides({ overrides: permissionOverrides, permission: 'product.price.write', role: adminRole, userEmail: adminEmail }),
      canEditProductStock: canAdminPerformWithOverrides({ overrides: permissionOverrides, permission: 'product.stock.write', role: adminRole, userEmail: adminEmail }),
      canEditProductVisibility: canAdminPerformWithOverrides({ overrides: permissionOverrides, permission: 'product.visibility.write', role: adminRole, userEmail: adminEmail }),
      canExportProducts: canAdminPerformWithOverrides({ overrides: permissionOverrides, permission: 'product.export', role: adminRole, userEmail: adminEmail }),
      canManageCash: canAdminPerformWithOverrides({ overrides: permissionOverrides, permission: 'cash.manage', role: adminRole, userEmail: adminEmail }),
      canManageBackups: canAdminPerformWithOverrides({ overrides: permissionOverrides, permission: 'backup.manage', role: adminRole, userEmail: adminEmail }),
      canManageCatalog: canAdminPerformWithOverrides({ overrides: permissionOverrides, permission: 'product.read', role: adminRole, userEmail: adminEmail }),
      canManageOrderPayment: canAdminPerformWithOverrides({ overrides: permissionOverrides, permission: 'orders.payment.write', role: adminRole, userEmail: adminEmail }),
      canManagePromotions: canAdminPerformWithOverrides({ overrides: permissionOverrides, permission: 'promotions.manage', role: adminRole, userEmail: adminEmail }),
      canManageTeam: canAdminPerformWithOverrides({ overrides: permissionOverrides, permission: 'team.manage', role: adminRole, userEmail: adminEmail }),
      canReadAudit: canAdminPerformWithOverrides({ overrides: permissionOverrides, permission: 'audit.read', role: adminRole, userEmail: adminEmail }),
      canViewReports: canAdminPerformWithOverrides({ overrides: permissionOverrides, permission: 'reports.view', role: adminRole, userEmail: adminEmail }),
      effectivePermissions: getAdminEffectivePermissions({
        overrides: permissionOverrides,
        role: adminRole,
        userEmail: adminEmail,
      }),
    }),
    [adminEmail, adminRole, permissionOverrides],
  );
  const canAccessTab = useMemo(
    () => (tab: AdminTab) =>
      canAdminAccessTabWithOverrides({
        overrides: permissionOverrides,
        role: adminRole,
        tab,
        userEmail: adminEmail,
      }),
    [adminEmail, adminRole, permissionOverrides],
  );

  return {
    adminRole,
    canAccessTab,
    ...permissions,
    localAdminEnabled: isLocalAdminModeEnabled(),
    loginLockStatus,
    sessionExpiryStatus,
    useSupabaseAuth: shouldUseSupabaseAdminAuth(),
  };
}
