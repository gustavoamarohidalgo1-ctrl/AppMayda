import assert from 'node:assert/strict';
import test from 'node:test';

import {
  canRoleAccessTab,
  canRoleChangeOrderStatus,
  canRoleManageOrderDetails,
  canRolePerform,
  getDefaultTabForRole,
} from '../packages/shared/src/utils/adminPermissions';

test('admin roles only access their operational tabs', () => {
  assert.equal(canRoleAccessTab('owner', 'team'), true);
  assert.equal(canRoleAccessTab('owner', 'backup'), true);
  assert.equal(canRoleAccessTab('seller', 'products'), true);
  assert.equal(canRoleAccessTab('seller', 'purchases'), true);
  assert.equal(canRoleAccessTab('seller', 'reports'), false);
  assert.equal(canRoleAccessTab('seller', 'backup'), false);
  assert.equal(canRoleAccessTab('cashier', 'orders'), true);
  assert.equal(canRoleAccessTab('cashier', 'products'), true);
  assert.equal(canRoleAccessTab('cashier', 'reports'), false);
  assert.equal(canRoleAccessTab('courier', 'orders'), true);
  assert.equal(canRoleAccessTab('courier', 'products'), false);
  assert.equal(canRoleAccessTab('courier', 'purchases'), false);
  assert.equal(canRoleAccessTab('accountant', 'reports'), true);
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
  assert.equal(canRolePerform('cashier', 'orders.cancel'), false);
  assert.equal(canRolePerform('accountant', 'reports.view'), true);
  assert.equal(canRolePerform('accountant', 'audit.read'), true);
  assert.equal(canRolePerform('accountant', 'cash.manage'), false);
  assert.equal(canRolePerform('courier', 'product.stock.write'), false);
});
