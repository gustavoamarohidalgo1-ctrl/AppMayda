import assert from 'node:assert/strict';
import test from 'node:test';

import type { AdminOrder } from '../packages/shared/src/services/adminOrderService';
import type { AdminTeamMember } from '../packages/shared/src/services/adminTeamService';
import type { CashClosure } from '../packages/shared/src/services/cashCloseService';
import type { Product } from '../packages/shared/src/types/shop';
import {
  buildStoreSelectorOptions,
  buildMultiStoreOperationsReport,
  buildStoreTransferSuggestions,
  canAdminAccessStore,
  createStoreTransferStockMovements,
} from '../packages/shared/src/utils/multiStoreOperations';

const riceMain: Product = {
  active: true,
  categoryId: 'abarrotes',
  description: 'Arroz familiar',
  id: 'rice-main',
  imageUrl: '',
  minStock: 5,
  name: 'Arroz',
  price: 10,
  soldCount: 20,
  stock: 20,
  storeId: 'main',
  unit: 'bolsa',
};

const riceSouth: Product = {
  ...riceMain,
  id: 'rice-sur',
  stock: 1,
  storeId: 'sur',
};

const order: AdminOrder = {
  createdAt: '2026-05-27T10:00:00.000Z',
  customerAddress: 'Av. Lima',
  customerName: 'Cliente',
  customerPhone: '999888777',
  deliveryMethod: 'delivery',
  id: 'MYD-STORE-1',
  items: [{ price: 10, productId: riceSouth.id, productName: riceSouth.name, quantity: 1 }],
  paymentMethod: 'Yape',
  paymentStatus: 'verified',
  status: 'confirmed',
  storeId: 'sur',
  total: 10,
};

test('multi-store operations suggests transfers and summarizes store scope', () => {
  const teamMembers: AdminTeamMember[] = [
    { createdAt: '2026-05-27T09:00:00.000Z', email: 'owner@mayda.test', role: 'owner', storeId: 'main' },
    { createdAt: '2026-05-27T09:00:00.000Z', email: 'caja@mayda.test', role: 'cashier', storeId: 'sur' },
  ];
  const cashClosures: CashClosure[] = [
    {
      businessDate: '2026-05-27',
      closedAt: '2026-05-27T23:00:00.000Z',
      countedTotal: 95,
      difference: -5,
      expectedTotal: 100,
      id: 'cash-sur',
      notes: '',
      payments: [{ countedTotal: 95, difference: -5, expectedTotal: 100, method: 'Yape' }],
      storeId: 'sur',
    },
  ];
  const report = buildMultiStoreOperationsReport({
    cashClosures,
    orders: [order],
    products: [riceMain, riceSouth],
    teamMembers,
  });
  const suggestion = report.transferSuggestions[0];

  assert.equal(report.summary.storeCount, 2);
  assert.equal(report.summary.stockAtRiskCount, 1);
  assert.equal(report.summary.transferSuggestionCount, 1);
  assert.equal(report.summary.cashDifference, -5);
  assert.equal(report.stores.find((store) => store.storeId === 'sur')?.permissionSummary.includes('caja'), true);
  assert.equal(suggestion.fromStoreId, 'main');
  assert.equal(suggestion.toStoreId, 'sur');
  assert.equal(suggestion.quantity, 4);
});

test('store transfer suggestions create auditable stock movements', () => {
  const [suggestion] = buildStoreTransferSuggestions([riceMain, riceSouth]);
  const movements = createStoreTransferStockMovements(suggestion, {
    createdAt: '2026-05-27T12:00:00.000Z',
  });

  assert.equal(movements.length, 2);
  assert.equal(movements[0].type, 'adjustment');
  assert.equal(movements[0].quantity, -4);
  assert.equal(movements[1].type, 'entry');
  assert.equal(movements[1].quantity, 4);
});

test('store selector respects role and explicit store scopes', () => {
  const scopes = [
    {
      canRead: true,
      canWrite: false,
      role: 'seller' as const,
      storeId: 'sur',
      userEmail: 'seller@mayda.test',
    },
  ];
  const stores = [
    { id: 'main', name: 'Principal', status: 'active' as const },
    { id: 'sur', name: 'Sur', status: 'active' as const },
  ];
  const sellerOptions = buildStoreSelectorOptions({
    activeStoreId: 'sur',
    role: 'seller',
    scopes,
    stores,
    userEmail: 'seller@mayda.test',
  });
  const ownerOptions = buildStoreSelectorOptions({
    role: 'owner',
    stores,
    userEmail: 'owner@mayda.test',
  });

  assert.equal(canAdminAccessStore({ role: 'seller', scopes, storeId: 'sur', userEmail: 'seller@mayda.test' }), true);
  assert.equal(canAdminAccessStore({ role: 'seller', scopes, storeId: 'sur', userEmail: 'seller@mayda.test', write: true }), false);
  assert.deepEqual(sellerOptions.map((option) => option.id), ['sur']);
  assert.deepEqual(ownerOptions.map((option) => option.id).sort(), ['main', 'sur']);
});
