import assert from 'node:assert/strict';
import test from 'node:test';

import type { AdminOrder, AuditEvent, CashClosure, PurchaseEntry, StockMovement } from '../packages/shared/src/admin';
import type { OutboxEntry } from '../packages/shared/src/utils/outbox';
import { buildActionComplianceReport } from '../packages/shared/src/utils/actionCompliance';

const cancelledOrder: AdminOrder = {
  createdAt: '2026-05-28T10:00:00.000Z',
  customerAddress: 'Av. Lima',
  customerName: 'Cliente cancelado',
  customerPhone: '900111111',
  deliveryMethod: 'delivery',
  id: 'MYD-COMP-1',
  items: [{ price: 120, productId: 'prd-agua', productName: 'Agua', quantity: 3 }],
  paymentMethod: 'Yape',
  paymentStatus: 'verified',
  status: 'cancelled',
  subtotal: 360,
  total: 360,
};

const auditEvents: AuditEvent[] = [
  {
    action: 'admin_payment_status_change',
    actorEmail: 'caja@mayda.local',
    createdAt: '2026-05-28T11:00:00.000Z',
    detail: 'Cambio de pago con motivo: comprobante validado por caja.',
    deviceId: 'dev-1',
    entityId: 'MYD-COMP-1',
    entityType: 'order',
    id: 'audit-payment-1',
    metadata: { storeId: 'main' },
    riskLevel: 'normal',
  },
];

const cashClosures: CashClosure[] = [
  {
    businessDate: '2026-05-28',
    closedAt: '2026-05-28T23:00:00.000Z',
    countedTotal: 80,
    difference: -40,
    expectedTotal: 120,
    id: 'cash-2026-05-28',
    notes: '',
    payments: [],
  },
];

const stockMovements: StockMovement[] = [
  {
    createdAt: '2026-05-28T12:00:00.000Z',
    id: 'mov-compliance-1',
    nextStock: 50,
    previousStock: 10,
    productId: 'prd-agua',
    productName: 'Agua',
    quantity: 40,
    reason: 'Conteo fisico con diferencia',
    type: 'adjustment',
  },
];

const purchases: PurchaseEntry[] = [
  {
    clientActionId: 'purchase-action',
    createdAt: '2026-05-28T09:00:00.000Z',
    id: 'purchase-expensive',
    previousUnitCost: 10,
    productId: 'prd-agua',
    productName: 'Agua',
    quantity: 10,
    status: 'received',
    supplierName: 'Proveedor caro',
    unitCost: 16,
  },
];

const outboxEntries: OutboxEntry[] = [
  {
    actionType: 'admin_stock_adjustment',
    attemptCount: 1,
    createdAt: '2026-05-28T12:01:00.000Z',
    entityId: 'prd-agua',
    id: 'outbox-stock',
    nextAttemptAt: '2026-05-28T12:10:00.000Z',
    payload: {},
    priority: 'high',
    status: 'queued',
    updatedAt: '2026-05-28T12:01:00.000Z',
  },
];

test('action compliance report checks role, store, approval, reason, limits and RPC state', () => {
  const report = buildActionComplianceReport({
    auditEvents,
    cashClosures,
    currentRole: 'seller',
    currentStoreId: 'main',
    now: new Date('2026-05-28T12:00:00.000Z'),
    orders: [cancelledOrder],
    outboxEntries,
    purchases,
    stockMovements,
  });

  const stockLine = report.lines.find((line) => line.action === 'stock_adjustment');
  const cashLine = report.lines.find((line) => line.action === 'cash_close');
  const paymentLine = report.lines.find((line) => line.action === 'payment_status');

  assert.equal(report.summary.totalActions, 7);
  assert.equal(report.summary.localExecutionCount, 1);
  assert.equal(report.summary.roleViolationCount >= 1, true);
  assert.equal(report.summary.missingApprovalCount >= 1, true);
  assert.equal(report.summary.blockedCount >= 1, true);
  assert.equal(stockLine?.executedLocal, true);
  assert.equal(stockLine?.rpcCompliant, false);
  assert.equal(stockLine?.limitRespected, false);
  assert.equal(cashLine?.roleCompliant, false);
  assert.equal(paymentLine?.auditGenerated, true);
  assert.equal(paymentLine?.reasonWritten, true);
});
