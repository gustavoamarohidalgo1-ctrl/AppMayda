import assert from 'node:assert/strict';
import test from 'node:test';

import type { AdminOrder } from '../packages/shared/src/services/adminOrderService';
import type { CashClosure } from '../packages/shared/src/services/cashCloseService';
import type { Product } from '../packages/shared/src/types/shop';
import { buildOperationsCommandCenter } from '../packages/shared/src/utils/operationsCommandCenter';
import { buildPaymentReconciliationReport } from '../packages/shared/src/utils/paymentReconciliation';
import type { OutboxEntry } from '../packages/shared/src/utils/outbox';

const order: AdminOrder = {
  createdAt: '2026-05-27T10:00:00.000Z',
  customerAddress: 'Av. Lima',
  customerName: 'Cliente',
  customerPhone: '987654321',
  deliveryMethod: 'delivery',
  id: 'MYD-OPS-1',
  items: [{ price: 20, productId: 'prd-1', productName: 'Arroz', quantity: 1 }],
  paymentMethod: 'Yape',
  paymentStatus: 'review_required',
  status: 'pending',
  storeId: 'main',
  total: 20,
};

const cashClosurePreview: CashClosure = {
  businessDate: '2026-05-27',
  closedAt: '2026-05-27T23:00:00.000Z',
  closedBy: 'owner@appmayda.test',
  countedTotal: 90,
  difference: -10,
  expectedTotal: 100,
  id: 'cash-1',
  notes: '',
  payments: [],
  storeId: 'main',
};

test('operations command center consolidates urgent real-time signals by store', () => {
  const criticalProduct: Product = {
    active: true,
    categoryId: 'abarrotes',
    cost: 8,
    description: 'Arroz',
    id: 'prd-1',
    imageUrl: 'https://example.com/arroz.jpg',
    minStock: 5,
    name: 'Arroz',
    price: 10,
    stock: 1,
    storeId: 'main',
    unit: 'bolsa',
  };
  const outboxEntry: OutboxEntry<{ storeId: string }> = {
    actionType: 'admin_order_status_change',
    attemptCount: 1,
    createdAt: '2026-05-27T10:05:00.000Z',
    entityId: order.id,
    id: 'outbox-1',
    nextAttemptAt: '2026-05-27T10:06:00.000Z',
    payload: { storeId: 'main' },
    priority: 'high',
    status: 'failed',
    updatedAt: '2026-05-27T10:05:00.000Z',
  };
  const center = buildOperationsCommandCenter({
    activeCourierCount: 1,
    cashClosurePreview,
    criticalStockProducts: [criticalProduct],
    delayedOrders: [order],
    now: new Date('2026-05-27T12:00:00.000Z'),
    orders: [order],
    outboxEntries: [outboxEntry],
    paymentReconciliationReport: buildPaymentReconciliationReport([order], {
      now: new Date('2026-05-27T12:00:00.000Z'),
    }),
  });

  assert.equal(center.overallTone, 'red');
  assert.equal(center.summary.delayedOrderCount, 1);
  assert.equal(center.summary.syncIssueCount, 1);
  assert.equal(center.storeAlerts[0]?.storeId, 'main');
  assert.equal(center.signals.some((signal) => signal.kind === 'active_couriers'), true);
});
