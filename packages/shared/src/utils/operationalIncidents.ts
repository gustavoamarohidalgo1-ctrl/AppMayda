import type { AdminOrder } from '../services/adminOrderService';
import type { CashClosure } from '../services/cashCloseService';
import type { Product } from '../types/shop';
import type { AppErrorEvent } from './errorMonitoring';
import type { OutboxEntry } from './outbox';
import type { PaymentReconciliationReport } from './paymentReconciliation';

export type OperationalIncidentKind =
  | 'app_error'
  | 'cash_difference'
  | 'delayed_order'
  | 'outbox'
  | 'payment_review'
  | 'stock_critical';

export type OperationalIncidentSeverity = 'high' | 'medium' | 'low';
export type OperationalIncidentTarget = 'dashboard' | 'orders' | 'products' | 'reports';

export type OperationalIncident = {
  actionLabel: string;
  count: number;
  detail: string;
  id: string;
  kind: OperationalIncidentKind;
  meta: string;
  severity: OperationalIncidentSeverity;
  target: OperationalIncidentTarget;
  title: string;
};

export type OperationalIncidentCenter = {
  highCount: number;
  incidents: OperationalIncident[];
  openCount: number;
  totalCount: number;
};

const severityRank: Record<OperationalIncidentSeverity, number> = {
  high: 0,
  medium: 1,
  low: 2,
};

const createIncidentCenter = (incidents: OperationalIncident[]): OperationalIncidentCenter => {
  const sortedIncidents = [...incidents].sort((first, second) => {
    const severityDiff = severityRank[first.severity] - severityRank[second.severity];

    if (severityDiff !== 0) {
      return severityDiff;
    }

    return second.count - first.count;
  });

  return {
    highCount: sortedIncidents.filter((incident) => incident.severity === 'high').length,
    incidents: sortedIncidents,
    openCount: sortedIncidents.length,
    totalCount: sortedIncidents.reduce((total, incident) => total + incident.count, 0),
  };
};

const getRecentAppErrors = (events: AppErrorEvent[], now: Date, windowHours = 24) => {
  const cutoff = now.getTime() - windowHours * 60 * 60 * 1000;

  return events.filter((event) => {
    const timestamp = Date.parse(event.createdAt);

    return (
      event.severity !== 'warning' &&
      (Number.isNaN(timestamp) || timestamp >= cutoff)
    );
  });
};

export const buildOperationalIncidentCenter = ({
  appErrorEvents,
  cashClosurePreview,
  criticalStockProducts,
  delayedOrders,
  now = new Date(),
  outboxEntries,
  paymentReconciliationReport,
}: {
  appErrorEvents: AppErrorEvent[];
  cashClosurePreview: CashClosure;
  criticalStockProducts: Product[];
  delayedOrders: AdminOrder[];
  now?: Date;
  outboxEntries: OutboxEntry[];
  paymentReconciliationReport: PaymentReconciliationReport;
}): OperationalIncidentCenter => {
  const incidents: OperationalIncident[] = [];
  const failedOutboxEntries = outboxEntries.filter((entry) => entry.status === 'failed' || entry.status === 'conflict');
  const recentAppErrors = getRecentAppErrors(appErrorEvents, now);
  const fatalAppErrors = recentAppErrors.filter((event) => event.severity === 'fatal');
  const highPaymentIssueCount = paymentReconciliationReport.issues.filter((issue) => issue.severity === 'high').length;

  if (paymentReconciliationReport.issueCount > 0 || paymentReconciliationReport.needsReviewCount > 0) {
    incidents.push({
      actionLabel: 'Revisar pagos',
      count: paymentReconciliationReport.issueCount + paymentReconciliationReport.needsReviewCount,
      detail: `${paymentReconciliationReport.needsReviewCount} en revision, ${paymentReconciliationReport.duplicateOperationCount + paymentReconciliationReport.duplicateProofCount} duplicados.`,
      id: 'payment-review',
      kind: 'payment_review',
      meta: `${paymentReconciliationReport.issueCount} alertas`,
      severity: highPaymentIssueCount > 0 ? 'high' : 'medium',
      target: 'orders',
      title: 'Pagos por conciliar',
    });
  }

  if (failedOutboxEntries.length > 0) {
    incidents.push({
      actionLabel: 'Reintentar',
      count: failedOutboxEntries.length,
      detail: `${failedOutboxEntries.filter((entry) => entry.status === 'conflict').length} conflictos y ${failedOutboxEntries.filter((entry) => entry.status === 'failed').length} fallas.`,
      id: 'outbox-failed',
      kind: 'outbox',
      meta: `${failedOutboxEntries.length} acciones`,
      severity: failedOutboxEntries.some((entry) => entry.status === 'conflict') ? 'high' : 'medium',
      target: 'dashboard',
      title: 'Sincronizacion pendiente',
    });
  }

  if (criticalStockProducts.length > 0) {
    incidents.push({
      actionLabel: 'Reponer',
      count: criticalStockProducts.length,
      detail: `${criticalStockProducts.slice(0, 3).map((product) => product.name).join(', ')}${criticalStockProducts.length > 3 ? '...' : ''}`,
      id: 'critical-stock',
      kind: 'stock_critical',
      meta: `${criticalStockProducts.length} productos`,
      severity: 'high',
      target: 'products',
      title: 'Stock critico',
    });
  }

  if (Math.abs(cashClosurePreview.difference) >= 5) {
    incidents.push({
      actionLabel: 'Revisar caja',
      count: 1,
      detail: `Diferencia preliminar ${cashClosurePreview.difference.toFixed(2)}.`,
      id: 'cash-difference',
      kind: 'cash_difference',
      meta: cashClosurePreview.difference.toFixed(2),
      severity: Math.abs(cashClosurePreview.difference) >= 20 ? 'high' : 'medium',
      target: 'dashboard',
      title: 'Caja con diferencia',
    });
  }

  if (delayedOrders.length > 0) {
    incidents.push({
      actionLabel: 'Ver pedidos',
      count: delayedOrders.length,
      detail: `${delayedOrders.slice(0, 3).map((order) => order.id).join(', ')} requieren atencion.`,
      id: 'delayed-orders',
      kind: 'delayed_order',
      meta: `${delayedOrders.length} atrasados`,
      severity: delayedOrders.length >= 3 ? 'high' : 'medium',
      target: 'orders',
      title: 'Pedidos atrasados',
    });
  }

  if (recentAppErrors.length > 0) {
    incidents.push({
      actionLabel: 'Ver errores',
      count: recentAppErrors.length,
      detail: `${recentAppErrors[0]?.action ?? 'Error'} - ${recentAppErrors[0]?.screen ?? 'sin pantalla'}.`,
      id: 'app-errors',
      kind: 'app_error',
      meta: `${recentAppErrors.length} recientes`,
      severity: fatalAppErrors.length > 0 ? 'high' : 'medium',
      target: 'reports',
      title: 'Errores de app',
    });
  }

  return createIncidentCenter(incidents);
};
