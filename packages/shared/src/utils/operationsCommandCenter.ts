import type { AdminOrder } from '../services/adminOrderService';
import type { CashClosure } from '../services/cashCloseService';
import type { Product } from '../types/shop';
import { DEFAULT_STORE_ID, normalizeStoreId } from './multiStore';
import type { OutboxEntry } from './outbox';
import type { PaymentReconciliationReport } from './paymentReconciliation';

export type OperationsCommandSignalKind =
  | 'active_couriers'
  | 'cash_difference'
  | 'critical_stock'
  | 'delayed_orders'
  | 'pending_payments'
  | 'store_alerts'
  | 'sync_errors';

export type OperationsCommandTone = 'green' | 'red' | 'yellow';

export type OperationsCommandSignal = {
  actionLabel: string;
  count: number;
  detail: string;
  id: string;
  kind: OperationsCommandSignalKind;
  meta: string;
  title: string;
  tone: OperationsCommandTone;
};

export type OperationsStoreAlert = {
  delayedOrders: number;
  openIssues: number;
  paymentIssues: number;
  stockIssues: number;
  storeId: string;
  syncIssues: number;
};

export type OperationsCommandCenter = {
  generatedAt: string;
  overallTone: OperationsCommandTone;
  signals: OperationsCommandSignal[];
  storeAlerts: OperationsStoreAlert[];
  summary: {
    activeCourierCount: number;
    cashDifference: number;
    criticalStockCount: number;
    delayedOrderCount: number;
    openIssueCount: number;
    pendingPaymentCount: number;
    storeAlertCount: number;
    syncIssueCount: number;
  };
};

const toneRank: Record<OperationsCommandTone, number> = {
  red: 0,
  yellow: 1,
  green: 2,
};

const getStoreAlert = (alerts: Map<string, OperationsStoreAlert>, storeId?: string) => {
  const normalizedStoreId = normalizeStoreId(storeId ?? DEFAULT_STORE_ID);
  const currentAlert = alerts.get(normalizedStoreId) ?? {
    delayedOrders: 0,
    openIssues: 0,
    paymentIssues: 0,
    stockIssues: 0,
    storeId: normalizedStoreId,
    syncIssues: 0,
  };

  alerts.set(normalizedStoreId, currentAlert);
  return currentAlert;
};

const createSignal = (signal: OperationsCommandSignal): OperationsCommandSignal => signal;

export const buildOperationsCommandCenter = ({
  activeCourierCount,
  cashClosurePreview,
  criticalStockProducts,
  delayedOrders,
  now = new Date(),
  orders,
  outboxEntries,
  paymentReconciliationReport,
}: {
  activeCourierCount: number;
  cashClosurePreview: CashClosure;
  criticalStockProducts: Product[];
  delayedOrders: AdminOrder[];
  now?: Date;
  orders: AdminOrder[];
  outboxEntries: OutboxEntry[];
  paymentReconciliationReport: PaymentReconciliationReport;
}): OperationsCommandCenter => {
  const signals: OperationsCommandSignal[] = [];
  const storeAlerts = new Map<string, OperationsStoreAlert>();
  const syncIssues = outboxEntries.filter((entry) => entry.status === 'failed' || entry.status === 'conflict');
  const pendingPaymentCount = paymentReconciliationReport.needsReviewCount + paymentReconciliationReport.issueCount;
  const orderById = new Map(orders.map((order) => [order.id, order]));

  delayedOrders.forEach((order) => {
    const alert = getStoreAlert(storeAlerts, order.storeId);
    alert.delayedOrders += 1;
    alert.openIssues += 1;
  });

  criticalStockProducts.forEach((product) => {
    const alert = getStoreAlert(storeAlerts, product.storeId);
    alert.stockIssues += 1;
    alert.openIssues += 1;
  });

  paymentReconciliationReport.issues.forEach((issue) => {
    const alert = getStoreAlert(storeAlerts, orderById.get(issue.orderId)?.storeId);
    alert.paymentIssues += 1;
    alert.openIssues += 1;
  });

  syncIssues.forEach((entry) => {
    const payloadStoreId =
      typeof entry.payload === 'object' && entry.payload !== null && 'storeId' in entry.payload
        ? String((entry.payload as { storeId?: unknown }).storeId ?? DEFAULT_STORE_ID)
        : DEFAULT_STORE_ID;
    const alert = getStoreAlert(storeAlerts, payloadStoreId);
    alert.syncIssues += 1;
    alert.openIssues += 1;
  });

  if (delayedOrders.length > 0) {
    signals.push(createSignal({
      actionLabel: 'Ver pedidos',
      count: delayedOrders.length,
      detail: `${delayedOrders.slice(0, 3).map((order) => order.id).join(', ')} requieren atencion.`,
      id: 'delayed-orders',
      kind: 'delayed_orders',
      meta: `${delayedOrders.length} atrasados`,
      title: 'Pedidos atrasados',
      tone: delayedOrders.length >= 3 ? 'red' : 'yellow',
    }));
  }

  if (pendingPaymentCount > 0) {
    signals.push(createSignal({
      actionLabel: 'Conciliar',
      count: pendingPaymentCount,
      detail: `${paymentReconciliationReport.needsReviewCount} en revision y ${paymentReconciliationReport.issueCount} alertas.`,
      id: 'pending-payments',
      kind: 'pending_payments',
      meta: `${paymentReconciliationReport.duplicateOperationCount + paymentReconciliationReport.duplicateProofCount} duplicados`,
      title: 'Pagos pendientes',
      tone: paymentReconciliationReport.issues.some((issue) => issue.severity === 'high') ? 'red' : 'yellow',
    }));
  }

  if (criticalStockProducts.length > 0) {
    signals.push(createSignal({
      actionLabel: 'Reponer',
      count: criticalStockProducts.length,
      detail: criticalStockProducts.slice(0, 3).map((product) => product.name).join(', '),
      id: 'critical-stock',
      kind: 'critical_stock',
      meta: `${criticalStockProducts.length} productos`,
      title: 'Productos criticos',
      tone: 'red',
    }));
  }

  if (Math.abs(cashClosurePreview.difference) >= 0.01) {
    signals.push(createSignal({
      actionLabel: 'Revisar caja',
      count: 1,
      detail: `Diferencia preliminar ${cashClosurePreview.difference.toFixed(2)}.`,
      id: 'cash-difference',
      kind: 'cash_difference',
      meta: cashClosurePreview.businessDate,
      title: 'Caja con diferencia',
      tone: Math.abs(cashClosurePreview.difference) >= 20 ? 'red' : 'yellow',
    }));
  }

  if (syncIssues.length > 0) {
    signals.push(createSignal({
      actionLabel: 'Reintentar',
      count: syncIssues.length,
      detail: `${syncIssues.filter((entry) => entry.status === 'conflict').length} conflictos, ${syncIssues.filter((entry) => entry.status === 'failed').length} fallas.`,
      id: 'sync-errors',
      kind: 'sync_errors',
      meta: `${syncIssues.length} eventos`,
      title: 'Errores de sync',
      tone: syncIssues.some((entry) => entry.status === 'conflict') ? 'red' : 'yellow',
    }));
  }

  signals.push(createSignal({
    actionLabel: 'Ver reparto',
    count: activeCourierCount,
    detail: activeCourierCount > 0 ? 'Repartidores con carga activa.' : 'Sin repartidores activos ahora.',
    id: 'active-couriers',
    kind: 'active_couriers',
    meta: `${activeCourierCount} activos`,
    title: 'Repartidores activos',
    tone: activeCourierCount > 0 ? 'green' : 'yellow',
  }));

  const storeAlertRows = [...storeAlerts.values()]
    .filter((alert) => alert.openIssues > 0)
    .sort((first, second) => second.openIssues - first.openIssues || first.storeId.localeCompare(second.storeId));

  if (storeAlertRows.length > 0) {
    signals.push(createSignal({
      actionLabel: 'Filtrar sucursal',
      count: storeAlertRows.length,
      detail: `${storeAlertRows[0].storeId}: ${storeAlertRows[0].openIssues} alerta(s).`,
      id: 'store-alerts',
      kind: 'store_alerts',
      meta: `${storeAlertRows.length} sucursales`,
      title: 'Alertas por sucursal',
      tone: storeAlertRows.some((alert) => alert.openIssues >= 3) ? 'red' : 'yellow',
    }));
  }

  const sortedSignals = signals.sort((first, second) => {
    const toneDiff = toneRank[first.tone] - toneRank[second.tone];

    if (toneDiff !== 0) {
      return toneDiff;
    }

    return second.count - first.count;
  });
  const overallTone = sortedSignals.some((signal) => signal.tone === 'red')
    ? 'red'
    : sortedSignals.some((signal) => signal.tone === 'yellow')
      ? 'yellow'
      : 'green';

  return {
    generatedAt: now.toISOString(),
    overallTone,
    signals: sortedSignals,
    storeAlerts: storeAlertRows,
    summary: {
      activeCourierCount,
      cashDifference: cashClosurePreview.difference,
      criticalStockCount: criticalStockProducts.length,
      delayedOrderCount: delayedOrders.length,
      openIssueCount: sortedSignals.filter((signal) => signal.tone !== 'green').reduce((total, signal) => total + signal.count, 0),
      pendingPaymentCount,
      storeAlertCount: storeAlertRows.length,
      syncIssueCount: syncIssues.length,
    },
  };
};
