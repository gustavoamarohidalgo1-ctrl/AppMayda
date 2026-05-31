import type { AdminRole } from '../services/adminAuthService';
import type { OrderStatus } from '../types/shop';
import { canTransitionOrderStatus } from './orderStatus';

export type AdminTab =
  | 'backup'
  | 'dashboard'
  | 'finance'
  | 'products'
  | 'pos'
  | 'purchases'
  | 'orders'
  | 'customers'
  | 'promotions'
  | 'reports'
  | 'team';
export type AdminPermission =
  | 'audit.read'
  | 'backup.manage'
  | 'cash.manage'
  | 'customers.read'
  | 'orders.cancel'
  | 'orders.dispatch.write'
  | 'orders.detail.write'
  | 'orders.payment.write'
  | 'orders.read'
  | 'orders.status.write'
  | 'pos.sell'
  | 'product.basic.write'
  | 'product.create'
  | 'product.delete'
  | 'product.export'
  | 'product.price.write'
  | 'product.read'
  | 'product.stock.write'
  | 'product.visibility.write'
  | 'purchases.manage'
  | 'promotions.manage'
  | 'reports.view'
  | 'team.manage';

export type AdminFieldPermission =
  | 'audit.metadata'
  | 'cash.counted_total'
  | 'cash.difference'
  | 'cash.expected_total'
  | 'order.payment'
  | 'product.cost'
  | 'product.margin'
  | 'product.price'
  | 'product.supplier'
  | 'promotion.discount';

export const adminPermissions = [
  'audit.read',
  'backup.manage',
  'cash.manage',
  'customers.read',
  'orders.cancel',
  'orders.dispatch.write',
  'orders.detail.write',
  'orders.payment.write',
  'orders.read',
  'orders.status.write',
  'pos.sell',
  'product.basic.write',
  'product.create',
  'product.delete',
  'product.export',
  'product.price.write',
  'product.read',
  'product.stock.write',
  'product.visibility.write',
  'purchases.manage',
  'promotions.manage',
  'reports.view',
  'team.manage',
] as const satisfies readonly AdminPermission[];

export const adminPermissionLabels: Record<AdminPermission, string> = {
  'audit.read': 'Leer auditoria',
  'backup.manage': 'Gestionar respaldos',
  'cash.manage': 'Gestionar caja',
  'customers.read': 'Leer clientes',
  'orders.cancel': 'Cancelar pedidos',
  'orders.dispatch.write': 'Asignar despacho',
  'orders.detail.write': 'Editar detalle pedido',
  'orders.payment.write': 'Cambiar pagos',
  'orders.read': 'Leer pedidos',
  'orders.status.write': 'Cambiar estados',
  'pos.sell': 'Venta rapida POS',
  'product.basic.write': 'Editar producto',
  'product.create': 'Crear producto',
  'product.delete': 'Archivar producto',
  'product.export': 'Exportar productos',
  'product.price.write': 'Cambiar precios',
  'product.read': 'Leer productos',
  'product.stock.write': 'Cambiar stock',
  'product.visibility.write': 'Cambiar visibilidad',
  'purchases.manage': 'Gestionar compras',
  'promotions.manage': 'Gestionar promociones',
  'reports.view': 'Ver reportes',
  'team.manage': 'Gestionar equipo',
};

export const adminFieldPermissions = [
  'audit.metadata',
  'cash.counted_total',
  'cash.difference',
  'cash.expected_total',
  'order.payment',
  'product.cost',
  'product.margin',
  'product.price',
  'product.supplier',
  'promotion.discount',
] as const satisfies readonly AdminFieldPermission[];

export const adminFieldPermissionLabels: Record<AdminFieldPermission, string> = {
  'audit.metadata': 'Metadatos de auditoria',
  'cash.counted_total': 'Caja contada',
  'cash.difference': 'Diferencia de caja',
  'cash.expected_total': 'Caja esperada',
  'order.payment': 'Datos de pago',
  'product.cost': 'Costo de producto',
  'product.margin': 'Margen de producto',
  'product.price': 'Precio de producto',
  'product.supplier': 'Proveedor de producto',
  'promotion.discount': 'Descuentos',
};

export const adminRoles = ['owner', 'seller', 'cashier', 'accountant', 'courier'] as const satisfies readonly AdminRole[];

export const adminTabs = [
  'dashboard',
  'pos',
  'orders',
  'products',
  'purchases',
  'customers',
  'finance',
  'reports',
  'promotions',
  'backup',
  'team',
] as const satisfies readonly AdminTab[];

export const roleLabels: Record<AdminRole, string> = {
  accountant: 'Contador',
  cashier: 'Cajero',
  courier: 'Repartidor',
  owner: 'Dueno',
  seller: 'Vendedor',
};

export const getDefaultTabForRole = (role: AdminRole): AdminTab =>
  role === 'courier' || role === 'cashier' ? 'orders' : role === 'accountant' ? 'reports' : 'dashboard';

const rolePermissions: Record<AdminRole, AdminPermission[]> = {
  courier: ['orders.read', 'orders.status.write'],
  accountant: [
    'audit.read',
    'customers.read',
    'orders.read',
    'product.export',
    'product.read',
    'reports.view',
  ],
  cashier: [
    'cash.manage',
    'orders.payment.write',
    'orders.read',
    'pos.sell',
    'product.read',
  ],
  owner: [
    'audit.read',
    'customers.read',
    'backup.manage',
    'cash.manage',
    'orders.cancel',
    'orders.dispatch.write',
    'orders.detail.write',
    'orders.payment.write',
    'orders.read',
    'orders.status.write',
    'pos.sell',
    'product.basic.write',
    'product.create',
    'product.delete',
    'product.export',
    'product.price.write',
    'product.read',
    'product.stock.write',
    'product.visibility.write',
    'purchases.manage',
    'promotions.manage',
    'reports.view',
    'team.manage',
  ],
  seller: [
    'customers.read',
    'orders.cancel',
    'orders.dispatch.write',
    'orders.detail.write',
    'orders.payment.write',
    'orders.read',
    'orders.status.write',
    'pos.sell',
    'product.basic.write',
    'product.read',
    'product.stock.write',
    'product.visibility.write',
    'purchases.manage',
  ],
};

const roleFieldPermissions: Record<AdminRole, AdminFieldPermission[]> = {
  accountant: [
    'audit.metadata',
    'cash.difference',
    'cash.expected_total',
    'product.cost',
    'product.margin',
    'product.price',
    'product.supplier',
  ],
  cashier: [
    'cash.counted_total',
    'order.payment',
  ],
  courier: [],
  owner: [...adminFieldPermissions],
  seller: [
    'order.payment',
    'product.price',
    'product.supplier',
    'promotion.discount',
  ],
};

export const canRolePerform = (role: AdminRole, permission: AdminPermission) =>
  rolePermissions[role].includes(permission);

export const getRolePermissions = (role: AdminRole) => [...rolePermissions[role]];

export const canRoleAccessField = (role: AdminRole, field: AdminFieldPermission) =>
  roleFieldPermissions[role].includes(field);

export const getRoleFieldPermissions = (role: AdminRole) => [...roleFieldPermissions[role]];

export const canRoleAccessTab = (role: AdminRole, tab: AdminTab) => {
  if (tab === 'finance') {
    return role === 'owner' || role === 'cashier' || role === 'accountant';
  }

  const permission = tabPermissionMap[tab];

  return permission ? canRolePerform(role, permission) : true;
};

export const canRoleManageOrderDetails = (role: AdminRole) => canRolePerform(role, 'orders.detail.write');
export const canRoleManageOrderPayment = (role: AdminRole) => canRolePerform(role, 'orders.payment.write');
export const canRoleManageCash = (role: AdminRole) => canRolePerform(role, 'cash.manage');

export type AdminPermissionMatrixRow = {
  defaultTab: AdminTab;
  fields: Array<{ allowed: boolean; field: AdminFieldPermission; label: string }>;
  permissions: Array<{ allowed: boolean; label: string; permission: AdminPermission }>;
  role: AdminRole;
  roleLabel: string;
  tabs: Array<{ allowed: boolean; tab: AdminTab }>;
};

export type AdminPermissionOverride = {
  allowed: boolean;
  createdAt?: string;
  createdBy?: string;
  permission: AdminPermission;
  reason?: string;
  updatedAt?: string;
  updatedBy?: string;
  userEmail: string;
};

export type AdminFieldPermissionOverride = {
  allowed: boolean;
  createdAt?: string;
  createdBy?: string;
  field: AdminFieldPermission;
  reason?: string;
  updatedAt?: string;
  updatedBy?: string;
  userEmail: string;
};

const normalizeEmail = (email?: string) => email?.trim().toLowerCase() ?? '';

export const normalizeAdminPermissionOverride = (
  override: AdminPermissionOverride,
): AdminPermissionOverride => ({
  ...override,
  permission: override.permission,
  reason: override.reason?.trim() || undefined,
  userEmail: normalizeEmail(override.userEmail),
});

export const normalizeAdminFieldPermissionOverride = (
  override: AdminFieldPermissionOverride,
): AdminFieldPermissionOverride => ({
  ...override,
  field: override.field,
  reason: override.reason?.trim() || undefined,
  userEmail: normalizeEmail(override.userEmail),
});

export const getAdminPermissionOverride = ({
  overrides,
  permission,
  userEmail,
}: {
  overrides: AdminPermissionOverride[];
  permission: AdminPermission;
  userEmail?: string;
}) => {
  const normalizedEmail = normalizeEmail(userEmail);

  if (!normalizedEmail) {
    return undefined;
  }

  return overrides
    .map(normalizeAdminPermissionOverride)
    .find((override) => override.userEmail === normalizedEmail && override.permission === permission);
};

export const canAdminPerformWithOverrides = ({
  overrides = [],
  permission,
  role,
  userEmail,
}: {
  overrides?: AdminPermissionOverride[];
  permission: AdminPermission;
  role: AdminRole;
  userEmail?: string;
}) => {
  const override = getAdminPermissionOverride({ overrides, permission, userEmail });

  return override ? override.allowed : canRolePerform(role, permission);
};

export const getAdminFieldPermissionOverride = ({
  field,
  overrides,
  userEmail,
}: {
  field: AdminFieldPermission;
  overrides: AdminFieldPermissionOverride[];
  userEmail?: string;
}) => {
  const normalizedEmail = normalizeEmail(userEmail);

  if (!normalizedEmail) {
    return undefined;
  }

  return overrides
    .map(normalizeAdminFieldPermissionOverride)
    .find((override) => override.userEmail === normalizedEmail && override.field === field);
};

export const canAdminAccessFieldWithOverrides = ({
  field,
  overrides = [],
  role,
  userEmail,
}: {
  field: AdminFieldPermission;
  overrides?: AdminFieldPermissionOverride[];
  role: AdminRole;
  userEmail?: string;
}) => {
  const override = getAdminFieldPermissionOverride({ field, overrides, userEmail });

  return override ? override.allowed : canRoleAccessField(role, field);
};

export const getAdminEffectivePermissions = ({
  overrides = [],
  role,
  userEmail,
}: {
  overrides?: AdminPermissionOverride[];
  role: AdminRole;
  userEmail?: string;
}) =>
  adminPermissions.filter((permission) =>
    canAdminPerformWithOverrides({
      overrides,
      permission,
      role,
      userEmail,
    }),
  );

const tabPermissionMap: Record<AdminTab, AdminPermission | null> = {
  customers: 'customers.read',
  backup: 'backup.manage',
  dashboard: null,
  finance: 'reports.view',
  orders: 'orders.read',
  pos: 'pos.sell',
  products: 'product.read',
  purchases: 'purchases.manage',
  promotions: 'promotions.manage',
  reports: 'reports.view',
  team: 'team.manage',
};

export const canAdminAccessTabWithOverrides = ({
  overrides = [],
  role,
  tab,
  userEmail,
}: {
  overrides?: AdminPermissionOverride[];
  role: AdminRole;
  tab: AdminTab;
  userEmail?: string;
}) => {
  if (tab === 'finance') {
    return (
      canAdminPerformWithOverrides({ overrides, permission: 'reports.view', role, userEmail }) ||
      canAdminPerformWithOverrides({ overrides, permission: 'cash.manage', role, userEmail })
    );
  }

  const permission = tabPermissionMap[tab];

  return permission
    ? canAdminPerformWithOverrides({ overrides, permission, role, userEmail })
    : true;
};

export const buildAdminPermissionMatrix = (): AdminPermissionMatrixRow[] =>
  adminRoles.map((role) => ({
    defaultTab: getDefaultTabForRole(role),
    permissions: adminPermissions.map((permission) => ({
      allowed: canRolePerform(role, permission),
      label: adminPermissionLabels[permission],
      permission,
    })),
    fields: adminFieldPermissions.map((field) => ({
      allowed: canRoleAccessField(role, field),
      field,
      label: adminFieldPermissionLabels[field],
    })),
    role,
    roleLabel: roleLabels[role],
    tabs: adminTabs.map((tab) => ({
      allowed: canRoleAccessTab(role, tab),
      tab,
    })),
  }));

export const canRoleChangeOrderStatus = (
  role: AdminRole,
  currentStatus: OrderStatus,
  nextStatus: OrderStatus,
) => {
  if (!canTransitionOrderStatus(currentStatus, nextStatus)) {
    return false;
  }

  if (!canRolePerform(role, 'orders.status.write')) {
    return false;
  }

  if (nextStatus === 'cancelled') {
    return canRolePerform(role, 'orders.cancel');
  }

  if (role === 'owner' || role === 'seller') {
    return true;
  }

  return currentStatus === 'ready' && nextStatus === 'delivered';
};
