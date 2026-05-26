import assert from 'node:assert/strict';
import test from 'node:test';

import type { AdminOrder } from '../packages/shared/src/services/adminOrderService';
import {
  buildPaymentReconciliationReport,
  summarizePaymentReconciliationIssues,
} from '../packages/shared/src/utils/paymentReconciliation';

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
  total: 50,
};

test('payment reconciliation flags duplicate proofs, stale digital payments and review totals', () => {
  const orders: AdminOrder[] = [
    {
      ...baseOrder,
      id: 'MYD-1',
      paymentOperationNumber: 'OP-777',
      paymentProofImageUrl: 'payment-proofs/clientes/proof-a.jpg',
      paymentProofSubmittedAt: '2026-05-22T08:05:00.000Z',
    },
    {
      ...baseOrder,
      id: 'MYD-2',
      paymentOperationNumber: 'OP-777',
      paymentProofImageUrl: 'payment-proofs/clientes/proof-a.jpg?token=short',
      paymentProofSubmittedAt: '2026-05-22T08:10:00.000Z',
    },
    {
      ...baseOrder,
      id: 'MYD-3',
      paymentMethod: 'Plin',
      paymentOperationNumber: undefined,
      paymentProofImageUrl: undefined,
    },
    {
      ...baseOrder,
      id: 'MYD-4',
      paymentMethod: 'Plin',
      paymentOperationNumber: 'PL-444',
      paymentProofImageUrl: 'payment-proofs/clientes/proof-b.jpg',
      paymentStatus: 'review_required',
      status: 'delivered',
      total: 700,
    },
  ];
  const report = buildPaymentReconciliationReport(orders, {
    highValueThreshold: 500,
    now: new Date('2026-05-22T10:30:00.000Z'),
  });

  assert.equal(report.duplicateOperationCount, 2);
  assert.equal(report.duplicateProofCount, 2);
  assert.equal(report.needsReviewCount, 1);
  assert.ok(report.issues.some((issue) => issue.type === 'missing_payment_evidence' && issue.orderId === 'MYD-3'));
  assert.ok(report.issues.some((issue) => issue.type === 'unusual_amount' && issue.orderId === 'MYD-4'));
  assert.equal(report.dailySummaries[0].methods.Yape.unconciledCount, 2);
  assert.equal(report.dailySummaries[0].methods.Plin.reviewRequired, 1);
  assert.match(summarizePaymentReconciliationIssues(report.issuesByOrderId['MYD-1']), /Operacion duplicada/);
});
