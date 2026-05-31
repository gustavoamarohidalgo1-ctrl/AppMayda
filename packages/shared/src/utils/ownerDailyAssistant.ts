import type { AdminTab } from './adminPermissions';
import type { PaymentReconciliationReport } from './paymentReconciliation';
import type { StockoutPredictionReport } from './stockoutPrediction';
import type { TodayActionCenterReport, TodayActionLine } from './todayActionCenter';

export type OwnerDailyAssistantTone = 'green' | 'red' | 'yellow';

export type OwnerDailyAssistantMetric = {
  label: string;
  tone: OwnerDailyAssistantTone;
  value: string;
};

export type OwnerDailyAssistantDecision = {
  actionLabel: string;
  detail: string;
  entityId?: string;
  searchTerm?: string;
  targetTab: AdminTab;
  title: string;
};

export type OwnerDailyAssistantReport = {
  generatedAt: string;
  headline: string;
  metrics: OwnerDailyAssistantMetric[];
  nextDecision: OwnerDailyAssistantDecision;
  riskTone: OwnerDailyAssistantTone;
  summaryLines: string[];
};

type BuildOwnerDailyAssistantReportInput = {
  activeCashShiftOpen: boolean;
  cashCloseStats: {
    netExpectedTotal: number;
    paidTotal: number;
    pendingCashTotal: number;
  };
  dashboardStats: {
    activeOrders: number;
    ordersToday: number;
    salesToday: number;
  };
  delayedOrderCount: number;
  now?: Date;
  paymentReconciliationReport: PaymentReconciliationReport;
  readyOrderCount: number;
  stockoutPredictionReport: StockoutPredictionReport;
  todayActionCenterReport: TodayActionCenterReport;
};

const formatMoney = (value: number) => `S/ ${value.toFixed(2)}`;

const getTone = ({
  criticalActions,
  delayedOrderCount,
  paymentIssues,
  stockoutCriticalCount,
}: {
  criticalActions: number;
  delayedOrderCount: number;
  paymentIssues: number;
  stockoutCriticalCount: number;
}): OwnerDailyAssistantTone => {
  if (criticalActions > 0 || delayedOrderCount > 0 || stockoutCriticalCount > 0 || paymentIssues > 0) {
    return 'red';
  }

  if (paymentIssues > 0) {
    return 'yellow';
  }

  return 'green';
};

const decisionFromTodayAction = (action?: TodayActionLine): OwnerDailyAssistantDecision | null => {
  if (!action) {
    return null;
  }

  return {
    actionLabel: action.actionLabel,
    detail: action.detail,
    entityId: action.entityId,
    searchTerm: action.entityName ?? action.entityId,
    targetTab: action.targetTab,
    title: action.title,
  };
};

export const buildOwnerDailyAssistantReport = ({
  activeCashShiftOpen,
  cashCloseStats,
  dashboardStats,
  delayedOrderCount,
  now = new Date(),
  paymentReconciliationReport,
  readyOrderCount,
  stockoutPredictionReport,
  todayActionCenterReport,
}: BuildOwnerDailyAssistantReportInput): OwnerDailyAssistantReport => {
  const riskTone = getTone({
    criticalActions: todayActionCenterReport.summary.criticalCount,
    delayedOrderCount,
    paymentIssues: paymentReconciliationReport.issueCount,
    stockoutCriticalCount: stockoutPredictionReport.summary.criticalCount,
  });
  const firstActionDecision = decisionFromTodayAction(todayActionCenterReport.actions[0]);
  const firstStockout = stockoutPredictionReport.lines[0];
  const nextDecision = firstActionDecision ?? (
    firstStockout
      ? {
          actionLabel: firstStockout.actionLabel,
          detail: firstStockout.detail,
          entityId: firstStockout.productId,
          searchTerm: firstStockout.productName,
          targetTab: 'purchases',
          title: 'Reponer antes del quiebre',
        }
      : {
          actionLabel: activeCashShiftOpen ? 'Ver operacion' : 'Abrir caja',
          detail: activeCashShiftOpen
            ? 'No hay bloqueos criticos; revisa ventas y preparacion.'
            : 'La caja esta cerrada y conviene abrir turno antes de vender.',
          targetTab: 'dashboard',
          title: activeCashShiftOpen ? 'Operacion estable' : 'Caja cerrada',
        }
  );
  const headline =
    riskTone === 'red'
      ? 'Hay decisiones criticas para tomar ahora.'
      : riskTone === 'yellow'
        ? 'La operacion esta activa con puntos por revisar.'
        : 'La operacion abre sin bloqueos criticos.';

  return {
    generatedAt: now.toISOString(),
    headline,
    metrics: [
      { label: 'Ventas hoy', tone: 'green', value: formatMoney(dashboardStats.salesToday) },
      { label: 'Caja esperada', tone: activeCashShiftOpen ? 'green' : 'yellow', value: formatMoney(cashCloseStats.netExpectedTotal) },
      { label: 'Activos', tone: dashboardStats.activeOrders > 0 ? 'yellow' : 'green', value: String(dashboardStats.activeOrders) },
      { label: 'Atrasados', tone: delayedOrderCount > 0 ? 'red' : 'green', value: String(delayedOrderCount) },
      { label: 'Pagos dudosos', tone: paymentReconciliationReport.issueCount > 0 ? 'red' : 'green', value: String(paymentReconciliationReport.issueCount) },
      { label: 'Quiebres', tone: stockoutPredictionReport.summary.criticalCount > 0 ? 'red' : 'green', value: String(stockoutPredictionReport.summary.criticalCount) },
    ],
    nextDecision,
    riskTone,
    summaryLines: [
      `${dashboardStats.ordersToday} pedidos hoy · ${dashboardStats.activeOrders} activos · ${readyOrderCount} listos para entrega.`,
      `Caja: ${formatMoney(cashCloseStats.paidTotal)} cobrado · ${formatMoney(cashCloseStats.pendingCashTotal)} pendiente en efectivo.`,
      `Riesgo: ${delayedOrderCount} pedidos atrasados · ${paymentReconciliationReport.issueCount} pagos dudosos · ${stockoutPredictionReport.summary.forecastedCount} productos con quiebre proyectado.`,
    ],
  };
};
