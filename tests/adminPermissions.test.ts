import assert from 'node:assert/strict';
import test from 'node:test';

import {
  adminPermissions,
  adminFieldPermissions,
  adminRoles,
  adminTabs,
  buildAdminPermissionMatrix,
  canAdminAccessFieldWithOverrides,
  canAdminAccessTabWithOverrides,
  canAdminPerformWithOverrides,
  canRoleAccessField,
  canRoleAccessTab,
  canRoleChangeOrderStatus,
  canRoleManageOrderDetails,
  canRolePerform,
  getRoleFieldPermissions,
  getDefaultTabForRole,
  type AdminFieldPermission,
  type AdminPermission,
  type AdminTab,
} from '../packages/shared/src/utils/adminPermissions';
import type { AdminRole } from '../packages/shared/src/services/adminAuthService';

const expectedPermissionsByRole: Record<AdminRole, AdminPermission[]> = {
  accountant: ['audit.read', 'customers.read', 'orders.read', 'product.export', 'product.read', 'reports.view'],
  cashier: ['cash.manage', 'orders.payment.write', 'orders.read', 'pos.sell', 'product.read'],
  courier: ['orders.read', 'orders.status.write'],
  owner: [...adminPermissions],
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

const expectedTabsByRole: Record<AdminRole, AdminTab[]> = {
  accountant: ['dashboard', 'orders', 'products', 'customers', 'finance', 'reports'],
  cashier: ['dashboard', 'pos', 'orders', 'products', 'finance'],
  courier: ['dashboard', 'orders'],
  owner: [...adminTabs],
  seller: ['dashboard', 'pos', 'orders', 'products', 'purchases', 'customers'],
};

const expectedFieldsByRole: Record<AdminRole, AdminFieldPermission[]> = {
  accountant: [
    'audit.metadata',
    'cash.difference',
    'cash.expected_total',
    'product.cost',
    'product.margin',
    'product.price',
    'product.supplier',
  ],
  cashier: ['cash.counted_total', 'order.payment'],
  courier: [],
  owner: [...adminFieldPermissions],
  seller: ['order.payment', 'product.price', 'product.supplier', 'promotion.discount'],
};

test('admin roles only access their operational tabs', () => {
  assert.equal(canRoleAccessTab('owner', 'team'), true);
  assert.equal(canRoleAccessTab('owner', 'backup'), true);
  assert.equal(canRoleAccessTab('seller', 'products'), true);
  assert.equal(canRoleAccessTab('seller', 'pos'), true);
  assert.equal(canRoleAccessTab('seller', 'purchases'), true);
  assert.equal(canRoleAccessTab('seller', 'reports'), false);
  assert.equal(canRoleAccessTab('seller', 'finance'), false);
  assert.equal(canRoleAccessTab('seller', 'backup'), false);
  assert.equal(canRoleAccessTab('cashier', 'orders'), true);
  assert.equal(canRoleAccessTab('cashier', 'pos'), true);
  assert.equal(canRoleAccessTab('cashier', 'products'), true);
  assert.equal(canRoleAccessTab('cashier', 'reports'), false);
  assert.equal(canRoleAccessTab('cashier', 'finance'), true);
  assert.equal(canRoleAccessTab('courier', 'orders'), true);
  assert.equal(canRoleAccessTab('courier', 'products'), false);
  assert.equal(canRoleAccessTab('courier', 'purchases'), false);
  assert.equal(canRoleAccessTab('accountant', 'reports'), true);
  assert.equal(canRoleAccessTab('accountant', 'finance'), true);
  assert.equal(canRoleAccessTab('accountant', 'team'), false);
  assert.equal(getDefaultTabForRole('accountant'), 'reports');
  assert.equal(getDefaultTabForRole('cashier'), 'orders');
  assert.equal(getDefaultTabForRole('courier'), 'orders');
});

test('order detail changes are limited to owner and seller', () => {
  assert.equal(canRoleManageOrderDetails('owner'), true);
  assert.equal(canRoleManageOrderDetails('seller'), true);
  assert.equal(canRoleManageOrderDetails('cashier'), false);
  assert.equal(canRoleManageOrderDetails('courier'), false);
});

test('courier can only move ready orders to delivered', () => {
  assert.equal(canRoleChangeOrderStatus('owner', 'pending', 'confirmed'), true);
  assert.equal(canRoleChangeOrderStatus('seller', 'confirmed', 'ready'), true);
  assert.equal(canRoleChangeOrderStatus('cashier', 'ready', 'delivered'), false);
  assert.equal(canRoleChangeOrderStatus('courier', 'ready', 'delivered'), true);
  assert.equal(canRoleChangeOrderStatus('courier', 'pending', 'confirmed'), false);
  assert.equal(canRoleChangeOrderStatus('courier', 'ready', 'cancelled'), false);
});

test('fine-grained admin permissions separate stock, price, reports and team', () => {
  assert.equal(canRolePerform('owner', 'product.price.write'), true);
  assert.equal(canRolePerform('owner', 'reports.view'), true);
  assert.equal(canRolePerform('owner', 'team.manage'), true);
  assert.equal(canRolePerform('owner', 'backup.manage'), true);
  assert.equal(canRolePerform('seller', 'product.stock.write'), true);
  assert.equal(canRolePerform('seller', 'purchases.manage'), true);
  assert.equal(canRolePerform('seller', 'product.price.write'), false);
  assert.equal(canRolePerform('seller', 'reports.view'), false);
  assert.equal(canRolePerform('seller', 'team.manage'), false);
  assert.equal(canRolePerform('seller', 'backup.manage'), false);
  assert.equal(canRolePerform('cashier', 'cash.manage'), true);
  assert.equal(canRolePerform('cashier', 'orders.payment.write'), true);
  assert.equal(canRolePerform('cashier', 'pos.sell'), true);
  assert.equal(canRolePerform('cashier', 'orders.cancel'), false);
  assert.equal(canRolePerform('accountant', 'reports.view'), true);
  assert.equal(canRolePerform('accountant', 'audit.read'), true);
  assert.equal(canRolePerform('accountant', 'cash.manage'), false);
  assert.equal(canRolePerform('courier', 'product.stock.write'), false);
});

test('admin permission matrix covers roles, tabs and critical actions automatically', () => {
  const matrix = buildAdminPermissionMatrix();

  assert.deepEqual(matrix.map((row) => row.role), [...adminRoles]);

  for (const row of matrix) {
    const allowedPermissions = row.permissions
      .filter((permission) => permission.allowed)
      .map((permission) => permission.permission);
    const allowedTabs = row.tabs
      .filter((tab) => tab.allowed)
      .map((tab) => tab.tab);
    const allowedFields = row.fields
      .filter((field) => field.allowed)
      .map((field) => field.field);

    assert.deepEqual(allowedPermissions, expectedPermissionsByRole[row.role]);
    assert.deepEqual(allowedTabs, expectedTabsByRole[row.role]);
    assert.deepEqual(allowedFields, expectedFieldsByRole[row.role]);
  }

  assert.equal(canRolePerform('owner', 'team.manage'), true);
  assert.equal(canRolePerform('seller', 'team.manage'), false);
  assert.equal(canRolePerform('cashier', 'orders.payment.write'), true);
  assert.equal(canRolePerform('courier', 'orders.payment.write'), false);
  assert.equal(canRolePerform('accountant', 'product.export'), true);
  assert.equal(canRolePerform('accountant', 'product.price.write'), false);
});

test('field permissions protect margin, cash and audit details separately from screens', () => {
  assert.deepEqual(getRoleFieldPermissions('owner'), [...adminFieldPermissions]);
  assert.equal(canRoleAccessField('owner', 'product.margin'), true);
  assert.equal(canRoleAccessField('seller', 'product.price'), true);
  assert.equal(canRoleAccessField('seller', 'product.cost'), false);
  assert.equal(canRoleAccessField('seller', 'cash.expected_total'), false);
  assert.equal(canRoleAccessField('cashier', 'cash.counted_total'), true);
  assert.equal(canRoleAccessField('cashier', 'cash.expected_total'), false);
  assert.equal(canRoleAccessField('accountant', 'audit.metadata'), true);
  assert.equal(canRoleAccessField('accountant', 'order.payment'), false);
  assert.equal(canRoleAccessField('courier', 'order.payment'), false);
});

test('admin permission overrides grant and deny individual user actions', () => {
  const overrides = [
    {
      allowed: true,
      permission: 'reports.view' as const,
      reason: 'Contabilidad temporal',
      userEmail: 'seller@appmayda.test',
    },
    {
      allowed: false,
      permission: 'cash.manage' as const,
      reason: 'Caja bloqueada por auditoria',
      userEmail: 'owner@appmayda.test',
    },
  ];

  assert.equal(
    canAdminPerformWithOverrides({
      overrides,
      permission: 'reports.view',
      role: 'seller',
      userEmail: 'seller@appmayda.test',
    }),
    true,
  );
  assert.equal(
    canAdminAccessTabWithOverrides({
      overrides,
      role: 'seller',
      tab: 'reports',
      userEmail: 'seller@appmayda.test',
    }),
    true,
  );
  assert.equal(
    canAdminPerformWithOverrides({
      overrides,
      permission: 'cash.manage',
      role: 'owner',
      userEmail: 'owner@appmayda.test',
    }),
    false,
  );
  assert.equal(
    canAdminAccessTabWithOverrides({
      overrides,
      role: 'owner',
      tab: 'finance',
      userEmail: 'owner@appmayda.test',
    }),
    true,
  );
});

test('admin field permission overrides can grant or deny sensitive fields per user', () => {
  const overrides = [
    {
      allowed: true,
      field: 'product.cost' as const,
      reason: 'Compra temporal',
      userEmail: 'seller@appmayda.test',
    },
    {
      allowed: false,
      field: 'cash.difference' as const,
      reason: 'Auditoria externa',
      userEmail: 'owner@appmayda.test',
    },
  ];

  assert.equal(
    canAdminAccessFieldWithOverrides({
      field: 'product.cost',
      overrides,
      role: 'seller',
      userEmail: 'seller@appmayda.test',
    }),
    true,
  );
  assert.equal(
    canAdminAccessFieldWithOverrides({
      field: 'cash.difference',
      overrides,
      role: 'owner',
      userEmail: 'owner@appmayda.test',
    }),
    false,
  );
});
