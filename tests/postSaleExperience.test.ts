import assert from 'node:assert/strict';
import test from 'node:test';

import type {
  AdminOrder,
  OrderPreparationRecord,
  PaymentReconciliationReport,
  ReturnsRefundsReport,
} from '../packages/shared/src/admin';
import { buildCustomerCrmInsights } from '../packages/shared/src/utils/customerCrm';
import { createOrderClaim } from '../packages/shared/src/utils/orderClaims';
import { buildPostSaleExperienceReport } from '../packages/shared/src/utils/postSaleExperience';

const firstOrder: AdminOrder = {
  createdAt: '2026-05-20T10:00:00.000Z',
  customerAddress: 'Av. Lima',
  customerName: 'Maria',
  customerPhone: '987654321',
  deliveryMethod: 'delivery',
  estimatedDeliveryAt: '2026-05-20T11:00:00.000Z',
  id: 'MYD-POSTSALE-1',
  items: [{ price: 20, productId: 'prd-a', productName: 'Producto A', quantity: 1 }],
  paymentMethod: 'Yape',
  paymentStatus: 'verified',
  status: 'delivered',
  total: 20,
};

const recoveryOrder: AdminOrder = {
  ...firstOrder,
  createdAt: '2026-05-27T10:00:00.000Z',
  estimatedDeliveryAt: '2026-05-27T11:00:00.000Z',
  id: 'MYD-POSTSALE-2',
  total: 22,
};

const delayedOrder: AdminOrder = {
  ...firstOrder,
  createdAt: '2026-05-28T08:00:00.000Z',
  customerName: 'Luis',
  customerPhone: '999888777',
  estimatedDeliveryAt: '2026-05-28T09:00:00.000Z',
  id: 'MYD-POSTSALE-3',
  paymentOperationNumber: '',
  paymentStatus: 'pending',
  status: 'confirmed',
};

const preparations: OrderPreparationRecord[] = [
  {
    checklist: {
      paymentConfirmed: true,
      productLines: [
        {
          checkedQuantity: 0,
          confirmed: false,
          expectedQuantity: 1,
          missingQuantity: 1,
          productId: 'prd-a',
          productName: 'Producto A',
          substitutedWith: 'Producto B',
        },
      ],
      productsConfirmed: false,
      quantitiesConfirmed: false,
    },
    createdAt: '2026-05-28T08:20:00.000Z',
    id: 'prep-postsale',
    orderId: 'MYD-POSTSALE-3',
    preparedBy: 'prep@appmayda.test',
    updatedAt: '2026-05-28T08:40:00.000Z',
  },
];

const paymentReconciliationReport: PaymentReconciliationReport = {
  dailySummaries: [],
  duplicateOperationCount: 0,
  duplicateProofCount: 0,
  issueCount: 1,
  issues: [
    {
      detail: 'Pago digital sin comprobante.',
      id: 'missing-proof-MYD-POSTSALE-3',
      method: 'Yape',
      orderId: 'MYD-POSTSALE-3',
      recommendedStatus: 'review_required',
      relatedOrderIds: ['MYD-POSTSALE-3'],
      severity: 'medium',
      title: 'Falta comprobante',
      type: 'missing_payment_evidence',
    },
  ],
  issuesByOrderId: {},
  needsReviewCount: 1,
  pendingDigitalAmount: 20,
  reviewedAmount: 0,
};

const returnsRefundsReport: ReturnsRefundsReport = {
  generatedAt: '2026-05-28T12:00:00.000Z',
  lines: [
    {
      approvalRequired: true,
      auditCount: 0,
      cashLinked: false,
      claimId: 'claim-postsale-risk',
      customerName: 'Luis',
      customerPhone: '999888777',
      evidenceStatus: 'missing',
      nextAction: 'Completar evidencia.',
      orderId: 'MYD-POSTSALE-3',
      paymentAction: 'Resolver comprobante.',
      paymentProofStatus: 'missing',
      reason: 'payment_issue',
      reasonLabel: 'Pago',
      refundAmount: 20,
      resolutionType: 'refund',
      risk: 'high',
      status: 'open',
      statusLabel: 'Abierto',
      stockAction: 'Sin movimiento.',
    },
  ],
  summary: {
    approvalRequiredCount: 1,
    cashLinkedCount: 0,
    couponCount: 0,
    missingEvidenceCount: 1,
    openCount: 1,
    refundExposure: 20,
    refundReviewCount: 1,
    replacementCount: 0,
    stockActionCount: 0,
    totalCases: 1,
  },
};

test('post sale experience measures claims, delays, substitutions, payment issues and recovery', () => {
  const recoveredClaim = createOrderClaim({
    input: { id: 'claim-postsale-recovered', orderId: 'MYD-POSTSALE-1', reason: 'wrong_product', status: 'resolved' },
    now: new Date('2026-05-22T10:00:00.000Z'),
    order: firstOrder,
  });
  const riskClaim = createOrderClaim({
    input: { id: 'claim-postsale-risk', orderId: 'MYD-POSTSALE-3', reason: 'payment_issue', status: 'open' },
    now: new Date('2026-05-28T09:30:00.000Z'),
    order: delayedOrder,
  });
  const orders = [firstOrder, recoveryOrder, delayedOrder];
  const customers = buildCustomerCrmInsights({
    now: new Date('2026-05-28T12:00:00.000Z'),
    orders,
    profiles: {},
  });
  const report = buildPostSaleExperienceReport({
    claims: [recoveredClaim, riskClaim],
    customerInsights: customers,
    now: new Date('2026-05-28T12:00:00.000Z'),
    orders,
    paymentReconciliationReport,
    preparations,
    returnsRefundsReport,
  });
  const recovered = report.customers.find((customer) => customer.customerPhone === '987654321');
  const atRisk = report.customers.find((customer) => customer.customerPhone === '999888777');

  assert.equal(report.summary.customerCount, 2);
  assert.equal(report.summary.claimCount, 2);
  assert.equal(report.summary.delayedOrderCount, 1);
  assert.equal(report.summary.substitutionCount, 2);
  assert.equal(report.summary.paymentIssueCount, 2);
  assert.equal(report.summary.returnRefundCount, 1);
  assert.equal(recovered?.status, 'recovered');
  assert.equal(recovered?.repurchaseAfterClaim, true);
  assert.equal(atRisk?.status, 'at_risk');
  assert.equal((atRisk?.responseHours ?? 0) > 0, true);
});
