import assert from 'node:assert/strict';
import test from 'node:test';

import type { AdminOrder, AdminOrderPaymentHistoryEvent } from '../packages/shared/src/services/adminOrderService';
import { reconcileDigitalPaymentLedger } from '../packages/shared/src/utils/digitalPaymentLedger';
import { filterByStore, normalizeStoreId } from '../packages/shared/src/utils/multiStore';

const baseOrder: AdminOrder = {
  createdAt: '2026-05-22T08:00:00.000Z',
  customerAddress: 'Av. Principal',
  customerName: 'Cliente',
  customerPhone: '987654321',
  deliveryMethod: 'delivery',
  id: 'MYD-BASE',
  items: [{ price: 50, productId: 'prd-1', productName: 'Arroz', quantity: 1 }],
  paymentMethod: 'Yape',
  paymentStatus: 'pending',
  paymentTiming: 'now',
  status: 'pending',
  storeId: 'main',
  total: 50,
};

test('multi-store helpers normalize legacy rows to the main store', () => {
  assert.equal(normalizeStoreId(' Tienda Norte '), 'tienda-norte');
  assert.equal(normalizeStoreId(''), 'main');
  assert.deepEqual(
    filterByStore([
      { id: 'a', storeId: 'main' },
      { id: 'b', storeId: 'sur' },
      { id: 'c' },
    ], 'main').map((item) => item.id),
    ['a', 'c'],
  );
});

test('digital payment ledger reconciles duplicates, refunds and amount variance per store', () => {
  const orders: AdminOrder[] = [
    {
      ...baseOrder,
      id: 'MYD-1',
      paymentOperationNumber: 'OP-777',
      paymentProofImageUrl: 'payment-proofs/main/proof-a.jpg',
      paymentStatus: 'verified',
      total: 50,
    },
    {
      ...baseOrder,
      id: 'MYD-2',
      paymentOperationNumber: 'OP-777',
      paymentProofImageUrl: 'payment-proofs/main/proof-b.jpg',
      paymentStatus: 'verified',
      total: 30,
    },
    {
      ...baseOrder,
      id: 'MYD-3',
      paymentOperationNumber: 'OP-777',
      paymentProofImageUrl: 'payment-proofs/sur/proof-a.jpg',
      paymentStatus: 'verified',
      storeId: 'sur',
      total: 70,
    },
    {
      ...baseOrder,
      id: 'MYD-4',
      paymentMethod: 'Plin',
      paymentOperationNumber: 'PL-200',
      paymentProofImageUrl: 'payment-proofs/sur/proof-refund.jpg',
      paymentStatus: 'refunded',
      storeId: 'sur',
      total: 20,
    },
    {
      ...baseOrder,
      id: 'MYD-5',
      paymentOperationNumber: undefined,
      paymentProofImageUrl: undefined,
      storeId: 'sur',
      total: 15,
    },
  ];
  const history: AdminOrderPaymentHistoryEvent[] = [
    {
      actorEmail: 'caja@mayda.local',
      changedAt: '2026-05-22T09:00:00.000Z',
      id: 'payment-history-1',
      nextPaymentStatus: 'verified',
      orderId: 'MYD-3',
      previousPaymentStatus: 'pending',
      source: 'admin_payment_review',
    },
  ];
  const report = reconcileDigitalPaymentLedger(orders, {
    history,
    receivedAmountsByOrderId: {
      'MYD-3': 68,
    },
  });
  const mainSummary = report.dailySummaries.find((summary) => summary.storeId === 'main');
  const southSummary = report.dailySummaries.find((summary) => summary.storeId === 'sur');

  assert.equal(report.summary.duplicateCount, 2);
  assert.ok(report.entriesByOrderId['MYD-1'].issues.some((issue) => issue.type === 'duplicate_operation_number'));
  assert.ok(!report.entriesByOrderId['MYD-3'].issues.some((issue) => issue.type === 'duplicate_operation_number'));
  assert.ok(report.entriesByOrderId['MYD-3'].issues.some((issue) => issue.type === 'amount_variance'));
  assert.equal(report.entriesByOrderId['MYD-3'].reviewedBy, 'caja@mayda.local');
  assert.ok(report.entriesByOrderId['MYD-5'].issues.some((issue) => issue.type === 'missing_payment_evidence'));
  assert.equal(mainSummary?.methods.Yape.approved, 2);
  assert.equal(southSummary?.methods.Plin.refunded, 1);
  assert.equal(southSummary?.variance, 2);
});
