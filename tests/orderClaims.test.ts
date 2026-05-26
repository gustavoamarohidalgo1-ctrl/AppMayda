import assert from 'node:assert/strict';
import test from 'node:test';

import type { AdminOrder } from '../packages/shared/src/services/adminOrderService';
import {
  buildOrderClaimSummary,
  createOrderClaim,
  groupOrderClaimsByOrderId,
  updateOrderClaimStatus,
} from '../packages/shared/src/utils/orderClaims';

const order: AdminOrder = {
  createdAt: '2026-05-22T08:00:00.000Z',
  customerAddress: 'Av. Principal',
  customerName: 'Cliente',
  customerPhone: '987654321',
  deliveryMethod: 'delivery',
  id: 'MYD-CLAIM',
  items: [{ price: 90, productId: 'prd-1', productName: 'Arroz', quantity: 1 }],
  paymentMethod: 'Yape',
  paymentStatus: 'verified',
  status: 'delivered',
  total: 90,
};

test('order claims normalize evidence, status and automatic operational impact', () => {
  const claim = createOrderClaim({
    input: {
      id: 'claim-1',
      note: '  Llego una bolsa rota  ',
      orderId: order.id,
      photoUri: ' file:///claim.jpg ',
      reason: 'damaged_product',
    },
    now: new Date('2026-05-22T12:00:00.000Z'),
    order,
  });

  assert.equal(claim.note, 'Llego una bolsa rota');
  assert.equal(claim.photoUri, 'file:///claim.jpg');
  assert.equal(claim.status, 'open');
  assert.equal(claim.impact.cash, 'cash_review');
  assert.equal(claim.impact.stock, 'stock_review');
  assert.equal(claim.impact.customer, 'customer_follow_up');
  assert.match(claim.impact.summary, /Caja/);
});

test('order claim status updates and summaries keep open, cash and stock counts', () => {
  const damagedClaim = createOrderClaim({
    input: { id: 'claim-damaged', orderId: order.id, reason: 'damaged_product' },
    now: new Date('2026-05-22T12:00:00.000Z'),
    order,
  });
  const paymentClaim = createOrderClaim({
    input: { id: 'claim-payment', orderId: order.id, reason: 'payment_issue', status: 'in_review' },
    now: new Date('2026-05-22T12:05:00.000Z'),
    order,
  });
  const resolvedClaim = updateOrderClaimStatus({
    claim: damagedClaim,
    now: new Date('2026-05-22T12:20:00.000Z'),
    status: 'resolved',
  });
  const claims = [resolvedClaim, paymentClaim];
  const summary = buildOrderClaimSummary(claims);

  assert.equal(resolvedClaim.resolvedAt, '2026-05-22T12:20:00.000Z');
  assert.equal(summary.totalCount, 2);
  assert.equal(summary.openCount, 1);
  assert.equal(summary.byStatus.resolved, 1);
  assert.equal(summary.byReason.payment_issue, 1);
  assert.equal(summary.cashImpactCount, 2);
  assert.equal(summary.stockImpactCount, 1);
  assert.equal(groupOrderClaimsByOrderId(claims)[order.id].length, 2);
});
