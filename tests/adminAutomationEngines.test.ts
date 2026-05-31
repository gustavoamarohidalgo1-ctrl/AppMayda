import assert from 'node:assert/strict';
import test from 'node:test';

import type { AdminOrder } from '../packages/shared/src/services/adminOrderService';
import type { Product } from '../packages/shared/src/types/shop';
import type { CustomerProfitabilityReport } from '../packages/shared/src/utils/customerProfitability';
import type { IntelligentPurchasingReport } from '../packages/shared/src/utils/intelligentPurchasing';
import type { OperationalRuleDefinition } from '../packages/shared/src/utils/operationalRulesEngine';
import type { OrderPreparationRecord } from '../packages/shared/src/utils/orderPreparationQuality';
import {
  buildBankPaymentReconciliationReport,
} from '../packages/shared/src/utils/bankPaymentReconciliation';
import {
  buildCustomerProfitabilityControlPanel,
} from '../packages/shared/src/utils/customerProfitabilityControl';
import {
  buildPickingWorkflowReport,
} from '../packages/shared/src/utils/pickingWorkflow';
import {
  buildPurchaseRecommendationRun,
} from '../packages/shared/src/utils/purchaseRecommendationEngine';
import {
  createCatalogVersionEvent,
} from '../packages/shared/src/utils/catalogVersioning';
import {
  evaluateOperationalRules,
} from '../packages/shared/src/utils/operationalRulesEngine';

const now = new Date('2026-05-30T15:00:00.000Z');

const product: Product = {
  active: true,
  categoryId: 'granos',
  cost: 7,
  description: 'Producto base',
  id: 'prd-auto-1',
  imageUrl: 'https://example.com/a.png',
  minStock: 5,
  name: 'Avena',
  price: 10,
  stock: 2,
  storeId: 'main',
  unit: 'bolsa',
};

const order: AdminOrder = {
  createdAt: '2026-05-30T13:50:00.000Z',
  customerAddress: 'Av. Lima',
  customerName: 'Cliente Auto',
  customerPhone: '987654321',
  deliveryMethod: 'delivery',
  discount: 5,
  id: 'ORD-AUTO-1',
  items: [{ price: 10, productId: product.id, productName: product.name, quantity: 2 }],
  paymentMethod: 'Yape',
  paymentOperationNumber: 'OP-123',
  paymentProofSubmittedAt: '2026-05-30T14:00:00.000Z',
  paymentStatus: 'pending',
  paymentTiming: 'now',
  status: 'confirmed',
  subtotal: 20,
  total: 15,
};

test('operational rules trigger alerts purchases and approvals from configurable definitions', () => {
  const rules: OperationalRuleDefinition[] = [
    {
      actionType: 'create_alert',
      condition: { minutes: 30, type: 'payment_pending_minutes' },
      enabled: true,
      id: 'payment-30',
      name: 'Pago 30',
      severity: 'high',
    },
    {
      actionType: 'suggest_purchase',
      condition: { type: 'stock_below_threshold' },
      enabled: true,
      id: 'stock-min',
      name: 'Stock minimo',
      severity: 'high',
    },
    {
      actionType: 'request_approval',
      condition: { minMarginRate: 0.2, type: 'discount_margin_below' },
      enabled: true,
      id: 'margin-floor',
      name: 'Margen minimo',
      severity: 'critical',
    },
  ];
  const report = evaluateOperationalRules({
    now,
    orders: [order],
    products: [product],
    rules,
  });

  assert.equal(report.summary.eventCount, 3);
  assert.equal(report.summary.approvalRequestCount, 1);
  assert.equal(report.summary.purchaseSuggestionCount, 1);
  assert.equal(report.events[0].severity, 'critical');
});

test('catalog versioning stores changed price cost stock and visibility fields', () => {
  const event = createCatalogVersionEvent({
    actorEmail: 'dueno@mayda.local',
    beforeProduct: product,
    now,
    product: { ...product, active: false, cost: 8, price: 12, stock: 9 },
    reason: 'price_review',
  });

  assert.deepEqual(event.changedFields.sort(), ['active', 'cost', 'price', 'stock']);
  assert.equal(event.beforeData.price, 10);
  assert.equal(event.afterData.price, 12);
});

test('picking workflow separates validation picking packing ready and delivery', () => {
  const preparation: OrderPreparationRecord = {
    checklist: {
      paymentConfirmed: true,
      productLines: [{
        checkedQuantity: 2,
        confirmed: true,
        expectedQuantity: 2,
        missingQuantity: 0,
        productId: product.id,
        productName: product.name,
      }],
      productsConfirmed: true,
      quantitiesConfirmed: true,
    },
    createdAt: '2026-05-30T14:05:00.000Z',
    id: 'prep-auto',
    orderId: order.id,
    photoUri: 'file://prep.jpg',
    preparedBy: 'ventas@mayda.local',
    updatedAt: '2026-05-30T14:20:00.000Z',
  };
  const report = buildPickingWorkflowReport({
    orders: [{ ...order, paymentStatus: 'verified', status: 'ready' }],
    preparations: [preparation],
  });

  assert.equal(report.lines[0].currentStage, 'delivered');
  assert.equal(report.lines[0].readyForDispatch, true);
  assert.equal(report.lines[0].completedStages.includes('packed'), true);
});

test('bank payment reconciliation matches operation numbers and flags amount mismatch', () => {
  const report = buildBankPaymentReconciliationReport({
    orders: [order],
    transactions: [
      {
        amount: 15,
        id: 'bank-1',
        importedAt: now.toISOString(),
        method: 'Yape',
        occurredAt: now.toISOString(),
        operationNumber: 'OP-123',
      },
      {
        amount: 16,
        id: 'bank-2',
        importedAt: now.toISOString(),
        method: 'Yape',
        occurredAt: now.toISOString(),
        operationNumber: 'OP-123-2',
      },
    ],
  });

  assert.equal(report.summary.matchedCount, 1);
  assert.equal(report.summary.unmatchedCount, 1);
  assert.equal(report.matches[0].status, 'matched');
});

test('purchase recommendation run respects cash budget and blocks overflow', () => {
  const intelligentReport: IntelligentPurchasingReport = {
    generatedAt: now.toISOString(),
    lines: [
      {
        availableStock: 0,
        cashCommitment: 60,
        forecastDemand: 10,
        marginRate: 0.3,
        payableRisk: 'clear',
        preferredPaymentTiming: 'now',
        productId: 'prd-1',
        productName: 'Critico',
        reason: 'Quiebre probable.',
        recommendedQuantity: 6,
        recommendedSupplierName: 'Proveedor A',
        stockRisk: 'critical',
        supplierRisk: 'green',
        urgency: 'critical',
      },
      {
        availableStock: 1,
        cashCommitment: 80,
        forecastDemand: 8,
        marginRate: 0.3,
        payableRisk: 'clear',
        preferredPaymentTiming: 'after_receipt',
        productId: 'prd-2',
        productName: 'Planificado',
        reason: 'Cubrir forecast.',
        recommendedQuantity: 8,
        recommendedSupplierName: 'Proveedor B',
        stockRisk: 'warning',
        supplierRisk: 'green',
        urgency: 'planned',
      },
    ],
    summary: {
      cashCommitment: 140,
      criticalCount: 1,
      lineCount: 2,
      payableDebtAmount: 0,
      plannedCount: 1,
      recommendedQuantity: 14,
      supplierRiskCount: 0,
    },
  };
  const run = buildPurchaseRecommendationRun({
    cashAvailable: 100,
    maxBudgetRate: 1,
    report: intelligentReport,
  });

  assert.equal(run.summary.buyNowCount, 1);
  assert.equal(run.summary.blockedByBudgetCount, 1);
  assert.equal(run.summary.plannedSpend, 60);
});

test('customer profitability control turns margin and discount risk into actions', () => {
  const report: CustomerProfitabilityReport = {
    customers: [
      {
        averageTicket: 50,
        claimCost: 0,
        claimCount: 0,
        deliveryCost: 5,
        discountAmount: 30,
        favoriteProducts: ['Avena'],
        frequencyLabel: 'frecuente',
        futureValueEstimate: 80,
        grossMargin: 20,
        name: 'Cliente Riesgo',
        orderCount: 2,
        phone: '999',
        productCost: 80,
        realMargin: -15,
        realMarginRate: -0.15,
        recommendation: 'Revisar descuentos.',
        revenue: 100,
        risk: 'red',
        segment: 'frecuente',
        segmentLabel: 'Frecuente',
        usedDiscountCount: 2,
      },
    ],
    segments: [],
    summary: {
      atRiskCustomerCount: 1,
      averageMarginRate: -0.15,
      customerCount: 1,
      deliveryCost: 5,
      discountAmount: 30,
      futureValueEstimate: 80,
      profitableCustomerCount: 0,
      totalRealMargin: -15,
      totalRevenue: 100,
    },
  };
  const panel = buildCustomerProfitabilityControlPanel(report);

  assert.equal(panel.summary.pauseDiscountCount, 1);
  assert.equal(panel.lines[0].action, 'pause_discounts');
});
