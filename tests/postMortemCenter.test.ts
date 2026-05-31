import assert from 'node:assert/strict';
import test from 'node:test';

import type { AdminOrder, AdminTeamMember, AppErrorEvent, CashClosure, OrderClaim, Product } from '../packages/shared/src/admin';
import type { OutboxEntry } from '../packages/shared/src/utils/outbox';
import { buildOperationalAnomalyReport } from '../packages/shared/src/utils/operationalAnomaly';
import { buildPaymentReconciliationReport } from '../packages/shared/src/utils/paymentReconciliation';
import { buildPostMortemReport } from '../packages/shared/src/utils/postMortemCenter';

const order: AdminOrder = {
  createdAt: '2026-05-28T10:00:00.000Z',
  customerAddress: 'Av. Lima',
  customerName: 'Cliente postmortem',
  customerPhone: '900111111',
  deliveryMethod: 'delivery',
  id: 'MYD-PM-1',
  items: [{ price: 150, productId: 'prd-agua', productName: 'Agua', quantity: 1 }],
  paymentMethod: 'Yape',
  paymentStatus: 'pending',
  status: 'delivered',
  total: 150,
};

const claim: OrderClaim = {
  compensation: { amount: 25, type: 'refund_review' },
  createdAt: '2026-05-28T11:00:00.000Z',
  customerName: order.customerName,
  customerPhone: order.customerPhone,
  id: 'claim-pm-1',
  impact: { cash: 'cash_review', customer: 'customer_follow_up', stock: 'stock_review', summary: 'Pedido caro con error de entrega.' },
  orderId: order.id,
  reason: 'wrong_product',
  status: 'open',
  total: order.total,
  updatedAt: '2026-05-28T11:00:00.000Z',
};

const product: Product = {
  active: true,
  categoryId: 'bebidas',
  cost: 5,
  description: 'Agua',
  id: 'prd-agua',
  imageUrl: 'https://example.com/agua.jpg',
  minStock: 5,
  name: 'Agua',
  price: 10,
  stock: 0,
  unit: 'botella',
};

const cashClosure: CashClosure = {
  businessDate: '2026-05-28',
  closedAt: '2026-05-28T23:00:00.000Z',
  countedTotal: 20,
  difference: -80,
  differenceReason: '',
  expectedTotal: 100,
  id: 'cash-pm',
  notes: '',
  payments: [],
};

const appError: AppErrorEvent = {
  action: 'admin_crash',
  appSurface: 'admin',
  appVersion: '1.0.0',
  createdAt: '2026-05-28T12:00:00.000Z',
  id: 'err-pm-1',
  message: 'Pantalla de pedidos fallo',
  screen: 'Orders',
  severity: 'fatal',
  stack: 'Error stack',
};

const outboxEntry: OutboxEntry = {
  actionType: 'admin_order_status_change',
  attemptCount: 3,
  conflictReason: 'remote order changed',
  createdAt: '2026-05-28T12:10:00.000Z',
  entityId: order.id,
  id: 'outbox-pm-1',
  nextAttemptAt: '2026-05-28T12:30:00.000Z',
  payload: {},
  priority: 'high',
  status: 'conflict',
  updatedAt: '2026-05-28T12:20:00.000Z',
};

const teamMembers: AdminTeamMember[] = [
  { createdAt: '2026-05-01T00:00:00.000Z', email: 'dueno@mayda.local', role: 'owner' },
  { createdAt: '2026-05-01T00:00:00.000Z', email: 'caja@mayda.local', role: 'cashier' },
];

test('post mortem report opens cases for crashes, claims, stockouts, cash, sync and payments', () => {
  const paymentReconciliationReport = buildPaymentReconciliationReport([order], { now: new Date('2026-05-28T13:00:00.000Z') });
  const operationalAnomalyReport = buildOperationalAnomalyReport({
    cashClosures: [cashClosure],
    claims: [claim],
    now: new Date('2026-05-28T13:00:00.000Z'),
    orders: [order],
    paymentReconciliationReport,
  });
  const report = buildPostMortemReport({
    appErrorEvents: [appError],
    cashClosures: [cashClosure],
    claims: [claim],
    now: new Date('2026-05-28T13:00:00.000Z'),
    operationalAnomalyReport,
    orders: [order],
    outboxEntries: [outboxEntry],
    paymentReconciliationReport,
    products: [product],
    teamMembers,
  });

  assert.equal(report.summary.totalCases >= 5, true);
  assert.equal(report.summary.criticalCount >= 2, true);
  assert.equal(report.summary.openCount >= 1, true);
  assert.ok(report.cases.some((caseLine) => caseLine.trigger === 'app_error'));
  assert.ok(report.cases.some((caseLine) => caseLine.trigger === 'claim_cost'));
  assert.ok(report.cases.some((caseLine) => caseLine.trigger === 'stockout'));
  assert.ok(report.cases.some((caseLine) => caseLine.trigger === 'sync_failure'));
  assert.ok(report.cases.every((caseLine) => caseLine.preventiveAction.length > 0 && caseLine.followUpAt));
});
