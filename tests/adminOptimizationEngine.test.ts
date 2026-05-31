import assert from 'node:assert/strict';
import test from 'node:test';

import type { AdminOrder } from '../packages/shared/src/services/adminOrderService';
import type { Product } from '../packages/shared/src/types/shop';
import {
  buildCustomerAtRiskReport,
  buildDynamicPricingReport,
  buildOrderRiskScoreReport,
  buildWeeklyOperatingBudgetReport,
  createAdminOptimizationSnapshot,
} from '../packages/shared/src/utils/adminOptimizationEngine';
import type { CustomerCrmInsight } from '../packages/shared/src/utils/customerCrm';
import type { CustomerProfitabilityReport } from '../packages/shared/src/utils/customerProfitability';
import type { PaymentReconciliationReport } from '../packages/shared/src/utils/paymentReconciliation';
import type { ProjectedCashFlowReport } from '../packages/shared/src/utils/projectedCashFlow';

const now = new Date('2026-05-30T12:00:00.000Z');

const products: Product[] = [
  {
    active: true,
    categoryId: 'abarrotes',
    cost: 7,
    description: 'Producto de alta demanda',
    id: 'prd-1',
    imageUrl: 'https://example.com/a.png',
    minStock: 5,
    name: 'Aceite',
    price: 12,
    soldCount: 20,
    stock: 4,
    storeId: 'Central',
    unit: 'und',
  },
  {
    active: true,
    categoryId: 'abarrotes',
    cost: 5,
    description: 'Producto lento',
    id: 'prd-2',
    imageUrl: 'https://example.com/b.png',
    minStock: 4,
    name: 'Conserva',
    price: 10,
    soldCount: 0,
    stock: 40,
    storeId: 'Central',
    unit: 'und',
  },
];

const orders: AdminOrder[] = [
  {
    createdAt: '2026-05-30T09:30:00.000Z',
    customerAddress: 'Av 1',
    customerName: 'Rosa',
    customerPhone: '999111222',
    deliveryMethod: 'delivery',
    deliveryZoneId: 'extended',
    discount: 28,
    id: 'ord-risk',
    items: [{ price: 12, productId: 'prd-1', productName: 'Aceite', quantity: 2 }],
    paymentMethod: 'Yape',
    paymentStatus: 'pending',
    status: 'ready',
    storeId: 'Central',
    subtotal: 24,
    total: 260,
  },
  {
    createdAt: '2026-05-30T11:40:00.000Z',
    customerAddress: 'Av 2',
    customerName: 'Luis',
    customerPhone: '999333444',
    deliveryMethod: 'pickup',
    id: 'ord-ok',
    items: [{ price: 10, productId: 'prd-2', productName: 'Conserva', quantity: 1 }],
    paymentMethod: 'Efectivo',
    paymentStatus: 'verified',
    status: 'confirmed',
    storeId: 'Central',
    total: 10,
  },
];

test('dynamic pricing combines margin stock demand competition and date signals', () => {
  const report = buildDynamicPricingReport({
    competitorObservations: [
      {
        competitorName: 'Mercado',
        price: 14,
        productId: 'prd-1',
      },
    ],
    demandForecastReport: {
      generatedAt: now.toISOString(),
      lines: [
        {
          dateKey: '2026-05-30',
          dayOfWeek: 6,
          dayLabel: 'Sab',
          expectedDemand: 14,
          factors: ['campana semanal'],
          productId: 'prd-1',
          productName: 'Aceite',
          recommendedPurchaseQuantity: 20,
          risk: 'warning',
          stockAfterDemand: 0,
        },
      ],
      summary: {
        criticalStockoutCount: 0,
        forecastDays: 7,
        peakDateKey: '2026-05-30',
        peakDemand: 14,
        recommendedPurchaseQuantity: 20,
        staffingHint: 'Refuerzo',
        warningCount: 1,
      },
    },
    now,
    orders,
    products,
  });
  const aceite = report.lines.find((line) => line.productId === 'prd-1');

  assert.equal(aceite?.action, 'raise');
  assert.equal(aceite?.demandSignal, 'hot');
  assert.equal(aceite?.stockSignal, 'low');
  assert.equal(aceite?.dateSignal, 'campaign');
  assert.equal(report.summary.raiseCount, 1);
});

test('order risk score blocks risky dispatch before it becomes a loss', () => {
  const paymentReport: PaymentReconciliationReport = {
    dailySummaries: [],
    duplicateOperationCount: 1,
    duplicateProofCount: 0,
    issueCount: 1,
    issues: [{
      detail: 'Operacion duplicada.',
      id: 'issue-1',
      method: 'Yape',
      orderId: 'ord-risk',
      recommendedStatus: 'review_required',
      relatedOrderIds: [],
      severity: 'high',
      title: 'Duplicado',
      type: 'duplicate_operation_number',
    }],
    issuesByOrderId: {},
    needsReviewCount: 1,
    pendingDigitalAmount: 260,
    reviewedAmount: 0,
  };
  const report = buildOrderRiskScoreReport({
    now,
    orders,
    paymentReconciliationReport: paymentReport,
  });
  const riskyOrder = report.lines.find((line) => line.orderId === 'ord-risk');

  assert.equal(riskyOrder?.risk, 'red');
  assert.ok((riskyOrder?.paymentRisk.score ?? 0) >= 25);
  assert.equal(report.summary.reviewBeforeDispatchCount, 1);
});

test('customer risk separates recovery from margin-protection decisions', () => {
  const customers: CustomerCrmInsight<AdminOrder>[] = [{
    address: 'Av 1',
    averageDaysBetweenOrders: 10,
    campaignEligible: true,
    campaignReason: 'Sin compra reciente',
    daysSinceLastContact: null,
    daysSinceLastOrder: 46,
    favoriteProducts: [{ name: 'Aceite', quantity: 4 }],
    firstOrderAt: '2026-03-01T10:00:00.000Z',
    frequencyLabel: 'Compra semanal',
    lastOrderAt: '2026-04-14T10:00:00.000Z',
    loyalty: {
      benefits: ['Cupon por gasto acumulado'],
      level: 'oro',
      nextRewardAmount: 50,
      points: 700,
      referralCode: 'REF1222',
    },
    name: 'Rosa',
    orderCount: 5,
    orders,
    phone: '999111222',
    reminderLabel: 'Recuperar',
    segment: 'alto_valor',
    tags: ['alto_valor', 'frecuente'],
    totalSpent: 700,
  }];
  const profitability: CustomerProfitabilityReport = {
    customers: [{
      averageTicket: 140,
      claimCost: 30,
      claimCount: 2,
      deliveryCost: 20,
      discountAmount: 80,
      favoriteProducts: ['Aceite'],
      frequencyLabel: 'Compra semanal',
      futureValueEstimate: 180,
      grossMargin: 100,
      name: 'Rosa',
      orderCount: 5,
      phone: '999111222',
      productCost: 500,
      realMargin: 20,
      realMarginRate: 0.08,
      recommendation: 'No descontar',
      revenue: 700,
      risk: 'red',
      segment: 'alto_valor',
      segmentLabel: 'Alto valor',
      usedDiscountCount: 3,
    }],
    segments: [],
    summary: {
      atRiskCustomerCount: 1,
      averageMarginRate: 0.08,
      customerCount: 1,
      deliveryCost: 20,
      discountAmount: 80,
      futureValueEstimate: 180,
      profitableCustomerCount: 1,
      totalRealMargin: 20,
      totalRevenue: 700,
    },
  };
  const report = buildCustomerAtRiskReport({
    customerProfitabilityReport: profitability,
    customers,
    now,
  });

  assert.equal(report.lines[0]?.action, 'pause_discounts');
  assert.equal(report.lines[0]?.risk, 'red');
  assert.equal(report.summary.marginRiskCount, 1);
});

test('weekly operating budget separates committed cash from free cash', () => {
  const cashFlow: ProjectedCashFlowReport = {
    generatedAt: now.toISOString(),
    lines: [],
    summary: {
      canBuyToday: false,
      committedCashAmount: 560,
      endingCash: 300,
      forecastDays: 7,
      minimumCash: 120,
      recommendedAction: 'No comprar hoy',
      safetyCashBuffer: 250,
      totalCampaignLiftAmount: 80,
      totalExpectedSales: 900,
      totalOwnerPurchaseAmount: 300,
      totalProjectedExpenses: 120,
      totalRefundExposure: 60,
      totalSupplierPayablesDue: 180,
    },
  };
  const report = buildWeeklyOperatingBudgetReport({
    availableCash: 500,
    now,
    projectedCashFlowReport: cashFlow,
  });

  assert.equal(report.summary.risk, 'yellow');
  assert.equal(report.buckets.some((bucket) => bucket.key === 'critical_purchases' && bucket.risk === 'red'), true);
  assert.equal(report.buckets.some((bucket) => bucket.key === 'emergency' && bucket.locked), true);
});

test('admin optimization snapshots normalize report payloads for persistence', () => {
  const pricingReport = buildDynamicPricingReport({ now, orders, products });
  const snapshot = createAdminOptimizationSnapshot({
    kind: 'dynamic_pricing',
    metadata: { source: 'test' },
    report: pricingReport,
    storeId: 'Central',
  });

  assert.equal(snapshot.kind, 'dynamic_pricing');
  assert.equal(snapshot.storeId, 'central');
  assert.equal(snapshot.summary.productCount, 2);
  assert.equal(snapshot.lines.length, 2);
});
