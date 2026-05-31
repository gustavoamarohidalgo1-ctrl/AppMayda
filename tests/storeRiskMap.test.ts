import assert from 'node:assert/strict';
import test from 'node:test';

import type { AdminOrder, AdminTeamMember, CashClosure, Product } from '../packages/shared/src/admin';
import { createOrderClaim } from '../packages/shared/src/utils/orderClaims';
import type { OutboxEntry } from '../packages/shared/src/utils/outbox';
import { buildPaymentReconciliationReport } from '../packages/shared/src/utils/paymentReconciliation';
import type { PurchaseEntry } from '../packages/shared/src/utils/purchasePlanning';
import { buildStoreRiskMapReport } from '../packages/shared/src/utils/storeRiskMap';

const now = new Date('2026-05-28T16:00:00.000Z');

const order: AdminOrder = {
  createdAt: '2026-05-28T10:00:00.000Z',
  customerAddress: 'Av. Lima',
  customerName: 'Cliente Riesgo',
  customerPhone: '987654321',
  deliveryMethod: 'delivery',
  id: 'MYD-RISK-1',
  items: [{ price: 20, productId: 'prd-risk', productName: 'Producto Riesgo', quantity: 1 }],
  paymentMethod: 'Yape',
  paymentStatus: 'pending',
  paymentTiming: 'now',
  status: 'confirmed',
  storeId: 'main',
  total: 20,
};

const product: Product = {
  active: true,
  categoryId: 'cat',
  cost: 10,
  description: 'Producto en riesgo',
  id: 'prd-risk',
  imageUrl: 'https://example.com/risk.jpg',
  minStock: 5,
  name: 'Producto Riesgo',
  price: 20,
  stock: 0,
  storeId: 'main',
  unit: 'und',
};

const cashClosure: CashClosure = {
  businessDate: '2026-05-28',
  closedAt: now.toISOString(),
  countedTotal: 40,
  difference: -30,
  expectedTotal: 70,
  id: 'cash-risk',
  notes: '',
  payments: [{ countedTotal: 40, difference: -30, expectedTotal: 70, method: 'Yape' }],
  storeId: 'main',
};

const purchase: PurchaseEntry = {
  clientActionId: 'purchase-risk-action',
  createdAt: '2026-05-27T08:00:00.000Z',
  id: 'purchase-risk',
  productId: product.id,
  productName: product.name,
  quantity: 10,
  status: 'pending',
  storeId: 'main',
  supplierInvoiceStatus: 'observed',
  supplierName: 'Proveedor Riesgo',
  unitCost: 12,
};

const outboxEntry: OutboxEntry = {
  actionType: 'admin_product_patch',
  attemptCount: 1,
  createdAt: now.toISOString(),
  entityId: product.id,
  id: 'outbox-risk',
  lastError: 'conflict',
  nextAttemptAt: now.toISOString(),
  payload: { productId: product.id, storeId: 'main' },
  priority: 'high',
  status: 'conflict',
  updatedAt: now.toISOString(),
};

const teamMembers: AdminTeamMember[] = [
  { createdAt: now.toISOString(), email: 'ventas@mayda.local', role: 'seller', storeId: 'main' },
];

test('store risk map scores branches across stock cash orders payments suppliers sync and permissions', () => {
  const claim = createOrderClaim({
    input: { id: 'claim-risk', orderId: order.id, reason: 'payment_issue' },
    now,
    order,
  });
  const report = buildStoreRiskMapReport({
    cashClosures: [cashClosure],
    claims: [claim],
    now,
    orders: [order],
    outboxEntries: [outboxEntry],
    paymentReconciliationReport: buildPaymentReconciliationReport([order], { now }),
    products: [product],
    purchases: [purchase],
    teamMembers,
  });
  const mainStore = report.stores[0];

  assert.equal(report.summary.highRiskStoreCount, 1);
  assert.equal(report.summary.topRiskStoreId, 'main');
  assert.equal(mainStore.tone, 'red');
  assert.equal(mainStore.stockRiskCount, 1);
  assert.equal(mainStore.paymentIssueCount >= 1, true);
  assert.equal(mainStore.permissionIssueCount, 2);
  assert.equal(mainStore.topRisk.length > 0, true);
});
