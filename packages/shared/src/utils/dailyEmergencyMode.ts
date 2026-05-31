import type { CashClosure } from '../services/cashCloseService';
import type { AdminTab } from './adminPermissions';
import type { OperationalTasksReport } from './operationalTasks';
import type { OperationsCommandCenter } from './operationsCommandCenter';
import type { PaymentReconciliationReport } from './paymentReconciliation';
import type { StockoutPredictionReport } from './stockoutPrediction';

export type DailyEmergencyTone = 'green' | 'red' | 'yellow';
export type DailyEmergencyDomain = 'cash' | 'delivery' | 'orders' | 'payments' | 'stock';

export type DailyEmergencyAction = {
  actionLabel: string;
  detail: string;
  domain: DailyEmergencyDomain;
  id: string;
  priorityScore: number;
  responsible?: string;
  searchTerm?: string;
  targetTab: AdminTab;
  title: string;
  tone: DailyEmergencyTone;
};

export type DailyEmergencyModeReport = {
  actions: DailyEmergencyAction[];
  active: boolean;
  firstAction: DailyEmergencyAction;
  generatedAt: string;
  headline: string;
  overallTone: DailyEmergencyTone;
  summary: {
    cashDifference: number;
    delayedDeliveryCount: number;
    delayedOrderCount: number;
    emergencyCount: number;
    paymentIssueCount: number;
    readyDeliveryCount: number;
    stockCriticalCount: number;
  };
};

const toneRank: Record<DailyEmergencyTone, number> = {
  red: 0,
  yellow: 1,
  green: 2,
};

const roundMoney = (value: number) => Math.round(value * 100) / 100;

const createStableAction = ({
  actionLabel,
  detail,
  domain,
  id,
  priorityScore,
  responsible,
  searchTerm,
  targetTab,
  title,
  tone,
}: DailyEmergencyAction): DailyEmergencyAction => ({
  actionLabel,
  detail,
  domain,
  id,
  priorityScore,
  responsible,
  searchTerm,
  targetTab,
  title,
  tone,
});

export const buildDailyEmergencyModeReport = ({
  cashClosurePreview,
  delayedDeliveryCount,
  now = new Date(),
  operationsCommandCenter,
  operationalTasksReport,
  paymentReconciliationReport,
  readyDeliveryCount,
  stockoutPredictionReport,
}: {
  cashClosurePreview: CashClosure;
  delayedDeliveryCount: number;
  now?: Date;
  operationsCommandCenter: OperationsCommandCenter;
  operationalTasksReport: OperationalTasksReport;
  paymentReconciliationReport: PaymentReconciliationReport;
  readyDeliveryCount: number;
  stockoutPredictionReport: StockoutPredictionReport;
}): DailyEmergencyModeReport => {
  const actions: DailyEmergencyAction[] = [];
  const cashDifference = roundMoney(cashClosurePreview.difference);
  const paymentIssueCount = paymentReconciliationReport.issueCount + paymentReconciliationReport.needsReviewCount;
  const delayedOrderCount = operationsCommandCenter.summary.delayedOrderCount;
  const stockCriticalCount = Math.max(
    operationsCommandCenter.summary.criticalStockCount,
    stockoutPredictionReport.summary.criticalCount,
  );
  const firstCriticalTask = operationalTasksReport.tasks.find((task) => task.priority === 'critical');

  if (Math.abs(cashDifference) >= 0.01) {
    actions.push(createStableAction({
      actionLabel: 'Revisar caja',
      detail: `Caja preliminar con diferencia de S/ ${Math.abs(cashDifference).toFixed(2)}.`,
      domain: 'cash',
      id: 'emergency-cash',
      priorityScore: 100 + Math.min(50, Math.abs(cashDifference)),
      responsible: firstCriticalTask?.domain === 'cash' ? firstCriticalTask.assignedTo : undefined,
      targetTab: 'dashboard',
      title: 'Caja descuadrada',
      tone: Math.abs(cashDifference) >= 20 ? 'red' : 'yellow',
    }));
  }

  if (delayedOrderCount > 0) {
    actions.push(createStableAction({
      actionLabel: 'Ver atrasados',
      detail: `${delayedOrderCount} pedido(s) llevan mas tiempo del esperado.`,
      domain: 'orders',
      id: 'emergency-orders',
      priorityScore: 90 + delayedOrderCount * 8,
      responsible: operationalTasksReport.tasks.find((task) => task.domain === 'orders')?.assignedTo,
      searchTerm: operationsCommandCenter.signals.find((signal) => signal.kind === 'delayed_orders')?.detail,
      targetTab: 'orders',
      title: 'Pedidos atrasados',
      tone: delayedOrderCount >= 3 ? 'red' : 'yellow',
    }));
  }

  if (paymentIssueCount > 0) {
    actions.push(createStableAction({
      actionLabel: 'Conciliar pagos',
      detail: `${paymentReconciliationReport.needsReviewCount} en revision y ${paymentReconciliationReport.issueCount} alerta(s).`,
      domain: 'payments',
      id: 'emergency-payments',
      priorityScore: 85 + paymentIssueCount * 7,
      responsible: operationalTasksReport.tasks.find((task) => task.domain === 'payments')?.assignedTo,
      searchTerm: paymentReconciliationReport.issues[0]?.orderId,
      targetTab: 'orders',
      title: 'Pagos dudosos',
      tone: paymentReconciliationReport.issues.some((issue) => issue.severity === 'high') || paymentIssueCount >= 3
        ? 'red'
        : 'yellow',
    }));
  }

  if (stockCriticalCount > 0) {
    const firstStockout = stockoutPredictionReport.lines[0];

    actions.push(createStableAction({
      actionLabel: 'Reponer stock',
      detail: firstStockout?.detail ?? `${stockCriticalCount} producto(s) criticos o por quebrar.`,
      domain: 'stock',
      id: 'emergency-stock',
      priorityScore: 80 + stockCriticalCount * 8,
      responsible: operationalTasksReport.tasks.find((task) => task.domain === 'stock')?.assignedTo,
      searchTerm: firstStockout?.productName,
      targetTab: 'products',
      title: 'Stock critico',
      tone: 'red',
    }));
  }

  if (readyDeliveryCount > 0 || delayedDeliveryCount > 0) {
    const hasCourierCapacity = operationsCommandCenter.summary.activeCourierCount > 0;
    const deliveryTone: DailyEmergencyTone =
      delayedDeliveryCount > 0 || (!hasCourierCapacity && readyDeliveryCount >= 2) ? 'red' : 'yellow';

    actions.push(createStableAction({
      actionLabel: 'Ordenar reparto',
      detail: `${readyDeliveryCount} delivery(s) listos, ${delayedDeliveryCount} atrasado(s), ${operationsCommandCenter.summary.activeCourierCount} repartidor(es) activos.`,
      domain: 'delivery',
      id: 'emergency-delivery',
      priorityScore: 70 + delayedDeliveryCount * 10 + readyDeliveryCount * 4,
      responsible: operationalTasksReport.tasks.find((task) => task.domain === 'orders')?.assignedTo,
      targetTab: 'orders',
      title: hasCourierCapacity ? 'Reparto con carga' : 'Reparto lento',
      tone: deliveryTone,
    }));
  }

  const sortedActions = actions.sort((first, second) => {
    const toneDiff = toneRank[first.tone] - toneRank[second.tone];

    return toneDiff || second.priorityScore - first.priorityScore || first.title.localeCompare(second.title);
  });
  const firstAction = sortedActions[0] ?? createStableAction({
    actionLabel: 'Mantener control',
    detail: 'No hay riesgo serio abierto; revisar ventas, caja y pedidos activos.',
    domain: 'orders',
    id: 'emergency-none',
    priorityScore: 0,
    targetTab: 'dashboard',
    title: 'Operacion estable',
    tone: 'green',
  });
  const overallTone: DailyEmergencyTone = sortedActions.some((action) => action.tone === 'red')
    ? 'red'
    : sortedActions.some((action) => action.tone === 'yellow')
      ? 'yellow'
      : 'green';

  return {
    actions: sortedActions,
    active: overallTone !== 'green',
    firstAction,
    generatedAt: now.toISOString(),
    headline:
      overallTone === 'red'
        ? `Modo emergencia activo: atiende ${firstAction.title.toLowerCase()} primero.`
        : overallTone === 'yellow'
          ? `Hay puntos sensibles: empieza por ${firstAction.title.toLowerCase()}.`
          : 'Sin emergencia seria abierta ahora.',
    overallTone,
    summary: {
      cashDifference,
      delayedDeliveryCount,
      delayedOrderCount,
      emergencyCount: sortedActions.length,
      paymentIssueCount,
      readyDeliveryCount,
      stockCriticalCount,
    },
  };
};
