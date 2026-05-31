import assert from 'node:assert/strict';
import test from 'node:test';

import type { AdminOrder, AuditEvent, CashClosure, OrderClaim, StockMovement } from '../packages/shared/src/admin';
import { applyReturnRefundWorkflowAction } from '../packages/shared/src/utils/orderClaims';
import { buildPaymentReconciliationReport } from '../packages/shared/src/utils/paymentReconciliation';
import { buildReturnsRefundsReport } from '../packages/shared/src/utils/returnsRefunds';

const order: AdminOrder = {
  createdAt: '2026-05-27T10:00:00.000Z',
  customerAddress: 'Av. Lima',
  customerName: 'Cliente pago',
  customerPhone: '900111111',
  deliveryMethod: 'delivery',
  id: 'MYD-RETURN-1',
  items: [{ price: 40, productId: 'prd-agua', productName: 'Agua', quantity: 1 }],
  paymentMethod: 'Yape',
  paymentStatus: 'review_required',
  status: 'delivered',
  total: 40,
};

const replacementOrder: AdminOrder = {
  ...order,
  customerName: 'Cliente cambio',
  customerPhone: '900222222',
  id: 'MYD-RETURN-2',
  paymentMethod: 'Efectivo',
  paymentStatus: 'pending',
  status: 'ready',
};

const claims: OrderClaim[] = [
  {
    createdAt: '2026-05-27T11:00:00.000Z',
    customerName: order.customerName,
    customerPhone: order.customerPhone,
    id: 'claim-refund',
    impact: { cash: 'payment_reconciliation', customer: 'customer_follow_up', stock: 'none', summary: 'Pago observado' },
    orderId: order.id,
    reason: 'payment_issue',
    status: 'open',
    total: order.total,
    updatedAt: '2026-05-27T11:00:00.000Z',
  },
  {
    compensation: { amount: 8, note: 'Cambio aprobado', type: 'replacement' },
    createdAt: '2026-05-27T12:00:00.000Z',
    customerName: replacementOrder.customerName,
    customerPhone: replacementOrder.customerPhone,
    id: 'claim-replace',
    impact: { cash: 'cash_review', customer: 'customer_follow_up', stock: 'stock_review', summary: 'Producto incorrecto' },
    orderId: replacementOrder.id,
    photoUri: 'file://evidence.jpg',
    reason: 'wrong_product',
    status: 'in_review',
    total: replacementOrder.total,
    updatedAt: '2026-05-27T12:00:00.000Z',
  },
];

const cashClosures: CashClosure[] = [
  {
    businessDate: '2026-05-27',
    closedAt: '2026-05-27T23:00:00.000Z',
    countedTotal: 80,
    difference: 0,
    expectedTotal: 80,
    id: 'cash-returns',
    notes: '',
    payments: [],
    snapshot: {
      generatedAt: '2026-05-27T23:00:00.000Z',
      orders: [order],
      summary: {
        billableOrders: 1,
        byPayment: [],
        cancelledOrders: 0,
        paidOrders: 1,
        paidTotal: 40,
        pendingCashOrders: 0,
        pendingCashTotal: 0,
        totalOrders: 1,
        totalSales: 40,
      },
    },
  },
];

const auditEvents: AuditEvent[] = [
  {
    action: 'return_approved',
    actorEmail: 'dueno@mayda.local',
    createdAt: '2026-05-27T13:00:00.000Z',
    detail: `approved ${claims[1].id}`,
    deviceId: 'dev-1',
    entityId: replacementOrder.id,
    entityType: 'order',
    id: 'audit-return-1',
    riskLevel: 'high',
  },
];

const stockMovements: StockMovement[] = [
  {
    createdAt: '2026-05-27T14:00:00.000Z',
    id: 'mov-return-1',
    nextStock: 9,
    previousStock: 10,
    productId: 'prd-agua',
    productName: 'Agua',
    quantity: -1,
    reason: `Cambio pedido ${replacementOrder.id}`,
    type: 'adjustment',
  },
];

test('returns and refunds report formalizes approval, payment, stock and audit steps', () => {
  const paymentReconciliationReport = buildPaymentReconciliationReport([order, replacementOrder], { now: new Date('2026-05-28T12:00:00.000Z') });
  const approvedReplacementClaim = applyReturnRefundWorkflowAction({
    action: 'approve',
    actorEmail: 'dueno@mayda.local',
    claim: claims[1],
    now: new Date('2026-05-27T13:00:00.000Z'),
  });
  const report = buildReturnsRefundsReport({
    auditEvents,
    cashClosures,
    claims: [claims[0], approvedReplacementClaim],
    now: new Date('2026-05-28T12:00:00.000Z'),
    orders: [order, replacementOrder],
    paymentReconciliationReport,
    stockMovements,
  });

  const refundLine = report.lines.find((line) => line.claimId === 'claim-refund');
  const replacementLine = report.lines.find((line) => line.claimId === 'claim-replace');

  assert.equal(report.summary.totalCases, 2);
  assert.equal(report.summary.approvalRequiredCount, 1);
  assert.equal(report.summary.replacementCount, 1);
  assert.equal(report.summary.refundExposure >= 40, true);
  assert.equal(refundLine?.approvalRequired, true);
  assert.equal(refundLine?.cashLinked, true);
  assert.equal(replacementLine?.approvedBy, 'dueno@mayda.local');
  assert.equal(replacementLine?.workflowStatus, 'approved');
  assert.match(replacementLine?.stockAction ?? '', /Stock ya tiene movimiento|Registrar/);
});
