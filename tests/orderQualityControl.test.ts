import assert from 'node:assert/strict';
import test from 'node:test';

import type { AdminOrder, AdminOrderStatusHistoryEvent } from '../packages/shared/src/admin';
import { createOrderClaim } from '../packages/shared/src/utils/orderClaims';
import type { OrderPreparationRecord } from '../packages/shared/src/utils/orderPreparationQuality';
import { buildAdvancedOrderQualityReport } from '../packages/shared/src/utils/orderQualityControl';
import { buildPaymentReconciliationReport } from '../packages/shared/src/utils/paymentReconciliation';

const now = new Date('2026-05-28T16:00:00.000Z');

const order: AdminOrder = {
  createdAt: '2026-05-28T10:00:00.000Z',
  customerAddress: 'Av. Lima',
  customerName: 'Cliente Calidad',
  customerPhone: '987654321',
  deliveryMethod: 'delivery',
  id: 'MYD-QUALITY-1',
  items: [{ price: 18, productId: 'prd-quality', productName: 'Producto Calidad', quantity: 2 }],
  paymentMethod: 'Plin',
  paymentStatus: 'pending',
  paymentTiming: 'now',
  status: 'confirmed',
  total: 36,
};

const preparation: OrderPreparationRecord = {
  checklist: {
    missingProductsConfirmed: false,
    paymentConfirmed: false,
    productLines: [
      {
        checkedQuantity: 1,
        confirmed: false,
        expectedQuantity: 2,
        missingQuantity: 1,
        productId: 'prd-quality',
        productName: 'Producto Calidad',
        substitutedWith: 'Producto alterno',
      },
    ],
    productsConfirmed: true,
    quantitiesConfirmed: true,
    substitutionsApproved: false,
  },
  createdAt: '2026-05-28T11:00:00.000Z',
  id: 'prep-quality-1',
  orderId: order.id,
  preparedBy: 'preparador@mayda.local',
  updatedAt: '2026-05-28T11:20:00.000Z',
};

const statusHistory: AdminOrderStatusHistoryEvent[] = [
  {
    actorEmail: 'ventas@mayda.local',
    changedAt: '2026-05-28T11:30:00.000Z',
    id: 'status-1',
    nextStatus: 'confirmed',
    orderId: order.id,
    previousStatus: 'pending',
    source: 'admin',
  },
];

test('advanced order quality ranks pre dispatch, payment and post sale issues', () => {
  const claim = createOrderClaim({
    input: { id: 'claim-quality-advanced', orderId: order.id, reason: 'missing_item' },
    now,
    order,
  });
  const report = buildAdvancedOrderQualityReport({
    claims: [claim],
    now,
    orders: [order],
    paymentReconciliationReport: buildPaymentReconciliationReport([order], { now }),
    preparations: [preparation],
    statusHistory,
  });

  assert.equal(report.summary.issueCount >= 5, true);
  assert.equal(report.summary.preDispatchIssueCount >= 3, true);
  assert.equal(report.summary.paymentProofIssueCount >= 1, true);
  assert.equal(report.summary.missingProductCount, 1);
  assert.equal(report.summary.substitutionCount, 1);
  assert.equal(report.causeRanking[0].count >= 1, true);
  assert.equal(report.responsibleRanking.some((line) => line.label === 'preparador@mayda.local'), true);
});
