import type { AdminOrder } from '../services/adminOrderService';
import type { CashClosure } from '../services/cashCloseService';
import type { AdminTab } from './adminPermissions';
import type { BusinessHealthScoreReport, BusinessHealthTone } from './businessHealthScore';
import type { ActionComplianceReport } from './actionCompliance';
import type { DynamicPricingReport, OrderRiskScoreReport } from './adminOptimizationEngine';
import { normalizeStoreId } from './multiStore';
import type { OutboxEntry } from './outbox';
import type { OwnerDailyAssistantReport, OwnerDailyAssistantTone } from './ownerDailyAssistant';
import type { OwnerReplenishmentDecision, OwnerReplenishmentReport } from './ownerReplenishmentRules';
import type { PaymentReconciliationReport } from './paymentReconciliation';
import type { PendingDecisionCenterReport, PendingOwnerDecisionLine } from './pendingDecisionCenter';
import type { ProjectedCashFlowReport } from './projectedCashFlow';
import type { StockoutPredictionReport } from './stockoutPrediction';
import type { StoreRiskMapReport } from './storeRiskMap';
import type { TodayActionCenterReport, TodayActionLine } from './todayActionCenter';

export type OwnerCopilotTone = 'green' | 'red' | 'yellow';
export type OwnerCopilotPriority = 'critical' | 'high' | 'low' | 'medium';
export type OwnerCopilotActionDomain =
  | 'cash'
  | 'close_day'
  | 'compliance'
  | 'customers'
  | 'orders'
  | 'payments'
  | 'promotions'
  | 'purchases'
  | 'stock'
  | 'stores'
  | 'sync';

export type OwnerCopilotAction = {
  actionLabel: string;
  detail: string;
  domain: OwnerCopilotActionDomain;
  entityId?: string;
  explanation: string;
  id: string;
  impactAmount: number;
  priority: OwnerCopilotPriority;
  score: number;
  searchTerm?: string;
  targetTab: AdminTab;
  title: string;
  tone: OwnerCopilotTone;
};

export type OwnerCopilotReport = {
  actions: OwnerCopilotAction[];
  generatedAt: string;
  headline: string;
  summary: {
    actionCount: number;
    cashProtectedAmount: number;
    criticalCount: number;
    estimatedImpactAmount: number;
    ownerDecisionCount: number;
    predictiveAlertCount: number;
    riskTone: OwnerCopilotTone;
    topDomain?: OwnerCopilotActionDomain;
  };
};

export type CashPrioritySource =
  | 'cash_forecast'
  | 'order_collection'
  | 'payment_review'
  | 'purchase_commitment'
  | 'refund_or_loss'
  | 'store_risk';
export type CashPriorityDirection = 'avoid_loss' | 'collect' | 'protect' | 'spend';

export type CashPriorityLine = {
  actionLabel: string;
  cashDirection: CashPriorityDirection;
  cashImpact: number;
  detail: string;
  entityId?: string;
  id: string;
  priority: OwnerCopilotPriority;
  score: number;
  searchTerm?: string;
  source: CashPrioritySource;
  targetTab: AdminTab;
  title: string;
  tone: OwnerCopilotTone;
};

export type CashPriorityReport = {
  generatedAt: string;
  lines: CashPriorityLine[];
  summary: {
    cashAtRiskAmount: number;
    collectibleCashAmount: number;
    criticalCount: number;
    lineCount: number;
    protectedCashAmount: number;
    spendToApproveAmount: number;
    topCashActionId?: string;
  };
};

export type PredictiveAlertKind =
  | 'cash_drop'
  | 'delivery_delay'
  | 'margin_or_pricing'
  | 'stockout'
  | 'store_risk';

export type PredictiveAlertLine = {
  actionLabel: string;
  detail: string;
  entityId?: string;
  id: string;
  impactAmount: number;
  kind: PredictiveAlertKind;
  predictedAt?: string;
  probability: number;
  priority: OwnerCopilotPriority;
  score: number;
  searchTerm?: string;
  targetTab: AdminTab;
  title: string;
  tone: OwnerCopilotTone;
};

export type PredictiveAlertReport = {
  generatedAt: string;
  lines: PredictiveAlertLine[];
  summary: {
    criticalCount: number;
    earliestPredictedAt?: string;
    lineCount: number;
    projectedCashRiskCount: number;
    stockoutCount: number;
    storeRiskCount: number;
    totalImpactAmount: number;
  };
};

export type GuidedDayCloseStepStatus = 'blocked' | 'done' | 'ready' | 'review';

export type GuidedDayCloseStep = {
  actionLabel: string;
  detail: string;
  id: string;
  order: number;
  status: GuidedDayCloseStepStatus;
  targetTab: AdminTab;
  title: string;
  tone: OwnerCopilotTone;
};

export type GuidedDayCloseReport = {
  generatedAt: string;
  steps: GuidedDayCloseStep[];
  summary: {
    blockedCount: number;
    doneCount: number;
    readyToClose: boolean;
    reviewCount: number;
    stepCount: number;
  };
};

export type AutoReplenishmentDraftStatus = 'blocked' | 'needs_review' | 'ready';

export type AutoReplenishmentDraft = {
  actionLabel: string;
  cashCommitment: number;
  detail: string;
  id: string;
  priority: OwnerCopilotPriority;
  productId: string;
  productName: string;
  reason: string;
  status: AutoReplenishmentDraftStatus;
  suggestedQuantity: number;
  supplierName: string;
  targetTab: AdminTab;
  title: string;
  tone: OwnerCopilotTone;
};

export type AutoReplenishmentDraftReport = {
  drafts: AutoReplenishmentDraft[];
  generatedAt: string;
  summary: {
    blockedDraftCount: number;
    canExecuteToday: boolean;
    readyDraftCount: number;
    reviewDraftCount: number;
    totalCashCommitment: number;
    totalDrafts: number;
    totalSuggestedQuantity: number;
  };
};

export type OwnerCopilotSnapshotKind =
  | 'auto_replenishment'
  | 'cash_priority'
  | 'compliance_control'
  | 'guided_day_close'
  | 'owner_copilot'
  | 'pending_decisions'
  | 'predictive_alerts'
  | 'store_risk_map';

export type OwnerCopilotSnapshot = {
  generatedAt: string;
  id: string;
  items: unknown[];
  kind: OwnerCopilotSnapshotKind;
  metadata: Record<string, unknown>;
  storeId: string;
  summary: Record<string, unknown>;
};

const priorityRank: Record<OwnerCopilotPriority, number> = {
  critical: 4,
  high: 3,
  medium: 2,
  low: 1,
};

const toneRank: Record<OwnerCopilotTone, number> = {
  red: 3,
  yellow: 2,
  green: 1,
};

const roundMoney = (value: number) => Math.round(value * 100) / 100;

const toTone = (tone?: OwnerDailyAssistantTone | BusinessHealthTone | 'critical' | 'warning' | 'high' | 'medium' | 'low') => {
  if (tone === 'red' || tone === 'critical' || tone === 'high') {
    return 'red' as OwnerCopilotTone;
  }

  if (tone === 'yellow' || tone === 'warning' || tone === 'medium') {
    return 'yellow' as OwnerCopilotTone;
  }

  return 'green' as OwnerCopilotTone;
};

const priorityFromTone = (tone: OwnerCopilotTone, fallback: OwnerCopilotPriority = 'medium'): OwnerCopilotPriority =>
  tone === 'red' ? 'critical' : tone === 'yellow' ? 'high' : fallback;

const compareByPriority = <Item extends { impactAmount?: number; priority: OwnerCopilotPriority; score?: number; title: string; tone?: OwnerCopilotTone }>(
  first: Item,
  second: Item,
) =>
  priorityRank[second.priority] - priorityRank[first.priority] ||
  toneRank[second.tone ?? 'green'] - toneRank[first.tone ?? 'green'] ||
  (second.score ?? 0) - (first.score ?? 0) ||
  (second.impactAmount ?? 0) - (first.impactAmount ?? 0) ||
  first.title.localeCompare(second.title);

const getReportTime = (...reports: Array<{ generatedAt?: string } | undefined>) =>
  reports.find((report) => report?.generatedAt)?.generatedAt ?? new Date().toISOString();

const sanitizeId = (value: string) => value.replace(/[^0-9a-zA-Z-]+/g, '-').replace(/-+/g, '-').toLowerCase();

const toPredictedDate = (now: Date, days: number | null) => {
  if (days === null) {
    return undefined;
  }

  return new Date(now.getTime() + Math.max(0, days) * 24 * 60 * 60 * 1000).toISOString();
};

const activeOrderStatuses = new Set<AdminOrder['status']>(['pending', 'confirmed', 'ready']);

const getPaymentIssueImpact = (
  issueOrderId: string,
  ordersById: Map<string, AdminOrder>,
) => Math.max(0, ordersById.get(issueOrderId)?.total ?? 0);

const actionFromTodayAction = (action: TodayActionLine): OwnerCopilotAction => ({
  actionLabel: action.actionLabel,
  detail: action.detail,
  domain: action.domain === 'expiry' ? 'stock' : action.domain,
  entityId: action.entityId,
  explanation: `Prioridad diaria detectada por el centro de acciones: ${action.title}.`,
  id: `today-${action.id}`,
  impactAmount: roundMoney(action.impactAmount),
  priority: action.priority,
  score: action.score,
  searchTerm: action.entityName ?? action.entityId,
  targetTab: action.targetTab,
  title: action.title,
  tone: action.priority === 'critical' ? 'red' : action.priority === 'high' ? 'yellow' : 'green',
});

const actionFromPendingDecision = (decision: PendingOwnerDecisionLine): OwnerCopilotAction => ({
  actionLabel: decision.actionLabel,
  detail: decision.detail,
  domain:
    decision.domain === 'payment'
      ? 'payments'
      : decision.domain === 'purchase'
        ? 'purchases'
        : decision.domain === 'discount'
          ? 'promotions'
          : decision.domain === 'batch' || decision.domain === 'loss'
            ? 'stock'
            : 'orders',
  explanation: `Decision pendiente del dueno con tono ${decision.tone}: resolverla reduce riesgo operativo.`,
  id: `pending-${decision.id}`,
  impactAmount: roundMoney(decision.impactAmount),
  priority: decision.tone === 'red' || decision.status === 'blocked' ? 'critical' : 'high',
  score: decision.tone === 'red' ? 120 : 90,
  searchTerm: decision.searchTerm,
  targetTab: decision.targetTab,
  title: decision.title,
  tone: decision.tone,
});

const getHeadline = ({
  businessHealthScoreReport,
  ownerDailyAssistantReport,
  riskTone,
}: {
  businessHealthScoreReport?: BusinessHealthScoreReport;
  ownerDailyAssistantReport?: OwnerDailyAssistantReport;
  riskTone: OwnerCopilotTone;
}) => {
  if (ownerDailyAssistantReport?.headline) {
    return ownerDailyAssistantReport.headline;
  }

  if (businessHealthScoreReport?.headline) {
    return businessHealthScoreReport.headline;
  }

  return riskTone === 'red'
    ? 'Hoy hay decisiones criticas para proteger caja y operacion.'
    : riskTone === 'yellow'
      ? 'Hoy conviene priorizar revisiones antes de escalar la operacion.'
      : 'Hoy la operacion esta estable; enfocate en mantener ritmo y margen.';
};

export const buildCashPriorityReport = ({
  now = new Date(),
  orders = [],
  pendingDecisionCenterReport,
  projectedCashFlowReport,
  storeRiskMapReport,
}: {
  now?: Date;
  orders?: AdminOrder[];
  pendingDecisionCenterReport?: PendingDecisionCenterReport;
  projectedCashFlowReport?: ProjectedCashFlowReport;
  storeRiskMapReport?: StoreRiskMapReport;
}): CashPriorityReport => {
  const ordersById = new Map(orders.map((order) => [order.id, order]));
  const lines: CashPriorityLine[] = [];

  orders
    .filter((order) => order.status !== 'cancelled')
    .filter((order) =>
      order.paymentStatus !== 'verified' ||
      (order.paymentMethod === 'Efectivo' && order.status !== 'delivered'),
    )
    .slice(0, 30)
    .forEach((order) => {
      const priority: OwnerCopilotPriority =
        order.status === 'ready' || order.total >= 300 ? 'critical' : order.paymentStatus === 'review_required' ? 'high' : 'medium';

      lines.push({
        actionLabel: order.paymentStatus === 'review_required' ? 'Validar pago' : 'Asegurar cobro',
        cashDirection: 'collect',
        cashImpact: roundMoney(order.total),
        detail: `${order.id} · ${order.customerName} · ${order.paymentMethod} · S/ ${order.total.toFixed(2)}`,
        entityId: order.id,
        id: `cash-order-${order.id}`,
        priority,
        score: priority === 'critical' ? 120 + order.total / 10 : 70 + order.total / 10,
        searchTerm: order.customerName,
        source: order.paymentStatus === 'review_required' ? 'payment_review' : 'order_collection',
        targetTab: 'orders',
        title: order.paymentStatus === 'review_required' ? 'Cobro con pago observado' : 'Cobro por asegurar',
        tone: priority === 'critical' ? 'red' : 'yellow',
      });
    });

  pendingDecisionCenterReport?.decisions
    .filter((decision) => decision.impactAmount > 0)
    .slice(0, 30)
    .forEach((decision) => {
      const source: CashPrioritySource =
        decision.domain === 'purchase'
          ? 'purchase_commitment'
          : decision.domain === 'payment'
            ? 'payment_review'
            : 'refund_or_loss';
      const cashDirection: CashPriorityDirection =
        decision.domain === 'purchase'
          ? 'spend'
          : decision.domain === 'payment'
            ? 'collect'
            : 'avoid_loss';

      lines.push({
        actionLabel: decision.actionLabel,
        cashDirection,
        cashImpact: roundMoney(decision.impactAmount),
        detail: decision.detail,
        id: `cash-pending-${decision.id}`,
        priority: decision.tone === 'red' ? 'critical' : 'high',
        score: decision.tone === 'red' ? 110 + decision.impactAmount / 10 : 85 + decision.impactAmount / 10,
        searchTerm: decision.searchTerm,
        source,
        targetTab: decision.targetTab,
        title: decision.title,
        tone: decision.tone,
      });
    });

  const firstRiskyCashDay = projectedCashFlowReport?.lines.find((line) => line.risk !== 'green');

  if (firstRiskyCashDay) {
    const cashGap = Math.abs(Math.min(0, firstRiskyCashDay.safetyGap));

    lines.push({
      actionLabel: firstRiskyCashDay.risk === 'red' ? 'Congelar compras no criticas' : 'Revisar compras',
      cashDirection: 'protect',
      cashImpact: roundMoney(projectedCashFlowReport?.summary.committedCashAmount ?? cashGap),
      detail: `${firstRiskyCashDay.dateKey}: caja proyectada S/ ${firstRiskyCashDay.runningCash.toFixed(2)} y brecha S/ ${firstRiskyCashDay.safetyGap.toFixed(2)}.`,
      id: `cash-forecast-${firstRiskyCashDay.dateKey}`,
      priority: firstRiskyCashDay.risk === 'red' ? 'critical' : 'high',
      score: firstRiskyCashDay.risk === 'red' ? 125 : 95,
      source: 'cash_forecast',
      targetTab: 'finance',
      title: 'Caja futura en riesgo',
      tone: firstRiskyCashDay.risk,
    });
  }

  const topStoreRisk = storeRiskMapReport?.stores.find((store) => store.tone !== 'green');

  if (topStoreRisk) {
    lines.push({
      actionLabel: 'Priorizar sucursal',
      cashDirection: 'protect',
      cashImpact: roundMoney(Math.max(0, topStoreRisk.revenue)),
      detail: `${topStoreRisk.storeId}: riesgo ${topStoreRisk.riskScore}, foco ${topStoreRisk.topRisk}.`,
      entityId: topStoreRisk.storeId,
      id: `cash-store-${topStoreRisk.storeId}`,
      priority: topStoreRisk.tone === 'red' ? 'critical' : 'high',
      score: topStoreRisk.riskScore,
      source: 'store_risk',
      targetTab: 'dashboard',
      title: 'Caja por tienda en riesgo',
      tone: topStoreRisk.tone,
    });
  }

  const sortedLines = lines
    .map((line) => ({
      ...line,
      cashImpact: roundMoney(Math.max(0, line.cashImpact || getPaymentIssueImpact(line.entityId ?? '', ordersById))),
    }))
    .sort(compareByPriority)
    .slice(0, 80);

  return {
    generatedAt: now.toISOString(),
    lines: sortedLines,
    summary: {
      cashAtRiskAmount: roundMoney(sortedLines.filter((line) => line.cashDirection === 'avoid_loss').reduce((total, line) => total + line.cashImpact, 0)),
      collectibleCashAmount: roundMoney(sortedLines.filter((line) => line.cashDirection === 'collect').reduce((total, line) => total + line.cashImpact, 0)),
      criticalCount: sortedLines.filter((line) => line.priority === 'critical').length,
      lineCount: sortedLines.length,
      protectedCashAmount: roundMoney(sortedLines.filter((line) => line.cashDirection === 'protect').reduce((total, line) => total + line.cashImpact, 0)),
      spendToApproveAmount: roundMoney(sortedLines.filter((line) => line.cashDirection === 'spend').reduce((total, line) => total + line.cashImpact, 0)),
      topCashActionId: sortedLines[0]?.id,
    },
  };
};

export const buildPredictiveAlertReport = ({
  dynamicPricingReport,
  now = new Date(),
  orderRiskScoreReport,
  projectedCashFlowReport,
  stockoutPredictionReport,
  storeRiskMapReport,
}: {
  dynamicPricingReport?: DynamicPricingReport;
  now?: Date;
  orderRiskScoreReport?: OrderRiskScoreReport;
  projectedCashFlowReport?: ProjectedCashFlowReport;
  stockoutPredictionReport?: StockoutPredictionReport;
  storeRiskMapReport?: StoreRiskMapReport;
}): PredictiveAlertReport => {
  const lines: PredictiveAlertLine[] = [];

  stockoutPredictionReport?.lines.slice(0, 20).forEach((line) => {
    const tone = toTone(line.risk);

    lines.push({
      actionLabel: line.actionLabel,
      detail: line.detail,
      entityId: line.productId,
      id: `predictive-stockout-${line.productId}`,
      impactAmount: 0,
      kind: 'stockout',
      predictedAt: toPredictedDate(now, line.predictedStockoutDays),
      probability: line.risk === 'critical' ? 0.9 : 0.65,
      priority: priorityFromTone(tone),
      score: line.risk === 'critical' ? 120 : 85,
      searchTerm: line.productName,
      targetTab: 'purchases',
      title: 'Quiebre de stock probable',
      tone,
    });
  });

  projectedCashFlowReport?.lines
    .filter((line) => line.risk !== 'green')
    .slice(0, 10)
    .forEach((line) => {
      lines.push({
        actionLabel: line.risk === 'red' ? 'Proteger caja' : 'Ajustar caja',
        detail: `${line.dateKey}: caja S/ ${line.runningCash.toFixed(2)}, ventas esperadas S/ ${line.expectedSales.toFixed(2)} y pagos S/ ${line.supplierPayablesDue.toFixed(2)}.`,
        id: `predictive-cash-${line.dateKey}`,
        impactAmount: roundMoney(Math.abs(Math.min(0, line.safetyGap))),
        kind: 'cash_drop',
        predictedAt: line.dateKey,
        probability: line.risk === 'red' ? 0.88 : 0.6,
        priority: line.risk === 'red' ? 'critical' : 'high',
        score: line.risk === 'red' ? 118 : 88,
        targetTab: 'finance',
        title: 'Caja puede bajar del colchon',
        tone: line.risk,
      });
    });

  orderRiskScoreReport?.lines
    .filter((line) => line.risk !== 'green' && (line.deliveryRisk.score >= 20 || line.statusRisk.score >= 20))
    .slice(0, 10)
    .forEach((line) => {
      lines.push({
        actionLabel: 'Revisar antes de despacho',
        detail: `${line.orderId}: ${line.deliveryRisk.detail}. ${line.statusRisk.detail}.`,
        entityId: line.orderId,
        id: `predictive-delivery-${line.orderId}`,
        impactAmount: roundMoney(line.total),
        kind: 'delivery_delay',
        probability: line.risk === 'red' ? 0.82 : 0.58,
        priority: line.risk === 'red' ? 'critical' : 'high',
        score: line.score,
        searchTerm: line.customerName,
        targetTab: 'orders',
        title: 'Pedido puede atrasarse o perderse',
        tone: line.risk,
      });
    });

  dynamicPricingReport?.lines
    .filter((line) => line.risk !== 'green')
    .slice(0, 10)
    .forEach((line) => {
      const priceImpact = Math.abs(line.suggestedPrice - line.currentPrice) * Math.max(1, line.expectedDemandUnits);

      lines.push({
        actionLabel: line.action === 'protect_margin' ? 'Proteger margen' : 'Revisar precio',
        detail: `${line.productName}: ${line.reasons[0] ?? 'precio requiere revision'}; sugerido S/ ${line.suggestedPrice.toFixed(2)}.`,
        entityId: line.productId,
        id: `predictive-margin-${line.productId}`,
        impactAmount: roundMoney(priceImpact),
        kind: 'margin_or_pricing',
        probability: line.risk === 'red' ? 0.75 : 0.55,
        priority: line.risk === 'red' ? 'critical' : 'high',
        score: line.risk === 'red' ? 100 : 75,
        searchTerm: line.productName,
        targetTab: 'products',
        title: 'Precio puede danar margen',
        tone: line.risk,
      });
    });

  storeRiskMapReport?.stores
    .filter((store) => store.tone !== 'green')
    .slice(0, 10)
    .forEach((store) => {
      lines.push({
        actionLabel: 'Atender tienda',
        detail: `${store.storeId}: foco ${store.topRisk}, ${store.paymentIssueCount} pago(s), ${store.stockRiskCount} stock critico(s), ${store.syncIssueCount} sync.`,
        entityId: store.storeId,
        id: `predictive-store-${store.storeId}`,
        impactAmount: roundMoney(Math.max(0, store.revenue)),
        kind: 'store_risk',
        probability: store.tone === 'red' ? 0.84 : 0.58,
        priority: store.tone === 'red' ? 'critical' : 'high',
        score: store.riskScore,
        targetTab: 'dashboard',
        title: 'Tienda puede requerir intervencion',
        tone: store.tone,
      });
    });

  const sortedLines = lines.sort(compareByPriority).slice(0, 80);
  const earliestPredictedAt = sortedLines
    .map((line) => line.predictedAt)
    .filter((value): value is string => Boolean(value))
    .sort()[0];

  return {
    generatedAt: now.toISOString(),
    lines: sortedLines,
    summary: {
      criticalCount: sortedLines.filter((line) => line.priority === 'critical').length,
      earliestPredictedAt,
      lineCount: sortedLines.length,
      projectedCashRiskCount: sortedLines.filter((line) => line.kind === 'cash_drop').length,
      stockoutCount: sortedLines.filter((line) => line.kind === 'stockout').length,
      storeRiskCount: sortedLines.filter((line) => line.kind === 'store_risk').length,
      totalImpactAmount: roundMoney(sortedLines.reduce((total, line) => total + line.impactAmount, 0)),
    },
  };
};

export const buildGuidedDayCloseReport = ({
  actionComplianceReport,
  cashClosurePreview,
  now = new Date(),
  orders = [],
  outboxEntries = [],
  paymentReconciliationReport,
  pendingDecisionCenterReport,
  stockoutPredictionReport,
}: {
  actionComplianceReport?: ActionComplianceReport;
  cashClosurePreview?: CashClosure;
  now?: Date;
  orders?: AdminOrder[];
  outboxEntries?: OutboxEntry[];
  paymentReconciliationReport?: PaymentReconciliationReport;
  pendingDecisionCenterReport?: PendingDecisionCenterReport;
  stockoutPredictionReport?: StockoutPredictionReport;
}): GuidedDayCloseReport => {
  const activeOrders = orders.filter((order) => activeOrderStatuses.has(order.status));
  const conflictedOutbox = outboxEntries.filter((entry) => entry.status === 'conflict' || entry.status === 'failed');
  const pendingSync = outboxEntries.filter((entry) => entry.status === 'queued' || entry.status === 'syncing');
  const cashDifference = Math.abs(cashClosurePreview?.difference ?? 0);
  const steps: GuidedDayCloseStep[] = [
    {
      actionLabel: activeOrders.length > 0 ? 'Resolver pedidos' : 'Pedidos OK',
      detail: activeOrders.length > 0
        ? `${activeOrders.length} pedido(s) siguen pendientes, confirmados o listos.`
        : 'No quedan pedidos activos antes del cierre.',
      id: 'close-active-orders',
      order: 1,
      status: activeOrders.length > 0 ? 'blocked' : 'done',
      targetTab: 'orders',
      title: 'Pedidos activos',
      tone: activeOrders.length > 0 ? 'red' : 'green',
    },
    {
      actionLabel: (paymentReconciliationReport?.issueCount ?? 0) > 0 ? 'Revisar pagos' : 'Pagos OK',
      detail: `${paymentReconciliationReport?.issueCount ?? 0} incidencia(s); S/ ${(paymentReconciliationReport?.pendingDigitalAmount ?? 0).toFixed(2)} digital pendiente.`,
      id: 'close-payments',
      order: 2,
      status: (paymentReconciliationReport?.issueCount ?? 0) > 0 ? 'blocked' : 'done',
      targetTab: 'orders',
      title: 'Pagos y comprobantes',
      tone: (paymentReconciliationReport?.issueCount ?? 0) > 0 ? 'red' : 'green',
    },
    {
      actionLabel: cashDifference > 0 ? 'Cuadrar caja' : 'Caja OK',
      detail: cashClosurePreview
        ? `Caja esperada S/ ${cashClosurePreview.expectedTotal.toFixed(2)}, contada S/ ${cashClosurePreview.countedTotal.toFixed(2)}, diferencia S/ ${cashDifference.toFixed(2)}.`
        : 'Sin vista previa de caja cargada para este cierre.',
      id: 'close-cash',
      order: 3,
      status: cashDifference >= 20 ? 'blocked' : cashDifference > 0 ? 'review' : 'done',
      targetTab: 'finance',
      title: 'Caja del dia',
      tone: cashDifference >= 20 ? 'red' : cashDifference > 0 ? 'yellow' : 'green',
    },
    {
      actionLabel: (stockoutPredictionReport?.summary.criticalCount ?? 0) > 0 ? 'Dejar compra lista' : 'Stock OK',
      detail: `${stockoutPredictionReport?.summary.criticalCount ?? 0} quiebre(s) critico(s), ${stockoutPredictionReport?.summary.warningCount ?? 0} alerta(s).`,
      id: 'close-stock',
      order: 4,
      status: (stockoutPredictionReport?.summary.criticalCount ?? 0) > 0 ? 'review' : 'done',
      targetTab: 'purchases',
      title: 'Stock critico',
      tone: (stockoutPredictionReport?.summary.criticalCount ?? 0) > 0 ? 'yellow' : 'green',
    },
    {
      actionLabel: (pendingDecisionCenterReport?.summary.decisionCount ?? 0) > 0 ? 'Resolver decisiones' : 'Decisiones OK',
      detail: `${pendingDecisionCenterReport?.summary.decisionCount ?? 0} decision(es), ${pendingDecisionCenterReport?.summary.highRiskCount ?? 0} roja(s).`,
      id: 'close-decisions',
      order: 5,
      status: (pendingDecisionCenterReport?.summary.highRiskCount ?? 0) > 0 ? 'blocked' : (pendingDecisionCenterReport?.summary.decisionCount ?? 0) > 0 ? 'review' : 'done',
      targetTab: 'dashboard',
      title: 'Decisiones pendientes',
      tone: (pendingDecisionCenterReport?.summary.highRiskCount ?? 0) > 0 ? 'red' : (pendingDecisionCenterReport?.summary.decisionCount ?? 0) > 0 ? 'yellow' : 'green',
    },
    {
      actionLabel: conflictedOutbox.length > 0 ? 'Resolver sync' : pendingSync.length > 0 ? 'Sincronizar' : 'Sync OK',
      detail: `${conflictedOutbox.length} conflicto(s)/fallo(s), ${pendingSync.length} accion(es) pendientes.`,
      id: 'close-sync',
      order: 6,
      status: conflictedOutbox.length > 0 ? 'blocked' : pendingSync.length > 0 ? 'review' : 'done',
      targetTab: 'dashboard',
      title: 'Sincronizacion',
      tone: conflictedOutbox.length > 0 ? 'red' : pendingSync.length > 0 ? 'yellow' : 'green',
    },
    {
      actionLabel: (actionComplianceReport?.summary.blockedCount ?? 0) > 0 ? 'Corregir proceso' : 'Cumplimiento OK',
      detail: `${actionComplianceReport?.summary.blockedCount ?? 0} bloqueado(s), ${actionComplianceReport?.summary.needsReviewCount ?? 0} por revisar.`,
      id: 'close-compliance',
      order: 7,
      status: (actionComplianceReport?.summary.blockedCount ?? 0) > 0 ? 'blocked' : (actionComplianceReport?.summary.needsReviewCount ?? 0) > 0 ? 'review' : 'done',
      targetTab: 'reports',
      title: 'Cumplimiento operativo',
      tone: (actionComplianceReport?.summary.blockedCount ?? 0) > 0 ? 'red' : (actionComplianceReport?.summary.needsReviewCount ?? 0) > 0 ? 'yellow' : 'green',
    },
  ];
  const orderedSteps = steps.sort((first, second) => first.order - second.order);

  return {
    generatedAt: now.toISOString(),
    steps: orderedSteps,
    summary: {
      blockedCount: orderedSteps.filter((step) => step.status === 'blocked').length,
      doneCount: orderedSteps.filter((step) => step.status === 'done').length,
      readyToClose: orderedSteps.every((step) => step.status !== 'blocked'),
      reviewCount: orderedSteps.filter((step) => step.status === 'review').length,
      stepCount: orderedSteps.length,
    },
  };
};

const getAutoDraftStatus = (decision: OwnerReplenishmentDecision): AutoReplenishmentDraftStatus =>
  decision.status === 'approved' ? 'ready' : decision.status === 'blocked' ? 'blocked' : 'needs_review';

const getAutoDraftPriority = (decision: OwnerReplenishmentDecision): OwnerCopilotPriority => {
  if (decision.status === 'blocked') {
    return 'critical';
  }

  if (decision.availableStock <= 0 || decision.availableStock <= Math.max(1, Math.floor(decision.minStockTarget / 2))) {
    return 'high';
  }

  return decision.status === 'review' ? 'high' : 'medium';
};

export const buildAutoReplenishmentDraftReport = ({
  limit = 50,
  now = new Date(),
  ownerReplenishmentReport,
  projectedCashFlowReport,
}: {
  limit?: number;
  now?: Date;
  ownerReplenishmentReport: OwnerReplenishmentReport;
  projectedCashFlowReport?: ProjectedCashFlowReport;
}): AutoReplenishmentDraftReport => {
  const canExecuteToday = projectedCashFlowReport?.summary.canBuyToday ?? true;
  const drafts = ownerReplenishmentReport.decisions
    .filter((decision) => decision.suggestedQuantity > 0)
    .map<AutoReplenishmentDraft>((decision) => {
      const status = canExecuteToday ? getAutoDraftStatus(decision) : decision.status === 'approved' ? 'needs_review' : getAutoDraftStatus(decision);
      const priority = getAutoDraftPriority(decision);

      return {
        actionLabel: status === 'ready' ? 'Crear borrador OC' : status === 'blocked' ? 'Revisar regla' : 'Validar borrador',
        cashCommitment: roundMoney(decision.cashCommitment),
        detail: `${decision.productName}: ${decision.suggestedQuantity} unidad(es) con ${decision.supplierName}.`,
        id: `auto-replenishment-${decision.productId}`,
        priority,
        productId: decision.productId,
        productName: decision.productName,
        reason: canExecuteToday ? decision.recommendation : `Caja no habilita compra completa hoy. ${decision.recommendation}`,
        status,
        suggestedQuantity: decision.suggestedQuantity,
        supplierName: decision.supplierName,
        targetTab: 'purchases',
        title: 'Borrador de compra sugerido',
        tone: status === 'blocked' ? 'red' : status === 'needs_review' ? 'yellow' : 'green',
      };
    })
    .sort(compareByPriority)
    .slice(0, limit);

  return {
    drafts,
    generatedAt: now.toISOString(),
    summary: {
      blockedDraftCount: drafts.filter((draft) => draft.status === 'blocked').length,
      canExecuteToday,
      readyDraftCount: drafts.filter((draft) => draft.status === 'ready').length,
      reviewDraftCount: drafts.filter((draft) => draft.status === 'needs_review').length,
      totalCashCommitment: roundMoney(drafts.reduce((total, draft) => total + draft.cashCommitment, 0)),
      totalDrafts: drafts.length,
      totalSuggestedQuantity: drafts.reduce((total, draft) => total + draft.suggestedQuantity, 0),
    },
  };
};

export const buildOwnerCopilotReport = ({
  autoReplenishmentDraftReport,
  businessHealthScoreReport,
  cashPriorityReport,
  guidedDayCloseReport,
  limit = 5,
  now = new Date(),
  ownerDailyAssistantReport,
  pendingDecisionCenterReport,
  predictiveAlertReport,
  todayActionCenterReport,
}: {
  autoReplenishmentDraftReport?: AutoReplenishmentDraftReport;
  businessHealthScoreReport?: BusinessHealthScoreReport;
  cashPriorityReport?: CashPriorityReport;
  guidedDayCloseReport?: GuidedDayCloseReport;
  limit?: number;
  now?: Date;
  ownerDailyAssistantReport?: OwnerDailyAssistantReport;
  pendingDecisionCenterReport?: PendingDecisionCenterReport;
  predictiveAlertReport?: PredictiveAlertReport;
  todayActionCenterReport?: TodayActionCenterReport;
}): OwnerCopilotReport => {
  const actions: OwnerCopilotAction[] = [];

  if (ownerDailyAssistantReport?.nextDecision) {
    actions.push({
      actionLabel: ownerDailyAssistantReport.nextDecision.actionLabel,
      detail: ownerDailyAssistantReport.nextDecision.detail,
      domain: ownerDailyAssistantReport.nextDecision.targetTab === 'purchases'
        ? 'purchases'
        : ownerDailyAssistantReport.nextDecision.targetTab === 'orders'
          ? 'orders'
          : ownerDailyAssistantReport.nextDecision.targetTab === 'finance'
            ? 'cash'
            : 'stores',
      entityId: ownerDailyAssistantReport.nextDecision.entityId,
      explanation: 'Es la siguiente decision sugerida por el asistente diario del dueno.',
      id: 'owner-daily-next-decision',
      impactAmount: 0,
      priority: priorityFromTone(ownerDailyAssistantReport.riskTone),
      score: ownerDailyAssistantReport.riskTone === 'red' ? 125 : ownerDailyAssistantReport.riskTone === 'yellow' ? 90 : 50,
      searchTerm: ownerDailyAssistantReport.nextDecision.searchTerm,
      targetTab: ownerDailyAssistantReport.nextDecision.targetTab,
      title: ownerDailyAssistantReport.nextDecision.title,
      tone: ownerDailyAssistantReport.riskTone,
    });
  }

  todayActionCenterReport?.actions.slice(0, 10).forEach((action) => {
    actions.push(actionFromTodayAction(action));
  });

  pendingDecisionCenterReport?.decisions.slice(0, 10).forEach((decision) => {
    actions.push(actionFromPendingDecision(decision));
  });

  cashPriorityReport?.lines.slice(0, 6).forEach((line) => {
    actions.push({
      actionLabel: line.actionLabel,
      detail: line.detail,
      domain: line.source === 'purchase_commitment' ? 'purchases' : line.source === 'payment_review' ? 'payments' : 'cash',
      entityId: line.entityId,
      explanation: `Prioridad por caja: ${line.cashDirection === 'collect' ? 'asegura ingreso inmediato' : line.cashDirection === 'spend' ? 'controla salida de efectivo' : 'protege liquidez'}.`,
      id: `copilot-${line.id}`,
      impactAmount: line.cashImpact,
      priority: line.priority,
      score: line.score + 5,
      searchTerm: line.searchTerm,
      targetTab: line.targetTab,
      title: line.title,
      tone: line.tone,
    });
  });

  predictiveAlertReport?.lines.slice(0, 6).forEach((line) => {
    actions.push({
      actionLabel: line.actionLabel,
      detail: line.detail,
      domain:
        line.kind === 'stockout'
          ? 'stock'
          : line.kind === 'cash_drop'
            ? 'cash'
            : line.kind === 'store_risk'
              ? 'stores'
              : line.kind === 'delivery_delay'
                ? 'orders'
                : 'promotions',
      entityId: line.entityId,
      explanation: `Alerta predictiva con probabilidad ${Math.round(line.probability * 100)}%.`,
      id: `copilot-${line.id}`,
      impactAmount: line.impactAmount,
      priority: line.priority,
      score: line.score,
      searchTerm: line.searchTerm,
      targetTab: line.targetTab,
      title: line.title,
      tone: line.tone,
    });
  });

  guidedDayCloseReport?.steps
    .filter((step) => step.status === 'blocked' || step.status === 'review')
    .slice(0, 4)
    .forEach((step) => {
      actions.push({
        actionLabel: step.actionLabel,
        detail: step.detail,
        domain: 'close_day',
        explanation: 'Bloquea o condiciona el cierre ordenado del dia.',
        id: `copilot-${step.id}`,
        impactAmount: 0,
        priority: step.status === 'blocked' ? 'critical' : 'high',
        score: step.status === 'blocked' ? 105 : 75,
        targetTab: step.targetTab,
        title: step.title,
        tone: step.tone,
      });
    });

  autoReplenishmentDraftReport?.drafts
    .filter((draft) => draft.status !== 'blocked')
    .slice(0, 4)
    .forEach((draft) => {
      actions.push({
        actionLabel: draft.actionLabel,
        detail: draft.detail,
        domain: 'purchases',
        entityId: draft.productId,
        explanation: `Reposicion automatica: ${draft.reason}`,
        id: `copilot-${draft.id}`,
        impactAmount: draft.cashCommitment,
        priority: draft.priority,
        score: draft.priority === 'high' ? 82 : 60,
        searchTerm: draft.productName,
        targetTab: draft.targetTab,
        title: 'Borrador de compra sugerido',
        tone: draft.tone,
      });
    });

  const uniqueActions = [...actions.reduce<Map<string, OwnerCopilotAction>>((map, action) => {
    const existing = map.get(action.id);

    if (!existing || compareByPriority(action, existing) < 0) {
      map.set(action.id, action);
    }

    return map;
  }, new Map()).values()];
  const sortedActions = uniqueActions.sort(compareByPriority).slice(0, limit);
  const topDomain = sortedActions[0]?.domain;
  const riskTone: OwnerCopilotTone =
    sortedActions.some((action) => action.tone === 'red')
      ? 'red'
      : sortedActions.some((action) => action.tone === 'yellow')
        ? 'yellow'
        : toTone(businessHealthScoreReport?.tone ?? ownerDailyAssistantReport?.riskTone);

  return {
    actions: sortedActions,
    generatedAt: now.toISOString(),
    headline: getHeadline({ businessHealthScoreReport, ownerDailyAssistantReport, riskTone }),
    summary: {
      actionCount: sortedActions.length,
      cashProtectedAmount: roundMoney(cashPriorityReport?.summary.protectedCashAmount ?? 0),
      criticalCount: sortedActions.filter((action) => action.priority === 'critical').length,
      estimatedImpactAmount: roundMoney(sortedActions.reduce((total, action) => total + action.impactAmount, 0)),
      ownerDecisionCount: pendingDecisionCenterReport?.summary.decisionCount ?? 0,
      predictiveAlertCount: predictiveAlertReport?.summary.lineCount ?? 0,
      riskTone,
      topDomain,
    },
  };
};

const getSnapshotItems = (report: Record<string, unknown>) => {
  if (Array.isArray(report.actions)) {
    return report.actions;
  }

  if (Array.isArray(report.lines)) {
    return report.lines;
  }

  if (Array.isArray(report.steps)) {
    return report.steps;
  }

  if (Array.isArray(report.drafts)) {
    return report.drafts;
  }

  if (Array.isArray(report.decisions)) {
    return report.decisions;
  }

  if (Array.isArray(report.stores)) {
    return report.stores;
  }

  return [];
};

export const createOwnerCopilotSnapshot = ({
  id,
  kind,
  metadata = {},
  report,
  storeId,
}: {
  id?: string;
  kind: OwnerCopilotSnapshotKind;
  metadata?: Record<string, unknown>;
  report: Record<string, unknown> & { generatedAt?: string; summary?: Record<string, unknown> };
  storeId?: string;
}): OwnerCopilotSnapshot => {
  const normalizedStoreId = normalizeStoreId(storeId);
  const generatedAt = report.generatedAt ?? getReportTime(report);

  return {
    generatedAt,
    id: id ?? `owner-copilot-${kind}-${normalizedStoreId}-${sanitizeId(generatedAt).slice(0, 24)}`,
    items: getSnapshotItems(report),
    kind,
    metadata,
    storeId: normalizedStoreId,
    summary: report.summary ?? {},
  };
};
