import assert from 'node:assert/strict';
import test from 'node:test';

import type { AdminOrder, AdminTeamMember, CashClosure, Product } from '../packages/shared/src/admin';
import { createOrderClaim } from '../packages/shared/src/utils/orderClaims';
import type { OutboxEntry } from '../packages/shared/src/utils/outbox';
import { buildOperationalTasksReport } from '../packages/shared/src/utils/operationalTasks';
import { buildPaymentReconciliationReport } from '../packages/shared/src/utils/paymentReconciliation';
import { buildSupplier360Report } from '../packages/shared/src/utils/supplier360';
import type { PurchaseEntry } from '../packages/shared/src/utils/purchasePlanning';

const now = new Date('2026-05-28T16:00:00.000Z');

const order: AdminOrder = {
  createdAt: '2026-05-28T11:30:00.000Z',
  customerAddress: 'Av. Lima',
  customerName: 'Cliente Mayda',
  customerPhone: '987654321',
  deliveryMethod: 'delivery',
  id: 'MYD-TASK-1',
  items: [{ price: 12, productId: 'prd-1', productName: 'Producto', quantity: 2 }],
  paymentMethod: 'Yape',
  paymentStatus: 'pending',
  paymentTiming: 'now',
  status: 'confirmed',
  total: 24,
};

const product: Product = {
  active: true,
  categoryId: 'cat',
  cost: 7,
  description: 'Producto critico',
  id: 'prd-1',
  imageUrl: 'https://example.com/product.jpg',
  minStock: 3,
  name: 'Producto',
  price: 12,
  stock: 0,
  unit: 'und',
};

const cashClosurePreview: CashClosure = {
  businessDate: '2026-05-28',
  closedAt: now.toISOString(),
  countedTotal: 80,
  difference: -25,
  expectedTotal: 105,
  id: 'cash-preview',
  notes: '',
  payments: [{ countedTotal: 80, difference: -25, expectedTotal: 105, method: 'Yape' }],
};

const teamMembers: AdminTeamMember[] = [
  { createdAt: now.toISOString(), email: 'ventas@mayda.local', role: 'seller', storeId: 'main' },
  { createdAt: now.toISOString(), email: 'caja@mayda.local', role: 'cashier', storeId: 'main' },
  { createdAt: now.toISOString(), email: 'contabilidad@mayda.local', role: 'accountant', storeId: 'main' },
  { createdAt: now.toISOString(), email: 'dueno@mayda.local', role: 'owner', storeId: 'main' },
];

const purchase: PurchaseEntry = {
  clientActionId: 'client-purchase-1',
  createdAt: '2026-05-27T10:00:00.000Z',
  expectedAt: '2026-05-27T12:00:00.000Z',
  id: 'purchase-1',
  paidAmount: 0,
  productId: product.id,
  productName: product.name,
  quantity: 10,
  receivedAt: '2026-05-28T15:00:00.000Z',
  status: 'received',
  supplierInvoiceAmount: 140,
  supplierName: 'Proveedor Riesgo',
  unitCost: 12,
};

const outboxEntry: OutboxEntry = {
  actionType: 'admin_order_status_change',
  attemptCount: 2,
  createdAt: now.toISOString(),
  entityId: order.id,
  id: 'outbox-1',
  lastError: 'conflict',
  nextAttemptAt: now.toISOString(),
  payload: { orderId: order.id },
  priority: 'high',
  status: 'conflict',
  updatedAt: now.toISOString(),
};

test('operational tasks turn alerts into assigned work with evidence and close steps', () => {
  const claim = createOrderClaim({
    input: { id: 'claim-1', orderId: order.id, reason: 'missing_item' },
    now,
    order,
  });
  const report = buildOperationalTasksReport({
    cashClosurePreview,
    claims: [claim],
    now,
    orders: [order],
    outboxEntries: [outboxEntry],
    paymentReconciliationReport: buildPaymentReconciliationReport([order], { now }),
    products: [product],
    supplier360Report: buildSupplier360Report([purchase]),
    teamMembers,
  });

  assert.equal(report.summary.criticalCount >= 3, true);
  assert.equal(report.summary.assignedCount, report.summary.taskCount);
  assert.equal(report.tasks.some((task) => task.domain === 'stock' && task.assignedTo === 'ventas@mayda.local'), true);
  assert.equal(report.tasks.some((task) => task.domain === 'cash' && task.closeChecklist.length > 0), true);
  assert.equal(report.tasks.every((task) => task.evidence.length > 0), true);
  assert.equal(report.responsibleSummary.length >= 3, true);
});
