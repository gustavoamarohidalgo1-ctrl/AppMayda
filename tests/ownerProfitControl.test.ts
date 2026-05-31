import assert from 'node:assert/strict';
import test from 'node:test';

import type {
  AdminOrder,
  AuditEvent,
  CashClosure,
  CustomerLoyaltyActionReport,
  CustomerProfitabilityReport,
  InventoryBatchExpiryReport,
  LossShrinkageReport,
  OperationalEventLedgerReport,
  OperationalSlaReport,
  PaymentReconciliationReport,
  PendingDecisionCenterReport,
  PricingGuardReport,
  Product,
  ProductCategoryProfitabilityReport,
  ProjectedCashFlowReport,
  PurchaseEntry,
  StockMovement,
  StockoutPredictionReport,
  Supplier360Report,
} from '../packages/shared/src/admin';
import {
  buildDangerousDiscountControlReport,
  buildDecisionCashProjectionReport,
  buildDependencyRiskReport,
  buildDormantProductsReport,
  buildHiddenLossCenterReport,
  buildLikelyReorderCustomerReport,
  buildOperationalComplianceMonitorReport,
  buildOwnerWeeklySummaryReport,
  buildProductMarginHistoryReport,
  buildProfitableComboSuggestionReport,
  buildRecurringClaimsReport,
  buildRiskyOrderDetectorReport,
  buildSensitiveChangeAuditReport,
  buildSmartPricingControlReport,
  buildSupplierProductComparatorReport,
} from '../packages/shared/src/utils/ownerProfitControl';
import type { AdvancedOrderQualityReport } from '../packages/shared/src/utils/orderQualityControl';
import type { OrderClaim } from '../packages/shared/src/utils/orderClaims';

const now = new Date('2026-05-29T22:00:00.000Z');

const products: Product[] = [
  {
    active: true,
    categoryId: 'abarrotes',
    cost: 8.5,
    description: 'Aceite familiar',
    id: 'prd-aceite',
    imageUrl: 'https://example.com/aceite.jpg',
    minStock: 5,
    name: 'Aceite',
    price: 9,
    soldCount: 20,
    stock: 10,
    unit: 'botella',
  },
  {
    active: true,
    categoryId: 'abarrotes',
    cost: 3,
    description: 'Arroz extra',
    id: 'prd-arroz',
    imageUrl: 'https://example.com/arroz.jpg',
    minStock: 6,
    name: 'Arroz',
    price: 8,
    soldCount: 5,
    stock: 30,
    unit: 'kg',
  },
  {
    active: true,
    categoryId: 'salsas',
    cost: 2,
    description: 'Salsa lenta',
    id: 'prd-salsa',
    imageUrl: 'https://example.com/salsa.jpg',
    minStock: 4,
    name: 'Salsa',
    price: 5,
    soldCount: 0,
    stock: 40,
    unit: 'unidad',
  },
];

const riskyOrder: AdminOrder = {
  createdAt: '2026-05-29T19:30:00.000Z',
  customerAddress: 'Zona externa lejana',
  customerName: 'Cliente Riesgo',
  customerPhone: '999999999',
  deliveryMethod: 'delivery',
  deliveryZoneId: 'zona-riesgo',
  discount: 18,
  id: 'MYD-900',
  items: [
    { price: 9, productId: 'prd-aceite', productName: 'Aceite', quantity: 8 },
    { price: 0, productId: 'prd-arroz', productName: 'Arroz', quantity: 2 },
  ],
  paymentMethod: 'Yape',
  paymentStatus: 'review_required',
  status: 'pending',
  subtotal: 72,
  total: 54,
};

const deliveredOrder: AdminOrder = {
  createdAt: '2026-05-25T10:00:00.000Z',
  customerAddress: 'Av. Lima',
  customerName: 'Cliente Riesgo',
  customerPhone: '999999999',
  deliveryMethod: 'delivery',
  id: 'MYD-901',
  items: [{ price: 9, productId: 'prd-aceite', productName: 'Aceite', quantity: 2 }],
  paymentMethod: 'Efectivo',
  paymentStatus: 'verified',
  status: 'delivered',
  subtotal: 18,
  total: 18,
};

const orders = [riskyOrder, deliveredOrder];

const claims: OrderClaim[] = [
  {
    assignedTo: 'reparto@mayda.local',
    compensation: { amount: 12, type: 'refund_review' },
    createdAt: '2026-05-28T12:00:00.000Z',
    createdBy: 'cliente',
    customerName: 'Cliente Riesgo',
    customerPhone: '999999999',
    id: 'claim-1',
    impact: {
      cash: 'customer_follow_up',
      customer: 'customer_follow_up',
      stock: 'stock_review',
      summary: 'Producto faltante',
    },
    orderId: 'MYD-901',
    reason: 'missing_item',
    status: 'open',
    total: 18,
    updatedAt: '2026-05-28T12:00:00.000Z',
  },
  {
    assignedTo: 'reparto@mayda.local',
    compensation: { amount: 10, type: 'coupon' },
    createdAt: '2026-05-27T12:00:00.000Z',
    createdBy: 'cliente',
    customerName: 'Cliente Riesgo',
    customerPhone: '999999999',
    id: 'claim-2',
    impact: {
      cash: 'none',
      customer: 'customer_follow_up',
      stock: 'stock_review',
      summary: 'Producto faltante otra vez',
    },
    orderId: 'MYD-901',
    reason: 'missing_item',
    status: 'in_review',
    total: 18,
    updatedAt: '2026-05-27T12:00:00.000Z',
  },
];

const cashClosurePreview: CashClosure = {
  businessDate: '2026-05-29',
  closedAt: now.toISOString(),
  closedBy: 'caja@mayda.local',
  countedTotal: 88,
  difference: -12,
  differenceReason: '',
  expectedTotal: 100,
  id: 'cash-1',
  notes: '',
  payments: [{ countedTotal: 88, difference: -12, expectedTotal: 100, method: 'Efectivo' }],
};

const stockMovements: StockMovement[] = [
  {
    createdAt: '2026-05-28T08:00:00.000Z',
    id: 'mov-1',
    nextStock: 11,
    previousStock: 12,
    productId: 'prd-aceite',
    productName: 'Aceite',
    quantity: -1,
    reason: 'merma por rotura',
    type: 'adjustment',
  },
  {
    createdAt: '2026-05-29T08:00:00.000Z',
    id: 'mov-2',
    nextStock: 9,
    previousStock: 11,
    productId: 'prd-aceite',
    productName: 'Aceite',
    quantity: -2,
    reason: 'merma por vencimiento',
    type: 'adjustment',
  },
  {
    createdAt: '2026-04-01T08:00:00.000Z',
    id: 'mov-3',
    nextStock: 40,
    previousStock: 0,
    productId: 'prd-salsa',
    productName: 'Salsa',
    quantity: 40,
    reason: 'compra inicial',
    type: 'entry',
  },
];

const purchases: PurchaseEntry[] = [
  {
    clientActionId: 'ca-1',
    createdAt: '2026-05-27T08:00:00.000Z',
    id: 'pur-1',
    previousUnitCost: 7,
    productId: 'prd-aceite',
    productName: 'Aceite',
    quantity: 20,
    receivedAt: '2026-05-28T08:00:00.000Z',
    status: 'received',
    supplierName: 'Proveedor Caro',
    unitCost: 8.5,
  },
  {
    clientActionId: 'ca-2',
    createdAt: '2026-05-20T08:00:00.000Z',
    id: 'pur-2',
    productId: 'prd-aceite',
    productName: 'Aceite',
    quantity: 20,
    receivedAt: '2026-05-20T08:00:00.000Z',
    status: 'received',
    supplierName: 'Proveedor Bueno',
    unitCost: 7,
  },
  {
    clientActionId: 'ca-3',
    createdAt: '2026-05-20T08:00:00.000Z',
    id: 'pur-3',
    productId: 'prd-salsa',
    productName: 'Salsa',
    quantity: 40,
    receivedAt: '2026-05-20T08:00:00.000Z',
    status: 'received',
    supplierName: 'Proveedor Caro',
    unitCost: 2,
  },
];

const pricingGuardReport = {
  lines: [
    {
      costTrend: 'up',
      lastSupplierName: 'Proveedor Caro',
      marginRate: 0.056,
      productId: 'prd-aceite',
      productName: 'Aceite',
      reasons: ['Margen menor al minimo 22%.'],
      status: 'blocked',
      suggestedPrice: 12,
      supplierTrendAmount: 1.5,
      unitPrice: 9,
    },
  ],
  summary: {
    minMarginRate: 0.22,
    missingCostCount: 0,
  },
} as PricingGuardReport;

const productCategoryProfitabilityReport = {
  products: [
    {
      claimImpact: 22,
      marginRate: 0.056,
      netProfit: 8,
      productCost: 17,
      productId: 'prd-aceite',
      productName: 'Aceite',
      recommendation: 'raise_price',
      recommendationDetail: 'Subir precio o renegociar costo: margen 6%.',
      revenue: 90,
      stockCashTied: 85,
      unitsSold: 10,
    },
    {
      claimImpact: 0,
      marginRate: 0.625,
      netProfit: 80,
      productCost: 15,
      productId: 'prd-arroz',
      productName: 'Arroz',
      recommendation: 'push',
      recommendationDetail: 'Empujar en campana.',
      revenue: 120,
      stockCashTied: 90,
      unitsSold: 5,
    },
    {
      claimImpact: 0,
      marginRate: 0.6,
      netProfit: 0,
      productCost: 0,
      productId: 'prd-salsa',
      productName: 'Salsa',
      recommendation: 'liquidate',
      recommendationDetail: 'Liquidar stock lento.',
      revenue: 0,
      stockCashTied: 80,
      unitsSold: 0,
    },
  ],
  summary: { totalNetProfit: 88 },
} as ProductCategoryProfitabilityReport;

const lossShrinkageReport = {
  generatedAt: now.toISOString(),
  lines: [
    {
      action: 'Registrar motivo.',
      amount: 12,
      evidence: 'Caja descuadrada',
      id: 'loss-cash',
      lossType: 'cash_difference',
      responsible: 'Caja',
      rootCause: 'Diferencia pequena acumulada.',
      title: 'Caja',
    },
  ],
  summary: { totalLossAmount: 12 },
} as LossShrinkageReport;

const paymentReconciliationReport = {
  issueCount: 1,
  issues: [{ id: 'pay-1', orderId: 'MYD-900', severity: 'high' }],
  needsReviewCount: 1,
} as PaymentReconciliationReport;

const stockoutPredictionReport = {
  generatedAt: now.toISOString(),
  lines: [
    {
      productId: 'prd-aceite',
      productName: 'Aceite',
      risk: 'critical',
    },
  ],
  summary: { criticalCount: 1 },
} as StockoutPredictionReport;

const advancedOrderQualityReport = {
  responsibleRanking: [
    {
      costImpact: 40,
      count: 2,
      key: 'prep@mayda.local',
      label: 'prep@mayda.local',
      preventiveAction: 'Revisar checklist.',
    },
  ],
} as AdvancedOrderQualityReport;

const auditEvents: AuditEvent[] = [
  {
    action: 'product_price_updated',
    actorEmail: 'dueno@mayda.local',
    createdAt: now.toISOString(),
    detail: 'Cambio de precio de Aceite',
    deviceId: 'dev-1',
    entityId: 'prd-aceite',
    entityType: 'product',
    id: 'aud-1',
    riskLevel: 'high',
  },
];

const customerLoyaltyActionReport = {
  actions: [
    {
      actionType: 'reorder',
      detail: 'Recompra sugerida: Aceite',
      name: 'Cliente Riesgo',
      phone: '999999999',
      priority: 95,
      segment: 'alto_valor',
      suggestedProducts: ['Aceite'],
      title: 'Recompra sugerida',
    },
  ],
  summary: { couponActions: 0 },
} as CustomerLoyaltyActionReport;

const customerProfitabilityReport = {
  customers: [
    {
      favoriteProducts: ['Aceite'],
      futureValueEstimate: 120,
      name: 'Cliente Riesgo',
      phone: '999999999',
      realMarginRate: 0.3,
    },
  ],
  summary: { futureValueEstimate: 120 },
} as CustomerProfitabilityReport;

const inventoryBatchExpiryReport = {
  batches: [
    {
      productId: 'prd-salsa',
      risk: 'yellow',
    },
  ],
  summary: {},
} as InventoryBatchExpiryReport;

const supplier360Report = {
  suppliers: [
    {
      deliveryComplianceRate: 0.55,
      risk: 'red',
      supplierName: 'Proveedor Caro',
    },
    {
      deliveryComplianceRate: 0.95,
      risk: 'green',
      supplierName: 'Proveedor Bueno',
    },
  ],
  summary: {},
} as Supplier360Report;

const pendingDecisionCenterReport = {
  decisions: [
    {
      domain: 'purchase',
      id: 'decision-1',
      impactAmount: 180,
      title: 'Compra Aceite',
    },
  ],
} as PendingDecisionCenterReport;

const projectedCashFlowReport = {
  generatedAt: now.toISOString(),
  lines: [],
  summary: {
    canBuyToday: false,
    committedCashAmount: 0,
    endingCash: 100,
    forecastDays: 7,
    minimumCash: 120,
    recommendedAction: 'Revisar caja.',
    safetyCashBuffer: 250,
    totalCampaignLiftAmount: 0,
    totalExpectedSales: 0,
    totalOwnerPurchaseAmount: 0,
    totalProjectedExpenses: 0,
    totalRefundExposure: 0,
    totalSupplierPayablesDue: 0,
  },
} as ProjectedCashFlowReport;

const operationalSlaReport = {
  generatedAt: now.toISOString(),
  lines: [
    {
      flow: 'payment',
      penaltyEstimate: 20,
      status: 'breached',
    },
  ],
  summary: {
    breachedCount: 1,
    dueSoonCount: 0,
    estimatedPenalty: 20,
  },
} as OperationalSlaReport;

const operationalEventLedgerReport = {
  generatedAt: now.toISOString(),
  summary: {
    cashClosedCount: 1,
    claimOpenedCount: 2,
    orderCreatedCount: 2,
    paymentValidatedCount: 1,
    purchaseReceivedCount: 2,
    stockDeductedCount: 1,
  },
} as OperationalEventLedgerReport;

test('owner profit control finds hidden losses pricing margin and risky orders', () => {
  const hiddenLossCenterReport = buildHiddenLossCenterReport({
    cashClosurePreview,
    lossShrinkageReport,
    now,
    orders,
    pricingGuardReport,
    products,
    stockMovements,
  });
  const smartPricingControlReport = buildSmartPricingControlReport({
    now,
    pricingGuardReport,
    productCategoryProfitabilityReport,
  });
  const productMarginHistoryReport = buildProductMarginHistoryReport({
    now,
    productCategoryProfitabilityReport,
    products,
    purchases,
  });
  const riskyOrderDetectorReport = buildRiskyOrderDetectorReport({
    claims,
    now,
    orders,
    paymentReconciliationReport,
    products,
    stockoutPredictionReport,
  });

  assert.ok(hiddenLossCenterReport.summary.totalAmount > 0);
  assert.ok(hiddenLossCenterReport.lines.some((line) => line.kind === 'free_product'));
  assert.equal(smartPricingControlReport.summary.raiseNowCount, 1);
  assert.equal(productMarginHistoryReport.summary.costUpCount, 1);
  assert.equal(riskyOrderDetectorReport.summary.highRiskCount, 1);
});

test('owner profit control surfaces recurring claims sensitive changes and dangerous discounts', () => {
  const recurringClaimsReport = buildRecurringClaimsReport({
    advancedOrderQualityReport,
    claims,
    now,
    orders,
  });
  const sensitiveChangeAuditReport = buildSensitiveChangeAuditReport({ auditEvents, now });
  const dangerousDiscountControlReport = buildDangerousDiscountControlReport({
    minMarginRate: 0.22,
    now,
    orders,
    products,
  });

  assert.ok(recurringClaimsReport.summary.patternCount >= 1);
  assert.equal(sensitiveChangeAuditReport.summary.highRiskCount, 1);
  assert.equal(dangerousDiscountControlReport.summary.blockedCount, 1);
});

test('owner profit control builds customers combos suppliers cash dormant compliance and dependency reports', () => {
  const likelyReorderCustomerReport = buildLikelyReorderCustomerReport({
    customerLoyaltyActionReport,
    customerProfitabilityReport,
    now,
  });
  const profitableComboSuggestionReport = buildProfitableComboSuggestionReport({
    inventoryBatchExpiryReport,
    now,
    productCategoryProfitabilityReport,
    products,
  });
  const supplierProductComparatorReport = buildSupplierProductComparatorReport({
    now,
    purchases,
    supplier360Report,
  });
  const decisionCashProjectionReport = buildDecisionCashProjectionReport({
    now,
    pendingDecisionCenterReport,
    projectedCashFlowReport,
  });
  const dormantProductsReport = buildDormantProductsReport({
    now,
    productCategoryProfitabilityReport,
    products,
    stockMovements,
  });
  const operationalComplianceMonitorReport = buildOperationalComplianceMonitorReport({
    now,
    operationalEventLedgerReport,
    operationalSlaReport,
  });
  const dependencyRiskReport = buildDependencyRiskReport({
    now,
    orders,
    purchases,
  });

  assert.equal(likelyReorderCustomerReport.summary.highPriorityCount, 1);
  assert.ok(profitableComboSuggestionReport.summary.comboCount >= 1);
  assert.equal(supplierProductComparatorReport.summary.betterSupplierCount, 1);
  assert.equal(decisionCashProjectionReport.summary.blockedCount, 1);
  assert.ok(dormantProductsReport.summary.productCount >= 1);
  assert.equal(operationalComplianceMonitorReport.summary.breachedCount, 1);
  assert.ok(dependencyRiskReport.summary.riskCount >= 1);
});

test('owner weekly summary ranks the next decisions for the owner', () => {
  const hiddenLossCenterReport = buildHiddenLossCenterReport({
    cashClosurePreview,
    lossShrinkageReport,
    now,
    orders,
    pricingGuardReport,
    products,
    stockMovements,
  });
  const smartPricingControlReport = buildSmartPricingControlReport({
    now,
    pricingGuardReport,
    productCategoryProfitabilityReport,
  });
  const recurringClaimsReport = buildRecurringClaimsReport({
    advancedOrderQualityReport,
    claims,
    now,
    orders,
  });
  const riskyOrderDetectorReport = buildRiskyOrderDetectorReport({
    claims,
    now,
    orders,
    paymentReconciliationReport,
    products,
    stockoutPredictionReport,
  });
  const supplierProductComparatorReport = buildSupplierProductComparatorReport({
    now,
    purchases,
    supplier360Report,
  });
  const operationalComplianceMonitorReport = buildOperationalComplianceMonitorReport({
    now,
    operationalEventLedgerReport,
    operationalSlaReport,
  });
  const dependencyRiskReport = buildDependencyRiskReport({
    now,
    orders,
    purchases,
  });
  const ownerWeeklySummaryReport = buildOwnerWeeklySummaryReport({
    dependencyRiskReport,
    hiddenLossCenterReport,
    now,
    operationalComplianceMonitorReport,
    productCategoryProfitabilityReport,
    recurringClaimsReport,
    riskyOrderDetectorReport,
    smartPricingControlReport,
    supplierProductComparatorReport,
  });

  assert.equal(ownerWeeklySummaryReport.summary.riskyOrderCount, 1);
  assert.ok(ownerWeeklySummaryReport.lines.some((line) => line.id === 'weekly-products-winning'));
});
