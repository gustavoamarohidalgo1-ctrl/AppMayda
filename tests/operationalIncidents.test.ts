import assert from 'node:assert/strict';
import test from 'node:test';

import type { AdminOrder } from '../packages/shared/src/services/adminOrderService';
import type { CashClosure } from '../packages/shared/src/services/cashCloseService';
import type { Product } from '../packages/shared/src/types/shop';
import type { AppErrorEvent } from '../packages/shared/src/utils/errorMonitoring';
import type { OutboxEntry } from '../packages/shared/src/utils/outbox';
import { buildOperationalIncidentCenter } from '../packages/shared/src/utils/operationalIncidents';
import { buildPaymentReconciliationReport } from '../packages/shared/src/utils/paymentReconciliation';

const baseOrder: AdminOrder = {
  createdAt: '2026-05-22T08:00:00.000Z',
  customerAddress: 'Av. Principal',
  customerName: 'Cliente',
  customerPhone: '987654321',
  deliveryMethod: 'delivery',
  id: 'MYD-BASE',
  items: [{ price: 120, productId: 'prd-1', productName: 'Arroz', quantity: 1 }],
  paymentMethod: 'Yape',
  paymentStatus: 'pending',
  paymentTiming: 'now',
  status: 'pending',
  total: 120,
};

const cashClosurePreview: CashClosure = {
  businessDate: '2026-05-22',
  closedAt: '2026-05-22T22:00:00.000Z',
  countedTotal: 70,
  difference: -30,
  expectedTotal: 100,
  id: 'cash-2026-05-22',
  notes: '',
  payments: [],
};

const criticalProduct: Product = {
  active: true,
  categoryId: 'cat-1',
  description: 'Bolsa familiar',
  id: 'prd-1',
  imageUrl: 'https://example.com/arroz.jpg',
  name: 'Arroz',
  price: 120,
  stock: 1,
  unit: 'saco',
};

const failedOutboxEntry: OutboxEntry = {
  actionType: 'admin_stock_adjustment',
  attemptCount: 2,
  createdAt: '2026-05-22T08:00:00.000Z',
  entityId: 'prd-1',
  id: 'outbox-1',
  lastError: 'conflict',
  nextAttemptAt: '2026-05-22T08:15:00.000Z',
  payload: { stock: 1 },
  priority: 'high',
  status: 'conflict',
  updatedAt: '2026-05-22T08:10:00.000Z',
};

const fatalError: AppErrorEvent = {
  action: 'save_order',
  appSurface: 'admin',
  appVersion: '1.0.0',
  createdAt: '2026-05-22T09:30:00.000Z',
  id: 'err-1',
  message: 'No se pudo guardar',
  screen: 'orders',
  severity: 'fatal',
};

test('operational incident center consolidates all actionable admin problems', () => {
  const paymentOrders: AdminOrder[] = [
    {
      ...baseOrder,
      id: 'MYD-1',
      paymentOperationNumber: 'OP-100',
      paymentProofImageUrl: 'payment-proofs/proof-a.jpg',
      paymentProofSubmittedAt: '2026-05-22T08:05:00.000Z',
    },
    {
      ...baseOrder,
      id: 'MYD-2',
      paymentOperationNumber: 'OP-100',
      paymentProofImageUrl: 'payment-proofs/proof-a.jpg?token=short',
      paymentProofSubmittedAt: '2026-05-22T08:06:00.000Z',
    },
  ];
  const report = buildPaymentReconciliationReport(paymentOrders, {
    now: new Date('2026-05-22T10:30:00.000Z'),
  });
  const delayedOrder: AdminOrder = {
    ...baseOrder,
    createdAt: '2026-05-22T07:00:00.000Z',
    id: 'MYD-DELAYED',
  };
  const center = buildOperationalIncidentCenter({
    appErrorEvents: [fatalError],
    cashClosurePreview,
    criticalStockProducts: [criticalProduct],
    delayedOrders: [delayedOrder],
    now: new Date('2026-05-22T10:30:00.000Z'),
    outboxEntries: [failedOutboxEntry],
    paymentReconciliationReport: report,
  });

  assert.equal(center.openCount, 6);
  assert.equal(center.highCount, 5);
  assert.equal(center.totalCount, 11);
  assert.deepEqual(
    new Set(center.incidents.map((incident) => incident.kind)),
    new Set(['app_error', 'cash_difference', 'delayed_order', 'outbox', 'payment_review', 'stock_critical']),
  );
  assert.equal(center.incidents[0].severity, 'high');
});
