import assert from 'node:assert/strict';
import test from 'node:test';

import type {
  CashClosure,
  InventoryBatchExpiryReport,
  LossShrinkageReport,
  OperationalTasksReport,
  OperationsCommandCenter,
  OwnerReplenishmentReport,
  PaymentReconciliationReport,
  PricingGuardReport,
  PromotionMarginGuardReport,
  ReturnsRefundsReport,
  StockoutPredictionReport,
} from '../packages/shared/src/admin';
import { buildBusinessHealthScoreReport } from '../packages/shared/src/utils/businessHealthScore';
import { buildDailyEmergencyModeReport } from '../packages/shared/src/utils/dailyEmergencyMode';
import { buildPendingDecisionCenterReport } from '../packages/shared/src/utils/pendingDecisionCenter';

const now = new Date('2026-05-29T10:00:00.000Z');

const cashClosurePreview: CashClosure = {
  businessDate: '2026-05-29',
  closedAt: now.toISOString(),
  closedBy: 'caja@mayda.local',
  countedTotal: 75,
  difference: -25,
  differenceReason: 'Falta validar efectivo de reparto.',
  expectedTotal: 100,
  id: 'cash-today',
  notes: '',
  payments: [{ countedTotal: 75, difference: -25, expectedTotal: 100, method: 'Efectivo' }],
};

const paymentReconciliationReport: PaymentReconciliationReport = {
  dailySummaries: [],
  duplicateOperationCount: 1,
  duplicateProofCount: 0,
  issueCount: 1,
  issues: [
    {
      detail: 'Operacion Yape duplicada entre dos pedidos.',
      id: 'pay-issue-1',
      method: 'Yape',
      orderId: 'MYD-100',
      recommendedStatus: 'review_required',
      relatedOrderIds: ['MYD-101'],
      severity: 'high',
      title: 'Pago duplicado',
      type: 'duplicate_operation_number',
    },
  ],
  issuesByOrderId: {},
  needsReviewCount: 1,
  pendingDigitalAmount: 48,
  reviewedAmount: 0,
};

const stockoutPredictionReport: StockoutPredictionReport = {
  generatedAt: now.toISOString(),
  lines: [
    {
      actionLabel: 'Comprar hoy',
      availableStock: 1,
      daysLabel: 'se acaba manana',
      detail: 'Aceite: se acaba manana con 1 disponibles.',
      productId: 'prd-aceite',
      productName: 'Aceite',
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

const operationsCommandCenter: OperationsCommandCenter = {
  generatedAt: now.toISOString(),
  overallTone: 'red',
  signals: [
    {
      actionLabel: 'Ver pedidos',
      count: 3,
      detail: 'MYD-100, MYD-101 requieren atencion.',
      id: 'delayed-orders',
      kind: 'delayed_orders',
      meta: '3 atrasados',
      title: 'Pedidos atrasados',
      tone: 'red',
    },
  ],
  storeAlerts: [],
  summary: {
    activeCourierCount: 0,
    cashDifference: -25,
    criticalStockCount: 1,
    delayedOrderCount: 3,
    openIssueCount: 6,
    pendingPaymentCount: 2,
    storeAlertCount: 0,
    syncIssueCount: 0,
  },
};

const operationalTasksReport: OperationalTasksReport = {
  generatedAt: now.toISOString(),
  responsibleSummary: [],
  summary: {
    assignedCount: 2,
    blockedCount: 0,
    criticalCount: 1,
    evidenceRequiredCount: 2,
    highPriorityCount: 1,
    openCount: 2,
    overdueCount: 0,
    taskCount: 2,
    unassignedCount: 0,
  },
  tasks: [
    {
      actionLabel: 'Revisar caja',
      assignedRole: 'cashier',
      assignedTo: 'caja@mayda.local',
      closeChecklist: ['Recontar caja'],
      createdAt: now.toISOString(),
      detail: 'Caja con diferencia.',
      domain: 'cash',
      dueAt: '2026-05-29T12:00:00.000Z',
      evidence: [],
      id: 'cash-task',
      priority: 'critical',
      sourceId: '2026-05-29',
      status: 'in_progress',
      title: 'Diferencia de caja',
    },
  ],
};

const pricingGuardReport: PricingGuardReport = {
  lines: [
    {
      cost: 8,
      costTrend: 'up',
      marginRate: 0.11,
      maximumSafeDiscountAmount: 0,
      maximumSafeDiscountRate: 0,
      minAllowedPrice: 11,
      productId: 'prd-aceite',
      productName: 'Aceite',
      profit: 1,
      reasons: ['Margen menor al minimo 25%.'],
      sellAtLossRisk: false,
      status: 'blocked',
      suggestedPrice: 12,
      supplierTrendAmount: 1,
      supplierTrendRate: 0.12,
      unitPrice: 9,
    },
  ],
  summary: {
    averageMarginRate: 0.11,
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

const inventoryBatchExpiryReport: InventoryBatchExpiryReport = {
  batches: [
    {
      batchCode: 'L-001',
      cashTied: 36,
      daysToExpire: -1,
      expirationDate: '2026-05-28',
      fefoPriority: 1,
      id: 'batch-1',
      productId: 'prd-aceite',
      productName: 'Aceite',
      receivedAt: '2026-05-01T10:00:00.000Z',
      receivedQuantity: 12,
      recommendation: 'Bloquear venta de Aceite y registrar merma o devolucion.',
      remainingQuantity: 4,
      risk: 'red',
      status: 'blocked',
      supplierName: 'Proveedor Norte',
      unitCost: 9,
    },
  ],
  generatedAt: now.toISOString(),
  summary: {
    batchCount: 1,
    cashAtRisk: 36,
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
      action: 'Registrar merma y evidencia.',
      amount: 36,
      evidence: 'Lote vencido.',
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
    stockLossAmount: 36,
    totalLossAmount: 36,
    topRootCause: 'Producto vencido.',
  },
};

test('daily emergency mode tells the owner what to do first', () => {
  const report = buildDailyEmergencyModeReport({
    cashClosurePreview,
    delayedDeliveryCount: 1,
    now,
    operationsCommandCenter,
    operationalTasksReport,
    paymentReconciliationReport,
    readyDeliveryCount: 2,
    stockoutPredictionReport,
  });

  assert.equal(report.active, true);
  assert.equal(report.overallTone, 'red');
  assert.equal(report.firstAction.domain, 'cash');
  assert.equal(report.summary.paymentIssueCount, 2);
  assert.equal(report.actions.some((action) => action.domain === 'delivery'), true);
});

test('business health score combines sales margin cash claims stock expiry delivery and payments', () => {
  const report = buildBusinessHealthScoreReport({
    cashCloseStats: {
      netExpectedTotal: 100,
      paidTotal: 75,
      pendingCashTotal: 25,
    },
    cashClosurePreview,
    claimOpenCount: 2,
    dashboardStats: {
      activeOrders: 4,
      ordersToday: 2,
      salesToday: 100,
    },
    delayedOrderCount: 3,
    inventoryBatchExpiryReport,
    lossShrinkageReport,
    now,
    paymentReconciliationReport,
    pricingGuardReport,
    readyDeliveryCount: 2,
    stockoutPredictionReport,
  });

  assert.equal(report.score < 80, true);
  assert.equal(report.summary.criticalSignalCount >= 2, true);
  assert.equal(report.signals.some((signal) => signal.key === 'margin' && signal.tone === 'red'), true);
  assert.equal(report.signals.length, 8);
});

test('pending decision center consolidates owner approvals and blocked actions', () => {
  const ownerReplenishmentReport: OwnerReplenishmentReport = {
    decisions: [
      {
        appliedRules: ['Mantener minimo 10 unidades'],
        availableStock: 1,
        blockedReasons: [],
        cashCommitment: 108,
        marginRate: 0.3,
        minStockTarget: 10,
        productId: 'prd-aceite',
        productName: 'Aceite',
        recommendation: 'Compra sugerida dentro de reglas del dueno.',
        status: 'approved',
        suggestedQuantity: 12,
        supplierName: 'Proveedor Norte',
      },
    ],
    generatedAt: now.toISOString(),
    rules: [],
    summary: {
      approvedCount: 1,
      blockedCashCommitment: 0,
      blockedCount: 0,
      cashCommitment: 108,
      reviewCount: 0,
      ruleCount: 1,
      suggestedQuantity: 12,
    },
  };
  const promotionMarginGuardReport: PromotionMarginGuardReport = {
    blocksPromotionChanges: true,
    lines: [
      {
        cost: 20,
        costTrend: 'flat',
        id: 'combo-1',
        label: 'Combo ahorro',
        marginRate: 0.05,
        maximumSafeDiscountAmount: 0,
        minAllowedPrice: 25,
        reason: 'El combo queda bajo el margen minimo 25%.',
        sellAtLossRisk: false,
        status: 'blocked',
        suggestedPrice: 26,
        type: 'combo',
        unitPrice: 21,
      },
    ],
    summary: {
      activeComboCount: 1,
      blockedCount: 1,
      couponRisk: false,
      minMarginRate: 0.25,
      offerProductCount: 0,
      reviewCount: 0,
    },
  };
  const returnsRefundsReport: ReturnsRefundsReport = {
    generatedAt: now.toISOString(),
    lines: [
      {
        approvalRequired: true,
        auditCount: 0,
        cashLinked: true,
        claimId: 'claim-1',
        customerName: 'Cliente',
        customerPhone: '999999999',
        evidenceStatus: 'missing',
        nextAction: 'Solicitar aprobacion del dueno con motivo y evidencia.',
        orderId: 'MYD-100',
        paymentAction: 'Conciliar pago original y preparar reembolso aprobado.',
        paymentProofStatus: 'observed',
        reason: 'payment_issue',
        reasonLabel: 'Problema de pago',
        refundAmount: 48,
        resolutionType: 'refund',
        risk: 'high',
        status: 'open',
        statusLabel: 'Abierto',
        stockAction: 'Sin movimiento de stock requerido.',
      },
    ],
    summary: {
      approvalRequiredCount: 1,
      cashLinkedCount: 1,
      couponCount: 0,
      missingEvidenceCount: 1,
      openCount: 1,
      refundExposure: 48,
      refundReviewCount: 1,
      replacementCount: 0,
      stockActionCount: 0,
      totalCases: 1,
    },
  };

  const report = buildPendingDecisionCenterReport({
    inventoryBatchExpiryReport,
    lossShrinkageReport,
    now,
    ownerReplenishmentReport,
    paymentReconciliationReport,
    pricingGuardReport,
    promotionMarginGuardReport,
    returnsRefundsReport,
  });

  assert.equal(report.summary.decisionCount >= 6, true);
  assert.equal(report.summary.approvalRequiredCount >= 2, true);
  assert.equal(report.summary.blockedCount >= 3, true);
  assert.equal(report.decisions.some((decision) => decision.domain === 'purchase'), true);
  assert.equal(report.decisions.some((decision) => decision.domain === 'return'), true);
  assert.equal(report.decisions.some((decision) => decision.domain === 'batch'), true);
});
