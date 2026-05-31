import assert from 'node:assert/strict';
import test from 'node:test';

import type { AdminOrder, AdminTeamMember, CashClosure } from '../packages/shared/src/admin';
import { createOrderClaim } from '../packages/shared/src/utils/orderClaims';
import type { OrderPreparationRecord } from '../packages/shared/src/utils/orderPreparationQuality';
import { buildOperationalSlaReport } from '../packages/shared/src/utils/operationalSla';
import { buildPaymentReconciliationReport } from '../packages/shared/src/utils/paymentReconciliation';
import type { PurchaseEntry } from '../packages/shared/src/utils/purchasePlanning';

const now = new Date('2026-05-28T16:00:00.000Z');

const order: AdminOrder = {
  createdAt: '2026-05-28T13:00:00.000Z',
  customerAddress: 'Av. Lima',
  customerName: 'Cliente SLA',
  customerPhone: '987654321',
  deliveryMethod: 'delivery',
  id: 'MYD-SLA-1',
  items: [{ price: 20, productId: 'prd-sla', productName: 'Producto SLA', quantity: 1 }],
  paymentMethod: 'Yape',
  paymentStatus: 'pending',
  paymentTiming: 'now',
  status: 'pending',
  total: 20,
};

const confirmedOrder: AdminOrder = {
  ...order,
  createdAt: '2026-05-28T12:00:00.000Z',
  id: 'MYD-SLA-2',
  status: 'confirmed',
};

const preparation: OrderPreparationRecord = {
  checklist: {
    paymentConfirmed: false,
    productLines: [],
    productsConfirmed: false,
    quantitiesConfirmed: false,
  },
  createdAt: '2026-05-28T12:10:00.000Z',
  id: 'prep-sla',
  orderId: confirmedOrder.id,
  preparedBy: 'ventas@mayda.local',
  updatedAt: '2026-05-28T12:20:00.000Z',
};

const purchase: PurchaseEntry = {
  clientActionId: 'purchase-sla-action',
  createdAt: '2026-05-26T10:00:00.000Z',
  expectedAt: '2026-05-27T10:00:00.000Z',
  id: 'purchase-sla',
  productId: 'prd-sla',
  productName: 'Producto SLA',
  quantity: 10,
  status: 'pending',
  supplierInvoiceStatus: 'observed',
  supplierName: 'Proveedor SLA',
  unitCost: 12,
};

const teamMembers: AdminTeamMember[] = [
  { createdAt: now.toISOString(), email: 'ventas@mayda.local', role: 'seller', storeId: 'main' },
  { createdAt: now.toISOString(), email: 'caja@mayda.local', role: 'cashier', storeId: 'main' },
  { createdAt: now.toISOString(), email: 'contabilidad@mayda.local', role: 'accountant', storeId: 'main' },
  { createdAt: now.toISOString(), email: 'reparto@mayda.local', role: 'courier', storeId: 'main' },
];

const cashClosurePreview: CashClosure = {
  businessDate: '2026-05-28',
  closedAt: now.toISOString(),
  countedTotal: 90,
  difference: -10,
  expectedTotal: 100,
  id: 'cash-sla',
  notes: '',
  payments: [{ countedTotal: 90, difference: -10, expectedTotal: 100, method: 'Yape' }],
};

test('operational SLA report tracks flow deadlines, owners and penalties', () => {
  const claim = createOrderClaim({
    input: { id: 'claim-sla', orderId: order.id, reason: 'payment_issue' },
    now: new Date('2026-05-28T06:00:00.000Z'),
    order,
  });
  const report = buildOperationalSlaReport({
    cashClosurePreview,
    claims: [claim],
    now,
    orders: [order, confirmedOrder],
    paymentReconciliationReport: buildPaymentReconciliationReport([order], { now }),
    preparations: [preparation],
    purchases: [purchase],
    teamMembers,
  });

  assert.equal(report.summary.breachedCount >= 5, true);
  assert.equal(report.summary.estimatedPenalty > 0, true);
  assert.equal(report.lines.some((line) => line.flow === 'new_order' && line.assignedTo === 'ventas@mayda.local'), true);
  assert.equal(report.lines.some((line) => line.flow === 'payment' && line.responsibleLabel === 'caja@mayda.local'), true);
  assert.equal(report.lines.some((line) => line.flow === 'purchase' && line.status === 'breached'), true);
  assert.equal(report.lines.some((line) => line.flow === 'cash_close' && line.penaltyEstimate === 10), true);
});
