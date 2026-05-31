import assert from 'node:assert/strict';
import test from 'node:test';

import type {
  ActionComplianceReport,
  AdminOrder,
  CashClosure,
  OwnerDailyAssistantReport,
  OwnerReplenishmentReport,
  PaymentReconciliationReport,
  PendingDecisionCenterReport,
  ProjectedCashFlowReport,
  StockoutPredictionReport,
  StoreRiskMapReport,
  TodayActionCenterReport,
} from '../packages/shared/src/admin';
import {
  buildAutoReplenishmentDraftReport,
  buildCashPriorityReport,
  buildGuidedDayCloseReport,
  buildOwnerCopilotReport,
  buildPredictiveAlertReport,
  createOwnerCopilotSnapshot,
} from '../packages/shared/src/utils/ownerCopilotEngine';

const now = new Date('2026-05-30T12:00:00.000Z');

const orders: AdminOrder[] = [
  {
    createdAt: '2026-05-30T10:00:00.000Z',
    customerAddress: 'Av 1',
    customerName: 'Rosa',
    customerPhone: '999111222',
    deliveryMethod: 'delivery',
    id: 'ord-ready',
    items: [{ price: 160, productId: 'prd-1', productName: 'Aceite', quantity: 2 }],
    paymentMethod: 'Yape',
    paymentStatus: 'review_required',
    status: 'ready',
    total: 320,
  },
  {
    createdAt: '2026-05-30T11:00:00.000Z',
    customerAddress: 'Av 2',
    customerName: 'Luis',
    customerPhone: '999333444',
    deliveryMethod: 'pickup',
    id: 'ord-cash',
    items: [{ price: 40, productId: 'prd-2', productName: 'Arroz', quantity: 2 }],
    paymentMethod: 'Efectivo',
    paymentStatus: 'pending',
    status: 'confirmed',
    total: 80,
  },
];

const paymentReconciliationReport: PaymentReconciliationReport = {
  dailySummaries: [],
  duplicateOperationCount: 0,
  duplicateProofCount: 0,
  issueCount: 1,
  issues: [{
    detail: 'Comprobante requiere revision antes de entregar.',
    id: 'pay-issue-1',
    method: 'Yape',
    orderId: 'ord-ready',
    recommendedStatus: 'review_required',
    relatedOrderIds: ['ord-ready'],
    severity: 'high',
    title: 'Pago observado',
    type: 'pending_submitted_payment',
  }],
  issuesByOrderId: {},
  needsReviewCount: 1,
  pendingDigitalAmount: 320,
  reviewedAmount: 0,
};

const pendingDecisionCenterReport: PendingDecisionCenterReport = {
  decisions: [
    {
      actionLabel: 'Aprobar OC',
      detail: 'Aceite: comprar 12 a Proveedor Norte.',
      domain: 'purchase',
      id: 'pending-purchase-prd-1',
      impactAmount: 180,
      searchTerm: 'Aceite',
      status: 'needs_owner',
      targetTab: 'purchases',
      title: 'Compra sugerida',
      tone: 'yellow',
    },
    {
      actionLabel: 'Resolver pago',
      detail: 'ord-ready: comprobante observado.',
      domain: 'payment',
      id: 'pending-payment-ord-ready',
      impactAmount: 320,
      searchTerm: 'ord-ready',
      status: 'needs_owner',
      targetTab: 'orders',
      title: 'Pago por revisar',
      tone: 'red',
    },
  ],
  generatedAt: now.toISOString(),
  summary: {
    approvalRequiredCount: 2,
    blockedCount: 0,
    decisionCount: 2,
    highRiskCount: 1,
    impactAmount: 500,
    reviewCount: 1,
  },
};

const projectedCashFlowReport: ProjectedCashFlowReport = {
  generatedAt: now.toISOString(),
  lines: [
    {
      campaignLiftAmount: 0,
      dateKey: '2026-05-30',
      expectedSales: 160,
      netCashChange: -240,
      ownerPurchaseAmount: 180,
      projectedExpenses: 80,
      refundExposure: 140,
      runningCash: 60,
      safetyGap: -90,
      supplierPayablesDue: 0,
      risk: 'red',
    },
  ],
  summary: {
    canBuyToday: false,
    committedCashAmount: 400,
    endingCash: 60,
    forecastDays: 7,
    minimumCash: 60,
    recommendedAction: 'Congelar compras no criticas.',
    safetyCashBuffer: 150,
    totalCampaignLiftAmount: 0,
    totalExpectedSales: 160,
    totalOwnerPurchaseAmount: 180,
    totalProjectedExpenses: 80,
    totalRefundExposure: 140,
    totalSupplierPayablesDue: 0,
  },
};

const stockoutPredictionReport: StockoutPredictionReport = {
  generatedAt: now.toISOString(),
  lines: [{
    actionLabel: 'Comprar hoy',
    availableStock: 0,
    daysLabel: 'se acaba hoy',
    detail: 'Aceite: se acaba hoy con 0 disponibles.',
    productId: 'prd-1',
    productName: 'Aceite',
    predictedStockoutDays: 0,
    recommendedPurchaseQuantity: 12,
    recommendedSupplierName: 'Proveedor Norte',
    risk: 'critical',
    soldLast30Days: 42,
  }],
  summary: {
    criticalCount: 1,
    forecastedCount: 1,
    recommendedPurchaseQuantity: 12,
    warningCount: 0,
  },
};

const storeRiskMapReport: StoreRiskMapReport = {
  generatedAt: now.toISOString(),
  stores: [{
    activeOrderCount: 2,
    cashDifference: 30,
    claimCount: 1,
    delayedOrderCount: 1,
    paymentIssueCount: 1,
    permissionIssueCount: 0,
    revenue: 400,
    riskScore: 74,
    stockRiskCount: 1,
    storeId: 'central',
    supplierIssueCount: 1,
    syncIssueCount: 0,
    topRisk: 'pagos',
    tone: 'red',
  }],
  summary: {
    averageRiskScore: 74,
    highRiskStoreCount: 1,
    storeCount: 1,
    topRiskStoreId: 'central',
    totalOpenIssues: 5,
    yellowRiskStoreCount: 0,
  },
};

const ownerReplenishmentReport: OwnerReplenishmentReport = {
  decisions: [{
    appliedRules: ['Mantener minimo 10 unidades'],
    availableStock: 0,
    blockedReasons: [],
    cashCommitment: 180,
    marginRate: 0.35,
    minStockTarget: 10,
    productId: 'prd-1',
    productName: 'Aceite',
    recommendation: 'Compra sugerida dentro de reglas del dueno.',
    status: 'approved',
    suggestedQuantity: 12,
    supplierName: 'Proveedor Norte',
  }],
  generatedAt: now.toISOString(),
  rules: [],
  summary: {
    approvedCount: 1,
    blockedCashCommitment: 0,
    blockedCount: 0,
    cashCommitment: 180,
    reviewCount: 0,
    ruleCount: 1,
    suggestedQuantity: 12,
  },
};

test('cash priority protects liquidity before general sales work', () => {
  const report = buildCashPriorityReport({
    now,
    orders,
    pendingDecisionCenterReport,
    projectedCashFlowReport,
    storeRiskMapReport,
  });

  assert.equal(report.summary.criticalCount >= 2, true);
  assert.equal(report.summary.collectibleCashAmount >= 400, true);
  assert.equal(report.summary.spendToApproveAmount, 180);
  assert.match(report.summary.topCashActionId ?? '', /cash-/);
});

test('predictive alerts warn about stock cash delivery pricing and store risk', () => {
  const report = buildPredictiveAlertReport({
    now,
    projectedCashFlowReport,
    stockoutPredictionReport,
    storeRiskMapReport,
  });

  assert.equal(report.summary.criticalCount >= 3, true);
  assert.equal(report.summary.stockoutCount, 1);
  assert.equal(report.summary.projectedCashRiskCount, 1);
  assert.equal(report.summary.storeRiskCount, 1);
  assert.equal(report.summary.earliestPredictedAt, '2026-05-30');
});

test('guided close and replenishment drafts turn reports into action flows', () => {
  const cashClosurePreview: CashClosure = {
    businessDate: '2026-05-30',
    closedAt: now.toISOString(),
    countedTotal: 360,
    difference: -30,
    expectedTotal: 390,
    expenseTotal: 20,
    id: 'cash-2026-05-30',
    notes: '',
    payments: [],
  };
  const compliance: ActionComplianceReport = {
    generatedAt: now.toISOString(),
    lines: [],
    summary: {
      auditedCount: 0,
      blockedCount: 1,
      compliantCount: 0,
      localExecutionCount: 0,
      missingApprovalCount: 1,
      missingReasonCount: 0,
      needsReviewCount: 1,
      roleViolationCount: 0,
      totalActions: 2,
    },
  };
  const closeReport = buildGuidedDayCloseReport({
    actionComplianceReport: compliance,
    cashClosurePreview,
    now,
    orders,
    outboxEntries: [],
    paymentReconciliationReport,
    pendingDecisionCenterReport,
    stockoutPredictionReport,
  });
  const replenishmentReport = buildAutoReplenishmentDraftReport({
    now,
    ownerReplenishmentReport,
    projectedCashFlowReport,
  });

  assert.equal(closeReport.summary.readyToClose, false);
  assert.equal(closeReport.summary.blockedCount >= 4, true);
  assert.equal(replenishmentReport.summary.canExecuteToday, false);
  assert.equal(replenishmentReport.summary.reviewDraftCount, 1);
});

test('owner copilot returns the top five daily actions and snapshots them', () => {
  const todayActionCenterReport: TodayActionCenterReport = {
    actions: [{
      actionLabel: 'Revisar pago',
      detail: 'ord-ready · Yape · comprobante observado.',
      domain: 'payments',
      entityId: 'ord-ready',
      entityName: 'Rosa',
      id: 'payment-ord-ready',
      impactAmount: 320,
      priority: 'critical',
      score: 130,
      targetTab: 'orders',
      title: 'Pago observado',
    }],
    generatedAt: now.toISOString(),
    summary: {
      actionCount: 1,
      criticalCount: 1,
      customerActionCount: 0,
      estimatedCashImpact: 320,
      expiryActionCount: 0,
      highCount: 0,
      orderActionCount: 0,
      paymentActionCount: 1,
      purchaseActionCount: 0,
      stockActionCount: 0,
    },
  };
  const ownerDailyAssistantReport: OwnerDailyAssistantReport = {
    generatedAt: now.toISOString(),
    headline: 'Hay decisiones criticas para tomar ahora.',
    metrics: [],
    nextDecision: {
      actionLabel: 'Revisar pago',
      detail: 'ord-ready debe validarse antes de entrega.',
      entityId: 'ord-ready',
      searchTerm: 'ord-ready',
      targetTab: 'orders',
      title: 'Pago observado',
    },
    riskTone: 'red',
    summaryLines: [],
  };
  const cashReport = buildCashPriorityReport({
    now,
    orders,
    pendingDecisionCenterReport,
    projectedCashFlowReport,
    storeRiskMapReport,
  });
  const predictiveReport = buildPredictiveAlertReport({
    now,
    projectedCashFlowReport,
    stockoutPredictionReport,
    storeRiskMapReport,
  });
  const replenishmentReport = buildAutoReplenishmentDraftReport({
    now,
    ownerReplenishmentReport,
    projectedCashFlowReport,
  });
  const copilot = buildOwnerCopilotReport({
    autoReplenishmentDraftReport: replenishmentReport,
    cashPriorityReport: cashReport,
    limit: 5,
    now,
    ownerDailyAssistantReport,
    pendingDecisionCenterReport,
    predictiveAlertReport: predictiveReport,
    todayActionCenterReport,
  });
  const snapshot = createOwnerCopilotSnapshot({
    kind: 'owner_copilot',
    report: copilot,
    storeId: 'Central',
  });

  assert.equal(copilot.actions.length, 5);
  assert.equal(copilot.summary.riskTone, 'red');
  assert.equal(copilot.summary.criticalCount >= 1, true);
  assert.equal(snapshot.storeId, 'central');
  assert.equal(snapshot.items.length, 5);
  assert.match(snapshot.id, /^owner-copilot-owner_copilot-central-/);
});
