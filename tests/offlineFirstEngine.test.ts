import assert from 'node:assert/strict';
import test from 'node:test';

import type { AdminOrder } from '../packages/shared/src/services/adminOrderService';
import { buildOfflineFirstReport } from '../packages/shared/src/utils/offlineFirstEngine';
import type { OutboxEntry } from '../packages/shared/src/utils/outbox';
import type { SyncEvent } from '../packages/shared/src/utils/syncCenter';

const offlineOrder: AdminOrder = {
  createdAt: '2026-05-27T10:00:00.000Z',
  customerAddress: 'Av. Lima',
  customerName: 'Cliente offline',
  customerPhone: '987654321',
  deliveryMethod: 'delivery',
  id: 'MYD-OFF-1',
  items: [{ price: 20, productId: 'prd-1', productName: 'Arroz', quantity: 1 }],
  paymentMethod: 'Yape',
  paymentStatus: 'pending',
  status: 'pending',
  storeId: 'main',
  syncStatus: 'local',
  total: 20,
};

const createOutboxEntry = (
  id: string,
  actionType: OutboxEntry['actionType'],
  status: OutboxEntry['status'],
  extra: Partial<OutboxEntry> = {},
): OutboxEntry => ({
  actionType,
  attemptCount: 1,
  createdAt: '2026-05-27T10:01:00.000Z',
  entityId: id,
  id,
  nextAttemptAt: '2026-05-27T10:02:00.000Z',
  payload: {},
  priority: 'high',
  status,
  updatedAt: '2026-05-27T10:01:00.000Z',
  ...extra,
});

test('offline-first report surfaces local orders, proofs, conflicts and retry plan', () => {
  const syncEvents: SyncEvent[] = [
    {
      createdAt: '2026-05-27T10:03:00.000Z',
      detail: 'timeout',
      domain: 'customer-orders',
      id: 'sync-1',
      level: 'error',
      message: 'Network timeout',
    },
  ];
  const report = buildOfflineFirstReport({
    now: new Date('2026-05-27T10:05:00.000Z'),
    orders: [offlineOrder],
    outboxEntries: [
      createOutboxEntry('proof-1', 'customer_payment_proof_upload', 'queued'),
      createOutboxEntry('stock-1', 'admin_stock_adjustment', 'conflict', {
        conflictReason: 'product_changed_since_loaded',
      }),
      createOutboxEntry('order-1', 'customer_order_create', 'failed', {
        lastError: 'failed to fetch',
      }),
    ],
    syncEvents,
  });

  assert.equal(report.healthTone, 'red');
  assert.equal(report.summary.localOrderCount, 1);
  assert.equal(report.summary.localPaymentProofCount, 1);
  assert.equal(report.summary.inventoryConflictCount, 1);
  assert.equal(report.summary.readyForRetryCount, 2);
  assert.equal(report.conflicts[0]?.suggestedResolution, 'manual_review');
  assert.equal(report.recentErrors[0]?.message, 'Network timeout');
});
