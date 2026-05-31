import assert from 'node:assert/strict';
import test from 'node:test';

import type { AdminOrder, AuditEvent, CashClosure, OrderClaim, PurchaseEntry, StockMovement } from '../packages/shared/src/admin';
import { buildPaymentReconciliationReport } from '../packages/shared/src/utils/paymentReconciliation';
import { buildOperationalAnomalyReport } from '../packages/shared/src/utils/operationalAnomaly';

const createOrder = (id: string, phone: string, overrides: Partial<AdminOrder> = {}): AdminOrder => ({
  createdAt: '2026-05-27T10:00:00.000Z',
  customerAddress: 'Av. Lima',
  customerName: `Cliente ${phone}`,
  customerPhone: phone,
  deliveryMethod: 'delivery',
  discount: 0,
  id,
  items: [{ price: 20, productId: 'prd-agua', productName: 'Agua', quantity: 1 }],
  paymentMethod: 'Yape',
  paymentOperationNumber: 'OP-123',
  paymentProofImageUrl: 'proofs/dup.jpg',
  paymentStatus: 'verified',
  status: 'delivered',
  subtotal: 20,
  total: 20,
  ...overrides,
});

const orders: AdminOrder[] = [
  createOrder('MYD-ANOM-1', '900111111', { discount: 35, subtotal: 100, total: 65 }),
  createOrder('MYD-ANOM-2', '900222222', { paymentOperationNumber: 'OP-123', paymentProofImageUrl: 'proofs/dup.jpg' }),
  createOrder('MYD-ANOM-3', '900333333', { status: 'cancelled' }),
  createOrder('MYD-ANOM-4', '900333333', { status: 'cancelled' }),
];

const stockMovements: StockMovement[] = [
  { createdAt: '2026-05-27T09:00:00.000Z', id: 'mov-1', nextStock: 8, previousStock: 12, productId: 'prd-agua', productName: 'Agua', quantity: -4, reason: 'Ajuste conteo fisico', type: 'adjustment' },
  { createdAt: '2026-05-27T10:00:00.000Z', id: 'mov-2', nextStock: 13, previousStock: 8, productId: 'prd-agua', productName: 'Agua', quantity: 5, reason: 'Ajuste conteo fisico', type: 'adjustment' },
  { createdAt: '2026-05-27T11:00:00.000Z', id: 'mov-3', nextStock: 10, previousStock: 13, productId: 'prd-agua', productName: 'Agua', quantity: -3, reason: 'Ajuste diferencia', type: 'adjustment' },
];

const cashClosures: CashClosure[] = [
  {
    businessDate: '2026-05-27',
    closedAt: '2026-05-27T23:00:00.000Z',
    countedTotal: 70,
    difference: -30,
    expectedTotal: 100,
    id: 'cash-2026-05-27',
    notes: '',
    payments: [],
  },
];

const claims: OrderClaim[] = [
  {
    createdAt: '2026-05-27T12:00:00.000Z',
    customerName: 'Cliente repetido',
    customerPhone: '900444444',
    id: 'claim-1',
    impact: { cash: 'cash_review', customer: 'customer_follow_up', stock: 'stock_review', summary: 'Revisar' },
    orderId: 'MYD-ANOM-1',
    reason: 'missing_item',
    status: 'open',
    total: 65,
    updatedAt: '2026-05-27T12:00:00.000Z',
  },
  {
    createdAt: '2026-05-28T12:00:00.000Z',
    customerName: 'Cliente repetido',
    customerPhone: '900444444',
    id: 'claim-2',
    impact: { cash: 'cash_review', customer: 'customer_follow_up', stock: 'stock_review', summary: 'Revisar' },
    orderId: 'MYD-ANOM-2',
    reason: 'wrong_product',
    status: 'open',
    total: 20,
    updatedAt: '2026-05-28T12:00:00.000Z',
  },
];

const auditEvents: AuditEvent[] = [
  {
    action: 'admin_user_role_changed',
    actorEmail: 'dueno@mayda.local',
    createdAt: '2026-05-28T08:00:00.000Z',
    detail: 'Cambio de rol a owner',
    deviceId: 'dev-1',
    entityId: 'ventas@mayda.local',
    entityType: 'admin_user',
    id: 'audit-role-1',
    riskLevel: 'high',
  },
];

const purchases: PurchaseEntry[] = [
  {
    clientActionId: 'action-1',
    createdAt: '2026-05-27T08:00:00.000Z',
    id: 'purchase-1',
    previousUnitCost: 5,
    productId: 'prd-agua',
    productName: 'Agua',
    quantity: 10,
    status: 'received',
    supplierInvoiceAmount: 90,
    supplierName: 'Proveedor caro',
    unitCost: 7,
  },
];

test('operational anomaly engine scores fraud and unusual operation patterns', () => {
  const paymentReconciliationReport = buildPaymentReconciliationReport(orders, { now: new Date('2026-05-28T12:00:00.000Z') });
  const report = buildOperationalAnomalyReport({
    auditEvents,
    cashClosures,
    claims,
    now: new Date('2026-05-28T12:00:00.000Z'),
    orders,
    paymentReconciliationReport,
    purchases,
    stockMovements,
  });

  assert.equal(report.summary.riskScore > 0, true);
  assert.equal(report.summary.stockAnomalyCount, 1);
  assert.equal(report.summary.paymentAnomalyCount >= 1, true);
  assert.equal(report.summary.cashAnomalyCount, 1);
  assert.equal(report.summary.supplierAnomalyCount, 1);
  assert.ok(report.lines.some((line) => line.kind === 'duplicate_payment_proof'));
  assert.ok(report.lines.some((line) => line.kind === 'supplier_overprice'));
  assert.ok(report.lines.every((line) => line.recommendation.length > 0));
});
