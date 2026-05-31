import assert from 'node:assert/strict';
import test from 'node:test';

import type {
  AdminOrder,
  AdminOrderPaymentHistoryEvent,
  CashClosure,
  PaymentReconciliationReport,
  PurchaseEntry,
  ReturnsRefundsReport,
  StockMovement,
} from '../packages/shared/src/admin';
import { buildOperationalEventLedgerReport } from '../packages/shared/src/utils/operationalEventLedger';
import { createOrderClaim } from '../packages/shared/src/utils/orderClaims';

const order: AdminOrder = {
  createdAt: '2026-05-28T10:00:00.000Z',
  customerAddress: 'Av. Lima',
  customerName: 'Maria',
  customerPhone: '900111222',
  deliveryMethod: 'delivery',
  id: 'MYD-LEDGER-1',
  items: [{ price: 10, productId: 'prd-agua', productName: 'Agua', quantity: 2 }],
  paymentMethod: 'Yape',
  paymentProofSubmittedAt: '2026-05-28T10:03:00.000Z',
  paymentStatus: 'verified',
  status: 'confirmed',
  total: 20,
};

const paymentHistory: AdminOrderPaymentHistoryEvent[] = [
  {
    actorEmail: 'cashier@appmayda.test',
    changedAt: '2026-05-28T10:05:00.000Z',
    id: 'pay-hist-1',
    nextPaymentStatus: 'verified',
    orderId: order.id,
    previousPaymentStatus: 'pending',
    source: 'rpc',
  },
];

const stockMovement: StockMovement = {
  createdAt: '2026-05-28T10:08:00.000Z',
  id: `mov-sale-${order.id}`,
  nextStock: 8,
  previousStock: 10,
  productId: 'prd-agua',
  productName: 'Agua',
  quantity: -2,
  reason: `Venta ${order.id}`,
  type: 'sale',
};

const purchase: PurchaseEntry = {
  clientActionId: 'purchase-ledger',
  createdAt: '2026-05-28T09:00:00.000Z',
  id: 'purchase-ledger',
  productId: 'prd-agua',
  productName: 'Agua',
  quantity: 10,
  receivedAt: '2026-05-28T09:30:00.000Z',
  status: 'received',
  supplierName: 'Proveedor Norte',
  unitCost: 4,
};

const cashClosure: CashClosure = {
  businessDate: '2026-05-28',
  closedAt: '2026-05-28T23:00:00.000Z',
  countedTotal: 18,
  difference: -2,
  expectedTotal: 20,
  id: 'cash-ledger',
  notes: '',
  payments: [],
};

const claim = createOrderClaim({
  input: { id: 'claim-ledger', orderId: order.id, reason: 'payment_issue', status: 'resolved' },
  now: new Date('2026-05-28T12:00:00.000Z'),
  order,
});

const returnsRefundsReport: ReturnsRefundsReport = {
  generatedAt: '2026-05-28T12:30:00.000Z',
  lines: [
    {
      approvalRequired: false,
      approvedBy: 'owner@appmayda.test',
      auditCount: 1,
      cashLinked: true,
      claimId: claim.id,
      customerName: order.customerName,
      customerPhone: order.customerPhone,
      evidenceStatus: 'complete',
      nextAction: 'Auditar resultado.',
      orderId: order.id,
      paymentAction: 'Reembolso listo.',
      paymentProofStatus: 'present',
      reason: 'payment_issue',
      reasonLabel: 'Pago',
      refundAmount: 8,
      resolutionType: 'refund',
      risk: 'low',
      status: 'resolved',
      statusLabel: 'Resuelto',
      stockAction: 'Sin accion.',
    },
  ],
  summary: {
    approvalRequiredCount: 0,
    cashLinkedCount: 1,
    couponCount: 0,
    missingEvidenceCount: 0,
    openCount: 0,
    refundExposure: 8,
    refundReviewCount: 1,
    replacementCount: 0,
    stockActionCount: 0,
    totalCases: 1,
  },
};

const paymentReconciliationReport: PaymentReconciliationReport = {
  dailySummaries: [],
  duplicateOperationCount: 0,
  duplicateProofCount: 0,
  issueCount: 0,
  issues: [],
  issuesByOrderId: {},
  needsReviewCount: 0,
  pendingDigitalAmount: 0,
  reviewedAmount: 20,
};

test('operational event ledger versions ordered events and flags inconsistencies', () => {
  const report = buildOperationalEventLedgerReport({
    cashClosures: [cashClosure],
    claims: [claim],
    now: new Date('2026-05-29T08:00:00.000Z'),
    orderPaymentHistory: paymentHistory,
    orders: [order],
    paymentReconciliationReport,
    purchases: [purchase],
    returnsRefundsReport,
    stockMovements: [stockMovement],
  });

  assert.equal(report.summary.orderCreatedCount, 1);
  assert.equal(report.summary.paymentValidatedCount, 1);
  assert.equal(report.summary.stockDeductedCount, 1);
  assert.equal(report.summary.purchaseReceivedCount, 1);
  assert.equal(report.summary.claimOpenedCount, 1);
  assert.equal(report.summary.refundApprovedCount, 1);
  assert.equal(report.summary.cashClosedCount, 1);
  assert.equal(report.events.every((event, index) => event.version === index + 1), true);
  assert.deepEqual(
    report.events.map((event) => event.kind).includes('order_created'),
    true,
  );
  assert.equal(report.inconsistencies.some((issue) => issue.detail.includes('diferencia sin motivo')), true);
});
