import assert from 'node:assert/strict';
import test from 'node:test';

import {
  buildExecutiveDashboardSummaryFromSnapshots,
  buildReportSnapshotHistory,
  createReportSnapshot,
} from '../packages/shared/src/utils/reportSnapshots';
import type { AdminOrder } from '../packages/shared/src/services/adminOrderService';
import type { CashClosure } from '../packages/shared/src/services/cashCloseService';
import type { Product } from '../packages/shared/src/types/shop';
import type { OrderClaim } from '../packages/shared/src/utils/orderClaims';
import type { PurchaseEntry } from '../packages/shared/src/utils/purchasePlanning';

const product = (id: string): Product => ({
  active: true,
  categoryId: 'groceries',
  cost: 6,
  description: 'Producto',
  id,
  imageUrl: 'https://example.test/product.jpg',
  minStock: 5,
  name: 'Arroz extra',
  price: 10,
  stock: 4,
  storeId: 'main',
  unit: 'unidad',
});

const order: AdminOrder = {
  createdAt: '2026-05-29T10:00:00.000Z',
  customerAddress: 'Mostrador',
  customerName: 'Cliente',
  customerPhone: '999999999',
  deliveryMethod: 'pickup',
  id: 'MYD-1',
  items: [{ price: 10, productId: 'p1', productName: 'Arroz extra', quantity: 2 }],
  paymentMethod: 'Efectivo',
  paymentStatus: 'verified',
  status: 'delivered',
  storeId: 'main',
  total: 20,
};

const purchase: PurchaseEntry = {
  clientActionId: 'purchase-1',
  createdAt: '2026-05-29T08:00:00.000Z',
  id: 'purchase-1',
  productId: 'p1',
  productName: 'Arroz extra',
  quantity: 5,
  receivedAt: '2026-05-29T09:00:00.000Z',
  status: 'received',
  storeId: 'main',
  supplierName: 'Proveedor',
  unitCost: 6,
};

const closure: CashClosure = {
  businessDate: '2026-05-29',
  closedAt: '2026-05-29T21:00:00.000Z',
  countedTotal: 21,
  difference: 1,
  expectedTotal: 20,
  id: 'cash-main-2026-05-29',
  notes: '',
  payments: [],
  storeId: 'main',
};

const claim: OrderClaim = {
  createdAt: '2026-05-29T12:00:00.000Z',
  customerName: 'Cliente',
  customerPhone: '999999999',
  id: 'claim-1',
  impact: {
    cash: 'cash_review',
    customer: 'customer_follow_up',
    stock: 'stock_review',
    summary: 'Revisar devolucion',
  },
  orderId: 'MYD-1',
  reason: 'wrong_product',
  status: 'open',
  total: 5,
  updatedAt: '2026-05-29T12:00:00.000Z',
};

test('report snapshot stores historical daily metrics', () => {
  const snapshot = createReportSnapshot({
    cashClosures: [closure],
    claims: [claim],
    generatedAt: '2026-05-29T16:00:00.000Z',
    orders: [order],
    products: [product('p1')],
    purchases: [purchase],
    storeId: 'main',
  });

  assert.equal(snapshot.id, 'snapshot-main-daily-2026-05-29');
  assert.equal(snapshot.metrics.salesTotal, 20);
  assert.equal(snapshot.metrics.grossMargin, 8);
  assert.equal(snapshot.metrics.lowStockCount, 1);
  assert.equal(snapshot.metrics.purchaseTotal, 30);
  assert.equal(snapshot.metrics.claimCount, 1);
  assert.equal(snapshot.metrics.cashDifference, 1);
});

test('report snapshot history computes trends from latest two cuts', () => {
  const first = createReportSnapshot({
    generatedAt: '2026-05-28T16:00:00.000Z',
    orders: [],
    products: [product('p1')],
    storeId: 'main',
  });
  const second = createReportSnapshot({
    generatedAt: '2026-05-29T16:00:00.000Z',
    orders: [order],
    products: [product('p1')],
    storeId: 'main',
  });
  const history = buildReportSnapshotHistory([first, second]);

  assert.equal(history.latest?.id, second.id);
  assert.equal(history.trend?.salesDelta, 20);
});

test('executive dashboard summary reads only snapshot history', () => {
  const previous = createReportSnapshot({
    generatedAt: '2026-05-28T16:00:00.000Z',
    orders: [],
    products: [product('p1')],
    storeId: 'main',
  });
  const latest = createReportSnapshot({
    generatedAt: '2026-05-29T16:00:00.000Z',
    orders: [order],
    products: [product('p1')],
    storeId: 'main',
  });
  const summary = buildExecutiveDashboardSummaryFromSnapshots({
    snapshots: [previous, latest],
    storeId: 'main',
  });

  assert.equal(summary.source, 'snapshot');
  assert.equal(summary.generatedAt, latest.generatedAt);
  assert.equal(summary.salesTotal, 20);
  assert.equal(summary.trend?.salesDelta, 20);
});
