import assert from 'node:assert/strict';
import test from 'node:test';

import type {
  AdminOrder,
  AuditEvent,
  CampaignAttributionReport,
  PaymentReconciliationReport,
  Product,
} from '../packages/shared/src/admin';
import { buildChannelCostCenterReport } from '../packages/shared/src/utils/channelCostCenter';
import { buildCustomerCrmInsights } from '../packages/shared/src/utils/customerCrm';
import { createOrderClaim } from '../packages/shared/src/utils/orderClaims';

const products: Product[] = [
  {
    active: true,
    categoryId: 'bebidas',
    cost: 4,
    description: 'Agua',
    id: 'prd-agua',
    imageUrl: 'https://example.com/agua.jpg',
    name: 'Agua',
    price: 10,
    stock: 20,
    unit: 'botella',
  },
  {
    active: true,
    categoryId: 'snacks',
    cost: 7,
    description: 'Snack',
    id: 'prd-snack',
    imageUrl: 'https://example.com/snack.jpg',
    name: 'Snack',
    price: 12,
    stock: 12,
    unit: 'paquete',
  },
];

const orders: AdminOrder[] = [
  {
    createdAt: '2026-05-26T10:00:00.000Z',
    customerAddress: 'Av. Lima',
    customerName: 'Maria',
    customerPhone: '900111222',
    deliveryFee: 5,
    deliveryMethod: 'delivery',
    discount: 5,
    id: 'MYD-CHANNEL-1',
    items: [{ price: 10, productId: 'prd-agua', productName: 'Agua', quantity: 4 }],
    paymentMethod: 'Yape',
    paymentStatus: 'verified',
    status: 'delivered',
    subtotal: 40,
    total: 35,
  },
  {
    createdAt: '2026-05-27T10:00:00.000Z',
    customerAddress: 'Av. Lima',
    customerName: 'Maria',
    customerPhone: '900111222',
    deliveryFee: 5,
    deliveryMethod: 'delivery',
    id: 'MYD-CHANNEL-2',
    items: [{ price: 10, productId: 'prd-agua', productName: 'Agua', quantity: 2 }],
    paymentMethod: 'Yape',
    paymentStatus: 'verified',
    status: 'delivered',
    subtotal: 20,
    total: 20,
  },
  {
    createdAt: '2026-05-28T10:00:00.000Z',
    customerAddress: 'Recojo',
    customerName: 'Luis',
    customerPhone: '999888777',
    deliveryMethod: 'pickup',
    id: 'MYD-CHANNEL-3',
    items: [{ price: 12, productId: 'prd-snack', productName: 'Snack', quantity: 1 }],
    paymentMethod: 'Plin',
    paymentStatus: 'review_required',
    status: 'confirmed',
    total: 12,
  },
];

const auditEvents: AuditEvent[] = [
  {
    action: 'customer_whatsapp_opened',
    actorEmail: 'owner@appmayda.test',
    createdAt: '2026-05-26T09:00:00.000Z',
    detail: 'WhatsApp recompra',
    deviceId: 'dev',
    entityId: '900111222',
    entityType: 'report',
    id: 'audit-channel-1',
    riskLevel: 'normal',
  },
];

const paymentReconciliationReport: PaymentReconciliationReport = {
  dailySummaries: [],
  duplicateOperationCount: 0,
  duplicateProofCount: 0,
  issueCount: 1,
  issues: [
    {
      detail: 'Pago pendiente.',
      id: 'issue-channel',
      method: 'Plin',
      orderId: 'MYD-CHANNEL-3',
      recommendedStatus: 'review_required',
      relatedOrderIds: ['MYD-CHANNEL-3'],
      severity: 'medium',
      title: 'Pago pendiente de conciliar',
      type: 'pending_submitted_payment',
    },
  ],
  issuesByOrderId: {},
  needsReviewCount: 1,
  pendingDigitalAmount: 12,
  reviewedAmount: 55,
};

const campaignAttributionReport: CampaignAttributionReport = {
  generatedAt: '2026-05-28T12:00:00.000Z',
  lines: [],
  summary: {
    attributedRevenue: 35,
    claimCount: 0,
    messageCount: 1,
    orderCount: 1,
    pauseCount: 0,
    repurchaseCount: 1,
    scaleCount: 1,
    topCampaignLabel: 'Cupon MAYDA5',
    watchCount: 0,
  },
};

test('channel cost center compares WhatsApp delivery campaigns and customer recurrence', () => {
  const customerInsights = buildCustomerCrmInsights({
    now: new Date('2026-05-28T12:00:00.000Z'),
    orders,
    profiles: {},
  });
  const claim = createOrderClaim({
    input: { id: 'claim-channel', orderId: 'MYD-CHANNEL-3', reason: 'payment_issue' },
    now: new Date('2026-05-28T12:00:00.000Z'),
    order: orders[2],
  });
  const report = buildChannelCostCenterReport({
    auditEvents,
    campaignAttributionReport,
    claims: [claim],
    customerInsights,
    now: new Date('2026-05-28T12:00:00.000Z'),
    orders,
    paymentReconciliationReport,
    products,
  });
  const delivery = report.lines.find((line) => line.channel === 'delivery');
  const whatsapp = report.lines.find((line) => line.channel === 'whatsapp');
  const recurrent = report.lines.find((line) => line.channel === 'recurrent_customer');

  assert.equal(report.summary.channelCount, 7);
  assert.equal(report.summary.campaignRevenue, 35);
  assert.equal(report.summary.whatsappMessageCount, 1);
  assert.equal((delivery?.deliveryCost ?? 0) > 0, true);
  assert.equal(whatsapp?.orderCount, 2);
  assert.equal(recurrent?.repurchaseCount, 1);
  assert.equal(report.lines.some((line) => line.paymentIssueCost > 0), true);
});
