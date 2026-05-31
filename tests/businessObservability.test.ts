import assert from 'node:assert/strict';
import test from 'node:test';

import type { AdminOrder, CashClosure, Product, ReportSnapshot } from '../packages/shared/src/admin';
import { buildBusinessObservabilityPanel } from '../packages/shared/src/utils/businessObservability';

const now = new Date('2026-05-30T12:00:00.000Z');

const delayedOrder: AdminOrder = {
  courierEmail: undefined,
  createdAt: '2026-05-30T10:50:00.000Z',
  customerAddress: 'Av. Lima',
  customerName: 'Cliente demora',
  customerPhone: '999888777',
  deliveryMethod: 'delivery',
  id: 'MYD-OBS-1',
  items: [],
  paymentMethod: 'Yape',
  paymentProofSubmittedAt: '2026-05-30T10:55:00.000Z',
  paymentStatus: 'pending',
  status: 'confirmed',
  storeId: 'sur',
  total: 40,
};

const product: Product = {
  active: true,
  categoryId: 'abarrotes',
  description: 'Arroz',
  id: 'prd-arroz',
  imageUrl: '',
  minStock: 5,
  name: 'Arroz',
  price: 10,
  stock: 0,
  storeId: 'sur',
  unit: 'bolsa',
  updatedAt: '2026-05-30T11:00:00.000Z',
};

const closure: CashClosure = {
  businessDate: '2026-05-30',
  closedAt: '2026-05-30T11:30:00.000Z',
  countedTotal: 90,
  difference: -10,
  expectedTotal: 100,
  id: 'cash-sur-2026-05-30',
  notes: '',
  payments: [],
  storeId: 'sur',
};

const staleSnapshot: ReportSnapshot = {
  generatedAt: '2026-05-29T08:00:00.000Z',
  id: 'snapshot-sur-daily-2026-05-29',
  metrics: {
    averageTicket: 0,
    cashDifference: 0,
    claimCount: 0,
    grossMargin: 0,
    lowStockCount: 0,
    orderCount: 0,
    purchaseTotal: 0,
    salesTotal: 0,
    stockValue: 0,
    supplierCount: 0,
  },
  period: 'daily',
  periodEnd: '2026-05-29',
  periodStart: '2026-05-29',
  sourceCounts: {
    cashClosures: 0,
    claims: 0,
    orders: 0,
    products: 0,
    purchases: 0,
  },
  storeId: 'sur',
};

test('business observability surfaces operational risks before they become losses', () => {
  const panel = buildBusinessObservabilityPanel({
    cashClosures: [closure],
    now,
    orders: [delayedOrder],
    products: [product],
    snapshots: [staleSnapshot],
    storeId: 'sur',
  });

  assert.equal(panel.summary.delayedOrderCount, 1);
  assert.equal(panel.summary.stuckPaymentCount, 1);
  assert.equal(panel.summary.criticalStockCount, 1);
  assert.equal(panel.summary.cashDifferenceCount, 1);
  assert.equal(panel.summary.unassignedOrderCount, 1);
  assert.equal(panel.summary.snapshotStaleCount, 1);
  assert.equal(panel.signals[0]?.severity, 'critical');
});
