import type { AdminRole } from '../services/adminAuthService';
import type { OrderStatus } from '../types/shop';
import { canTransitionOrderStatus } from './orderStatus';

export type AdminTab =
  | 'backup'
  | 'dashboard'
  | 'products'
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
    'product.basic.write',
    'product.read',
    'product.stock.write',
    'product.visibility.write',
    'purchases.manage',
  ],
};

export const canRolePerform = (role: AdminRole, permission: AdminPermission) =>
  rolePermissions[role].includes(permission);

export const canRoleAccessTab = (role: AdminRole, tab: AdminTab) => {
  const tabPermissions: Record<AdminTab, AdminPermission | null> = {
    customers: 'customers.read',
    backup: 'backup.manage',
    dashboard: null,
    orders: 'orders.read',
    products: 'product.read',
    purchases: 'purchases.manage',
    promotions: 'promotions.manage',
    reports: 'reports.view',
    team: 'team.manage',
  };
  const permission = tabPermissions[tab];

  return permission ? canRolePerform(role, permission) : true;
};

export const canRoleManageOrderDetails = (role: AdminRole) => canRolePerform(role, 'orders.detail.write');
export const canRoleManageOrderPayment = (role: AdminRole) => canRolePerform(role, 'orders.payment.write');
export const canRoleManageCash = (role: AdminRole) => canRolePerform(role, 'cash.manage');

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
