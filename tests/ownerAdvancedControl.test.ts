import assert from 'node:assert/strict';
import test from 'node:test';

import type {
  AdminOrder,
  AdminTeamMember,
  CashClosure,
  CustomerLoyaltyActionReport,
  CustomerProfitabilityReport,
  InventoryBatchExpiryReport,
  LossShrinkageReport,
  OperationalTasksReport,
  PaymentReconciliationReport,
  PendingDecisionCenterReport,
  PreparationQualityReport,
  PricingGuardReport,
  Product,
  ProductCategoryProfitabilityReport,
  ProjectedCashFlowReport,
  PromotionExperimentReport,
  SalesCatalogHealthReport,
  StockoutPredictionReport,
  Supplier360Report,
  SupplierPayableReport,
} from '../packages/shared/src/admin';
import {
  buildDeceptiveProductsReport,
  buildProductTrafficLightReport,
  buildPromotionResultControlReport,
  buildSmartDayCloseReport,
  buildSupplierEarlyWarningReport,
  buildTeamActionRankingReport,
  buildTomorrowAgendaReport,
  buildTrappedCashMapReport,
  buildVipCustomerPanelReport,
  buildWeeklyCashPredictionReport,
} from '../packages/shared/src/utils/ownerAdvancedControl';
import type { PurchaseEntry } from '../packages/shared/src/utils/purchasePlanning';

const now = new Date('2026-05-29T22:00:00.000Z');

const product: Product = {
  active: true,
  categoryId: 'abarrotes',
  cost: 8,
  description: 'Aceite familiar',
  id: 'prd-aceite',
  imageUrl: 'https://example.com/aceite.jpg',
  minStock: 5,
  name: 'Aceite',
  price: 9,
  stock: 1,
  unit: 'botella',
};

const order: AdminOrder = {
  createdAt: '2026-05-29T18:00:00.000Z',
  customerAddress: 'Av. Lima',
  customerName: 'Cliente VIP',
  customerPhone: '999999999',
  deliveryMethod: 'delivery',
  id: 'MYD-200',
  items: [{ price: 9, productId: product.id, productName: product.name, quantity: 3 }],
  paymentMethod: 'Yape',
  paymentStatus: 'review_required',
  status: 'ready',
  total: 27,
};

const cashClosurePreview: CashClosure = {
  businessDate: '2026-05-29',
  closedAt: now.toISOString(),
  closedBy: 'caja@mayda.local',
  countedTotal: 80,
  difference: -20,
  differenceReason: 'Falta validar efectivo de reparto.',
  expectedTotal: 100,
  id: 'cash-close',
  notes: '',
  payments: [{ countedTotal: 80, difference: -20, expectedTotal: 100, method: 'Efectivo' }],
};

const paymentReconciliationReport: PaymentReconciliationReport = {
  dailySummaries: [],
  duplicateOperationCount: 1,
  duplicateProofCount: 0,
  issueCount: 1,
  issues: [
    {
      detail: 'Operacion duplicada.',
      id: 'issue-1',
      method: 'Yape',
      orderId: order.id,
      recommendedStatus: 'review_required',
      relatedOrderIds: [],
      severity: 'high',
      title: 'Pago dudoso',
      type: 'duplicate_operation_number',
    },
  ],
  issuesByOrderId: {},
  needsReviewCount: 1,
  pendingDigitalAmount: 27,
  reviewedAmount: 0,
};

const stockoutPredictionReport: StockoutPredictionReport = {
  generatedAt: now.toISOString(),
  lines: [
    {
      actionLabel: 'Comprar hoy',
      availableStock: 1,
      daysLabel: 'se acaba manana',
      detail: 'Aceite: se acaba manana con 1 disponible.',
      productId: product.id,
      productName: product.name,
      predictedStockoutDays: 1,
      recommendedPurchaseQuantity: 12,
      recommendedSupplierName: 'Proveedor Norte',
      risk: 'critical',
      soldLast30Days: 40,
    },
  ],
  summary: {
    criticalCount: 1,
    forecastedCount: 1,
    recommendedPurchaseQuantity: 12,
    warningCount: 0,
  },
};

const inventoryBatchExpiryReport: InventoryBatchExpiryReport = {
  batches: [
    {
      batchCode: 'L-01',
      cashTied: 32,
      daysToExpire: -1,
      expirationDate: '2026-05-28',
      fefoPriority: 1,
      id: 'batch-1',
      productId: product.id,
      productName: product.name,
      receivedAt: '2026-05-20T10:00:00.000Z',
      receivedQuantity: 8,
      recommendation: 'Bloquear venta de Aceite y registrar merma o devolucion.',
      remainingQuantity: 4,
      risk: 'red',
      status: 'blocked',
      supplierName: 'Proveedor Norte',
      unitCost: 8,
    },
  ],
  generatedAt: now.toISOString(),
  summary: {
    batchCount: 1,
    cashAtRisk: 32,
    expiredBlockedCount: 1,
    expiringSoonCount: 0,
    fefoSellFirstCount: 0,
    supplierCount: 1,
  },
};

const lossShrinkageReport: LossShrinkageReport = {
  generatedAt: now.toISOString(),
  lines: [
    {
      action: 'Registrar merma.',
      amount: 32,
      evidence: 'Lote vencido',
      id: 'loss-1',
      lossType: 'expiration',
      responsible: 'Inventario',
      rootCause: 'Producto vencido.',
      title: 'Aceite',
    },
  ],
  summary: {
    cashLossAmount: 0,
    discountLossAmount: 0,
    lossTypeCount: 1,
    operationalLossAmount: 0,
    stockLossAmount: 32,
    totalLossAmount: 32,
    topRootCause: 'Producto vencido.',
  },
};

const operationalTasksReport: OperationalTasksReport = {
  generatedAt: now.toISOString(),
  responsibleSummary: [{ email: 'caja@mayda.local', overdueCount: 0, taskCount: 1 }],
  summary: {
    assignedCount: 1,
    blockedCount: 0,
    criticalCount: 1,
    evidenceRequiredCount: 1,
    highPriorityCount: 0,
    openCount: 1,
    overdueCount: 0,
    taskCount: 1,
    unassignedCount: 0,
  },
  tasks: [
    {
      actionLabel: 'Revisar caja',
      assignedRole: 'cashier',
      assignedTo: 'caja@mayda.local',
      closeChecklist: ['Recontar'],
      createdAt: now.toISOString(),
      detail: 'Caja descuadrada.',
      domain: 'cash',
      dueAt: '2026-05-29T23:00:00.000Z',
      evidence: [],
      id: 'task-1',
      priority: 'critical',
      sourceId: '2026-05-29',
      status: 'in_progress',
      title: 'Diferencia de caja',
    },
  ],
};

const pendingDecisionCenterReport: PendingDecisionCenterReport = {
  decisions: [],
  generatedAt: now.toISOString(),
  summary: {
    approvalRequiredCount: 1,
    blockedCount: 1,
    decisionCount: 2,
    highRiskCount: 1,
    impactAmount: 100,
    reviewCount: 0,
  },
};

const purchase: PurchaseEntry = {
  clientActionId: 'purchase-action',
  createdAt: '2026-05-29T12:00:00.000Z',
  id: 'purchase-1',
  productId: product.id,
  productName: product.name,
  quantity: 12,
  receivedAt: '2026-05-29T15:00:00.000Z',
  status: 'received',
  supplierName: 'Proveedor Norte',
  unitCost: 8,
};

const productCategoryProfitabilityReport: ProductCategoryProfitabilityReport = {
  categories: [],
  generatedAt: now.toISOString(),
  products: [
    {
      categoryId: 'abarrotes',
      categoryName: 'Abarrotes',
      claimImpact: 6,
      discountImpact: 2,
      grossProfit: 3,
      marginRate: 0.08,
      netProfit: -5,
      orderCount: 3,
      productCost: 24,
      productId: product.id,
      productName: product.name,
      promotionImpact: 1,
      purchaseCostTrend: 'up',
      recommendation: 'raise_price',
      recommendationDetail: 'Subir precio o renegociar costo.',
      returnImpact: 0,
      revenue: 27,
      risk: 'red',
      shrinkageImpact: 4,
      stockCashTied: 160,
      unitsSold: 12,
    },
  ],
  summary: {
    averageMarginRate: 0.08,
    categoryCount: 1,
    liquidateCount: 0,
    lossProductCount: 1,
    pauseCount: 0,
    productCount: 1,
    pushCount: 0,
    raisePriceCount: 1,
    stockCashTiedAmount: 160,
    totalNetProfit: -5,
    totalRevenue: 27,
  },
};

const pricingGuardReport: PricingGuardReport = {
  lines: [
    {
      cost: 8,
      costTrend: 'up',
      marginRate: 0.08,
      maximumSafeDiscountAmount: 0,
      maximumSafeDiscountRate: 0,
      minAllowedPrice: 11,
      productId: product.id,
      productName: product.name,
      profit: 1,
      reasons: ['Margen menor al minimo.'],
      sellAtLossRisk: false,
      status: 'blocked',
      suggestedPrice: 12,
      supplierTrendAmount: 1,
      supplierTrendRate: 0.12,
      unitPrice: 9,
    },
  ],
  summary: {
    averageMarginRate: 0.08,
    blockedCount: 1,
    healthyCount: 0,
    historicalCostCoverageCount: 1,
    missingCostCount: 0,
    minMarginRate: 0.25,
    reviewCount: 0,
    sellAtLossRiskCount: 0,
    supplierCostUpCount: 1,
    totalProducts: 1,
  },
};

const salesCatalogHealthReport: SalesCatalogHealthReport = {
  generatedAt: now.toISOString(),
  lines: [
    {
      cashTiedAmount: 160,
      issueType: 'slow_cash_tied',
      productId: product.id,
      productName: product.name,
      recommendation: 'Liquidar con margen protegido.',
      salesSignal: 'Caja inmovilizada.',
      severity: 'medium',
    },
  ],
  summary: {
    blockedSellabilityCount: 0,
    cashTiedAmount: 160,
    categoryRiskCount: 0,
    comboRiskCount: 0,
    hiddenDemandCount: 0,
    noStockCount: 0,
    presentationIssueCount: 0,
    promoRiskCount: 0,
    sellableScore: 90,
    slowCashTiedCount: 1,
  },
};

const supplier360Report: Supplier360Report = {
  suppliers: [
    {
      averageLeadTimeDays: 6,
      creditNoteAmount: 0,
      debtAmount: 120,
      deliveryComplianceRate: 0.5,
      differenceAmount: 10,
      priceTrend: 'up',
      productCount: 1,
      productNames: [product.name],
      purchaseCount: 2,
      rankingScore: 40,
      risk: 'red',
      supplierName: 'Proveedor Norte',
      totalPurchasedAmount: 220,
    },
  ],
  summary: {
    averageDeliveryComplianceRate: 0.5,
    debtAmount: 120,
    differenceAmount: 10,
    redRiskCount: 1,
    supplierCount: 1,
    topSupplierName: 'Proveedor Norte',
    yellowRiskCount: 0,
  },
};

const supplierPayableReport: SupplierPayableReport = {
  invoices: [],
  suppliers: [
    {
      averageUnitCost: 8,
      committedCashFlowAmount: 120,
      dueSoonAmount: 120,
      invoiceCount: 1,
      overdueAmount: 0,
      paidAmount: 0,
      partialInvoiceCount: 0,
      partialPaidAmount: 0,
      pendingAmount: 120,
      pendingOrderCount: 1,
      rankingScore: 30,
      receivedOrderCount: 1,
      supplierName: 'Proveedor Norte',
      totalAmount: 120,
    },
  ],
  summary: {
    committedCashFlowAmount: 120,
    dueSoonAmount: 120,
    overdueAmount: 0,
    partialInvoiceCount: 0,
    partialPaidAmount: 0,
    paidAmount: 0,
    pendingAmount: 120,
    pendingInvoiceCount: 1,
    supplierCount: 1,
    totalPurchaseAmount: 120,
  },
};

test('smart day close blocks closing when cash payments orders and alerts are unresolved', () => {
  const report = buildSmartDayCloseReport({
    cashCloseStats: { netExpectedTotal: 100, paidTotal: 80, pendingCashTotal: 20 },
    cashClosurePreview,
    dashboardStats: { ordersToday: 1, salesToday: 27 },
    lossShrinkageReport,
    now,
    operationalTasksReport,
    orders: [order],
    paymentReconciliationReport,
    pendingDecisionCenterReport,
    purchases: [purchase],
  });

  assert.equal(report.shouldClose, false);
  assert.equal(report.tone, 'red');
  assert.equal(report.summary.purchaseReceivedCount, 1);
});

test('tomorrow agenda prepares purchases customers payments routes and owners', () => {
  const productTrafficLightReport = buildProductTrafficLightReport({
    inventoryBatchExpiryReport,
    productCategoryProfitabilityReport,
    products: [product],
    pricingGuardReport,
    salesCatalogHealthReport,
    stockoutPredictionReport,
  });
  const report = buildTomorrowAgendaReport({
    customerLoyaltyActionReport: {
      actions: [
        {
          actionType: 'vip',
          detail: 'Cliente alto valor sin compra hace 14 dias.',
          name: 'Cliente VIP',
          phone: '999999999',
          priority: 95,
          segment: 'alto_valor',
          suggestedProducts: [product.name],
          title: 'Cuidar alto valor',
        },
      ],
      segments: [],
      summary: { birthdayActions: 0, couponActions: 0, highValueAtRisk: 1, reorderActions: 0, totalActions: 1 },
    },
    now,
    operationalTasksReport,
    ownerReplenishmentReport: {
      decisions: [
        { cashCommitment: 96, productName: product.name, status: 'approved', suggestedQuantity: 12 },
      ],
    },
    paymentReconciliationReport,
    pickPackDispatchReport: {
      lines: [],
      queues: { blocked: [], delivered: [], dispatch: [{ actionLabel: 'Despachar', customerName: 'Cliente VIP', dueAt: now.toISOString(), hasDeliveryEvidence: false, hasPreparationEvidence: true, id: 'dispatch-1', isOverdue: false, issueCount: 0, itemCount: 1, missingQuantity: 0, minutesToDue: 30, orderId: order.id, productCount: 1, responsible: 'reparto@mayda.local', stage: 'dispatch', stageLabel: 'Despacho', status: 'ready', substitutionCount: 0, unitCount: 3 }], pack: [], pick: [] },
      summary: { blockedCount: 0, deliveredCount: 0, deliveryEvidenceCount: 0, dispatchCount: 1, missingQuantity: 0, overdueCount: 0, packCount: 0, pickCount: 0, preparationEvidenceCount: 1, substitutionCount: 0, totalOpen: 1 },
    },
    productTrafficLightReport,
    staffPlanningReport: {
      generatedAt: now.toISOString(),
      slots: [{ cashierCount: 1, courierCount: 1, expectedOrders: 10, id: 'morning', preparerCount: 1, rationale: 'Pico.', risk: 'yellow', supportCount: 1, timeRange: '08:00-12:00' }],
      summary: { peakExpectedOrders: 10, peakStaffCount: 4, peakTimeRange: '08:00-12:00', totalCashierHours: 4, totalCourierHours: 4, totalPreparerHours: 4, totalSupportHours: 4, yellowOrRedSlots: 1 },
    },
    stockoutPredictionReport,
  });

  assert.equal(report.summary.urgentPurchaseCount, 1);
  assert.equal(report.summary.customerContactCount, 1);
  assert.equal(report.summary.earlyRouteCount, 1);
  assert.equal(report.items.some((item) => item.ownerArea === 'cash'), true);
});

test('product intelligence finds traffic status trapped cash and deceptive products', () => {
  const productTrafficLightReport = buildProductTrafficLightReport({
    inventoryBatchExpiryReport,
    productCategoryProfitabilityReport,
    products: [product],
    pricingGuardReport,
    salesCatalogHealthReport,
    stockoutPredictionReport,
  });
  const trappedCashMapReport = buildTrappedCashMapReport({
    inventoryBatchExpiryReport,
    productCategoryProfitabilityReport,
    pricingGuardReport,
    salesCatalogHealthReport,
    supplier360Report,
  });
  const deceptiveProductsReport = buildDeceptiveProductsReport({
    inventoryBatchExpiryReport,
    productCategoryProfitabilityReport,
  });

  assert.equal(productTrafficLightReport.summary.block_sale, 1);
  assert.equal(trappedCashMapReport.summary.totalTrappedCash > 0, true);
  assert.equal(deceptiveProductsReport.summary.productCount, 1);
});

test('promotion cash team vip and supplier reports expose the next owner controls', () => {
  const promotionReport = buildPromotionResultControlReport({
    promotionExperimentReport: {
      generatedAt: now.toISOString(),
      lines: [
        {
          averageTicketDelta: 4,
          claimCount: 0,
          controlAverageTicket: 20,
          controlMarginRate: 0.25,
          controlOrderCount: 2,
          controlRepurchaseRate: 0.1,
          id: 'promo-1',
          label: 'Aceite promo',
          marginDelta: 0.04,
          recommendation: 'Repetir con stock controlado.',
          repurchaseDelta: 0.1,
          scope: 'product',
          scopeId: product.id,
          status: 'scale',
          stockoutCount: 0,
          testAverageTicket: 24,
          testMarginRate: 0.29,
          testOrderCount: 4,
          testRepurchaseRate: 0.2,
        },
      ],
      summary: {
        averageMarginDelta: 0.04,
        averageRepurchaseDelta: 0.1,
        bestExperimentLabel: 'Aceite promo',
        claimCount: 0,
        controlOrderCount: 2,
        experimentCount: 1,
        scaleCount: 1,
        stockoutCount: 0,
        stopCount: 0,
        testOrderCount: 4,
        watchCount: 0,
      },
    } satisfies PromotionExperimentReport,
  });
  const weeklyCashReport = buildWeeklyCashPredictionReport({
    projectedCashFlowReport: {
      generatedAt: now.toISOString(),
      lines: [
        { campaignLiftAmount: 0, dateKey: '2026-05-30', expectedSales: 50, netCashChange: -300, ownerPurchaseAmount: 200, projectedExpenses: 20, refundExposure: 0, runningCash: -10, safetyGap: -260, supplierPayablesDue: 130, risk: 'red' },
      ],
      summary: {
        canBuyToday: false,
        committedCashAmount: 330,
        endingCash: -10,
        forecastDays: 7,
        minimumCash: -10,
        recommendedAction: 'No comprar.',
        safetyCashBuffer: 250,
        totalCampaignLiftAmount: 0,
        totalExpectedSales: 50,
        totalOwnerPurchaseAmount: 200,
        totalProjectedExpenses: 20,
        totalRefundExposure: 0,
        totalSupplierPayablesDue: 130,
      },
    } satisfies ProjectedCashFlowReport,
  });
  const customerLoyaltyActionReport: CustomerLoyaltyActionReport = {
    actions: [],
    segments: [],
    summary: { birthdayActions: 0, couponActions: 0, highValueAtRisk: 1, reorderActions: 1, totalActions: 2 },
  };
  const teamReport = buildTeamActionRankingReport({
    customerLoyaltyActionReport,
    orders: [{ ...order, courierEmail: 'reparto@mayda.local', status: 'delivered' }],
    pickPackDispatchReport: { lines: [], queues: { blocked: [], delivered: [], dispatch: [], pack: [], pick: [] }, summary: { blockedCount: 0, deliveredCount: 0, deliveryEvidenceCount: 0, dispatchCount: 0, missingQuantity: 0, overdueCount: 0, packCount: 0, pickCount: 0, preparationEvidenceCount: 0, substitutionCount: 0, totalOpen: 0 } },
    preparationQualityReport: {
      byPreparer: [{ errorCount: 0, errorRate: 0, key: 'prep@mayda.local', label: 'prep@mayda.local', preparedCount: 3 }],
      byProduct: [],
      errorCount: 0,
      missingProductCount: 0,
      photoCoverageRate: 1,
      preparedCount: 3,
      readyToPrepareCount: 0,
      substitutionCount: 0,
    } satisfies PreparationQualityReport,
    teamMembers: [
      { createdAt: now.toISOString(), email: 'prep@mayda.local', role: 'seller' },
      { createdAt: now.toISOString(), email: 'reparto@mayda.local', role: 'courier' },
    ] satisfies AdminTeamMember[],
  });
  const vipReport = buildVipCustomerPanelReport({
    customerLoyaltyActionReport,
    customerProfitabilityReport: {
      customers: [
        {
          averageTicket: 50,
          claimCost: 0,
          claimCount: 0,
          deliveryCost: 5,
          discountAmount: 0,
          favoriteProducts: [product.name],
          frequencyLabel: 'Frecuente',
          futureValueEstimate: 120,
          grossMargin: 60,
          name: 'Cliente VIP',
          orderCount: 4,
          phone: '999999999',
          productCost: 120,
          realMargin: 55,
          realMarginRate: 0.3,
          recommendation: 'Fidelizar sin erosionar margen.',
          revenue: 180,
          risk: 'green',
          segment: 'alto_valor',
          segmentLabel: 'Alto valor',
          usedDiscountCount: 0,
        },
      ],
      segments: [],
      summary: { atRiskCustomerCount: 0, averageMarginRate: 0.3, customerCount: 1, deliveryCost: 5, discountAmount: 0, futureValueEstimate: 120, profitableCustomerCount: 1, topSegmentLabel: 'Alto valor', totalRealMargin: 55, totalRevenue: 180 },
    } satisfies CustomerProfitabilityReport,
  });
  const supplierReport = buildSupplierEarlyWarningReport({
    inventoryBatchExpiryReport,
    supplier360Report,
    supplierPayableReport,
  });

  assert.equal(promotionReport.summary.repeatCount, 1);
  assert.equal(weeklyCashReport.tone, 'red');
  assert.equal(teamReport.summary.teamCount, 2);
  assert.equal(vipReport.summary.customerCount, 1);
  assert.equal(supplierReport.summary.redRiskCount, 1);
});
