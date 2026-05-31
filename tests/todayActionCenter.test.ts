import assert from 'node:assert/strict';
import test from 'node:test';

import type { AdminOrder, CustomerLoyaltyActionReport, InventoryBatchExpiryReport, Product, SmartPurchasePlan } from '../packages/shared/src/admin';
import { buildPaymentReconciliationReport } from '../packages/shared/src/utils/paymentReconciliation';
import { buildTodayActionCenterReport } from '../packages/shared/src/utils/todayActionCenter';

const now = new Date('2026-05-28T12:00:00.000Z');

const product: Product = {
  active: true,
  categoryId: 'bebidas',
  cost: 4,
  description: 'Agua',
  id: 'prd-agua',
  imageUrl: 'https://example.com/agua.jpg',
  minStock: 5,
  name: 'Agua',
  price: 10,
  stock: 1,
  unit: 'botella',
};

const delayedOrder: AdminOrder = {
  createdAt: '2026-05-28T08:30:00.000Z',
  customerAddress: 'Av. Lima',
  customerName: 'Maria',
  customerPhone: '987654321',
  deliveryMethod: 'delivery',
  id: 'MYD-HOY-1',
  items: [{ price: 10, productId: product.id, productName: product.name, quantity: 2 }],
  paymentMethod: 'Yape',
  paymentStatus: 'pending',
  paymentTiming: 'now',
  status: 'pending',
  total: 20,
};

const inventoryBatchExpiryReport: InventoryBatchExpiryReport = {
  batches: [
    {
      batchCode: 'F001-100',
      cashTied: 24,
      daysToExpire: -1,
      expirationDate: '2026-05-27',
      fefoPriority: 1,
      id: 'batch-expired',
      productId: product.id,
      productName: product.name,
      receivedAt: '2026-05-20T09:00:00.000Z',
      receivedQuantity: 6,
      recommendation: 'Bloquear venta y registrar merma.',
      remainingQuantity: 6,
      risk: 'red',
      status: 'blocked',
      supplierName: 'Proveedor Norte',
      unitCost: 4,
    },
  ],
  generatedAt: now.toISOString(),
  summary: {
    batchCount: 1,
    cashAtRisk: 24,
    expiredBlockedCount: 1,
    expiringSoonCount: 0,
    fefoSellFirstCount: 0,
    supplierCount: 1,
  },
};

const smartPurchasePlan: SmartPurchasePlan = {
  lines: [
    {
      availableAfterPending: 1,
      costDelta: 0,
      costTrend: 'flat',
      currentStock: 1,
      lastUnitCost: 4,
      marginRate: 0.6,
      marginRisk: false,
      minStock: 5,
      pendingPurchaseQuantity: 0,
      previousUnitCost: 4,
      priorityScore: 180,
      productId: product.id,
      productName: product.name,
      projectedWeeklyDemand: 12,
      recentSoldQuantity: 20,
      recommendedSupplier: 'Proveedor Norte',
      storeId: 'main',
      suggestedQuantity: 9,
    },
  ],
  summary: {
    criticalCount: 1,
    marginAlertCount: 0,
    pendingPurchaseTotal: 0,
    projectedWeeklyDemand: 12,
    suggestionCount: 1,
  },
};

const customerLoyaltyActionReport: CustomerLoyaltyActionReport = {
  actions: [
    {
      actionType: 'recovery',
      couponCode: 'VOLVER10',
      detail: 'Sin compra hace 30 dias',
      name: 'Ana',
      phone: '999888777',
      priority: 100,
      segment: 'inactivo',
      suggestedProducts: [product.name],
      title: 'Recuperar cliente',
    },
  ],
  segments: [],
  summary: {
    birthdayActions: 0,
    couponActions: 1,
    highValueAtRisk: 0,
    reorderActions: 0,
    totalActions: 1,
  },
};

test('today action center prioritizes admin work across orders payments batches stock purchases and customers', () => {
  const paymentReconciliationReport = buildPaymentReconciliationReport([delayedOrder], { now });
  const report = buildTodayActionCenterReport({
    customerLoyaltyActionReport,
    delayedOrders: [delayedOrder],
    inventoryBatchExpiryReport,
    lowStockProducts: [product],
    now,
    orders: [delayedOrder],
    paymentReconciliationReport,
    smartPurchasePlan,
    stockRiskProducts: [product],
  });
  const domains = new Set(report.actions.map((action) => action.domain));

  assert.equal(report.summary.actionCount, report.actions.length);
  assert.equal(report.summary.criticalCount >= 3, true);
  assert.equal(report.summary.estimatedCashImpact > 0, true);
  assert.equal(domains.has('orders'), true);
  assert.equal(domains.has('payments'), true);
  assert.equal(domains.has('expiry'), true);
  assert.equal(domains.has('stock'), true);
  assert.equal(domains.has('purchases'), true);
  assert.equal(domains.has('customers'), true);
  assert.equal(report.actions[0]?.priority, 'critical');
  assert.equal(report.actions.find((action) => action.domain === 'expiry')?.actionLabel, 'Bloquear venta');
});
