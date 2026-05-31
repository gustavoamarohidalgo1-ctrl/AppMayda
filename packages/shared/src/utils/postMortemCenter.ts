import type { AdminOrder } from '../services/adminOrderService';
import type { CashClosure } from '../services/cashCloseService';
import type { AdminTeamMember } from '../services/adminTeamService';
import type { Product } from '../types/shop';
import type { AppErrorEvent } from './errorMonitoring';
import type { OperationalAnomalyReport } from './operationalAnomaly';
import type { OrderClaim } from './orderClaims';
import type { OutboxEntry } from './outbox';
import type { PaymentReconciliationReport } from './paymentReconciliation';

export type PostMortemTrigger =
  | 'app_error'
  | 'cash_difference'
  | 'claim_cost'
  | 'payment_issue'
  | 'stockout'
  | 'sync_failure';
export type PostMortemSeverity = 'critical' | 'high' | 'medium';
export type PostMortemStatus = 'closed' | 'follow_up' | 'open';

export type PostMortemCase = {
  actionOwner: string;
  createdAt: string;
  evidenceCount: number;
  followUpAt: string;
  id: string;
  impact: string;
  preventiveAction: string;
  rootCauseHypothesis: string;
  severity: PostMortemSeverity;
  status: PostMortemStatus;
  title: string;
  trigger: PostMortemTrigger;
};

export type PostMortemReport = {
  cases: PostMortemCase[];
  generatedAt: string;
  summary: {
    cashImpactCount: number;
    criticalCount: number;
    followUpCount: number;
    openCount: number;
    paymentImpactCount: number;
    stockImpactCount: number;
    totalCases: number;
  };
};

const DAY_MS = 24 * 60 * 60 * 1000;

const getFutureIso = (now: Date, days: number) => new Date(now.getTime() + days * DAY_MS).toISOString();

const getOwnerForArea = (teamMembers: AdminTeamMember[], roles: AdminTeamMember['role'][]) =>
  teamMembers.find((member) => roles.includes(member.role))?.email ??
  teamMembers.find((member) => member.role === 'owner')?.email ??
  'dueno@mayda.local';

const getClaimExposure = (claim: OrderClaim) => claim.compensation?.amount ?? claim.total * 0.08;

const buildClaimCases = (claims: OrderClaim[], teamMembers: AdminTeamMember[], now: Date): PostMortemCase[] =>
  claims
    .filter((claim) => claim.status !== 'rejected' && (claim.total >= 120 || getClaimExposure(claim) >= 20))
    .slice(0, 8)
    .map((claim) => ({
      actionOwner: getOwnerForArea(teamMembers, ['seller', 'owner']),
      createdAt: claim.createdAt,
      evidenceCount: claim.photoUri ? 2 : 1,
      followUpAt: getFutureIso(now, 7),
      id: `postmortem-claim-${claim.id}`,
      impact: `Reclamo de ${claim.customerName} por ${claim.total.toFixed(2)}; exposicion estimada ${getClaimExposure(claim).toFixed(2)}.`,
      preventiveAction: 'Cerrar causa raiz, actualizar checklist de preparacion y medir recompra del cliente.',
      rootCauseHypothesis: claim.impact.summary,
      severity: claim.total >= 200 ? 'critical' : 'high',
      status: claim.status === 'resolved' ? 'follow_up' : 'open',
      title: `Reclamo costoso ${claim.orderId}`,
      trigger: 'claim_cost',
    }));

const buildStockoutCases = (products: Product[], teamMembers: AdminTeamMember[], now: Date): PostMortemCase[] =>
  products
    .filter((product) => product.active && product.stock <= 0)
    .slice(0, 8)
    .map((product) => ({
      actionOwner: getOwnerForArea(teamMembers, ['seller', 'owner']),
      createdAt: product.updatedAt ?? now.toISOString(),
      evidenceCount: product.imageUrl ? 1 : 0,
      followUpAt: getFutureIso(now, 3),
      id: `postmortem-stockout-${product.id}`,
      impact: `${product.name} activo sin stock disponible; ventas y sustituciones en riesgo.`,
      preventiveAction: 'Ajustar stock minimo, proveedor y forecast antes de reactivar demanda.',
      rootCauseHypothesis: 'Quiebre por reposicion tardia, forecast insuficiente o stock no actualizado.',
      severity: 'high',
      status: 'open',
      title: `Quiebre de stock ${product.name}`,
      trigger: 'stockout',
    }));

const buildCashCases = (cashClosures: CashClosure[], teamMembers: AdminTeamMember[], now: Date): PostMortemCase[] =>
  cashClosures
    .filter((closure) => Math.abs(closure.difference) >= 20)
    .slice(0, 8)
    .map((closure) => ({
      actionOwner: getOwnerForArea(teamMembers, ['cashier', 'accountant', 'owner']),
      createdAt: closure.closedAt,
      evidenceCount: closure.differenceReason ? 2 : 1,
      followUpAt: getFutureIso(now, 2),
      id: `postmortem-cash-${closure.id}`,
      impact: `Diferencia de caja ${closure.difference.toFixed(2)} en ${closure.businessDate}.`,
      preventiveAction: 'Hacer arqueo doble, revisar pagos digitales y bloquear cierre sin motivo.',
      rootCauseHypothesis: closure.differenceReason ?? 'Diferencia sin motivo documentado.',
      severity: Math.abs(closure.difference) >= 80 ? 'critical' : 'high',
      status: closure.differenceReason ? 'follow_up' : 'open',
      title: `Caja descuadrada ${closure.businessDate}`,
      trigger: 'cash_difference',
    }));

const buildSyncCases = (outboxEntries: OutboxEntry[], teamMembers: AdminTeamMember[], now: Date): PostMortemCase[] =>
  outboxEntries
    .filter((entry) => entry.status === 'failed' || entry.status === 'conflict')
    .slice(0, 8)
    .map((entry) => ({
      actionOwner: getOwnerForArea(teamMembers, ['owner', 'seller']),
      createdAt: entry.updatedAt,
      evidenceCount: entry.lastError ? 2 : 1,
      followUpAt: getFutureIso(now, 1),
      id: `postmortem-sync-${entry.id}`,
      impact: `${entry.actionType} para ${entry.entityId} quedo ${entry.status}.`,
      preventiveAction: 'Reintentar, resolver conflicto y documentar si se aplico local o remoto.',
      rootCauseHypothesis: entry.conflictReason ?? entry.lastError ?? 'Fallo de sincronizacion sin detalle.',
      severity: entry.status === 'conflict' ? 'critical' : 'high',
      status: 'open',
      title: `Sync fallido ${entry.entityId}`,
      trigger: 'sync_failure',
    }));

const buildErrorCases = (events: AppErrorEvent[], teamMembers: AdminTeamMember[], now: Date): PostMortemCase[] =>
  events
    .filter((event) => event.severity === 'fatal' || event.severity === 'error')
    .slice(0, 8)
    .map((event) => ({
      actionOwner: getOwnerForArea(teamMembers, ['owner']),
      createdAt: event.createdAt,
      evidenceCount: event.stack ? 2 : 1,
      followUpAt: getFutureIso(now, 5),
      id: `postmortem-error-${event.id}`,
      impact: `${event.appSurface} ${event.screen}: ${event.message}`,
      preventiveAction: 'Crear fix, agregar prueba de regresion y monitorear recurrencia por version.',
      rootCauseHypothesis: event.action,
      severity: event.severity === 'fatal' ? 'critical' : 'high',
      status: 'open',
      title: `Error fuerte ${event.screen}`,
      trigger: 'app_error',
    }));

const buildPaymentCases = (
  report: PaymentReconciliationReport,
  orders: AdminOrder[],
  teamMembers: AdminTeamMember[],
  now: Date,
): PostMortemCase[] => {
  const ordersById = new Map(orders.map((order) => [order.id, order]));

  return report.issues
    .filter((issue) => issue.severity === 'high')
    .slice(0, 8)
    .map((issue) => {
      const order = ordersById.get(issue.orderId);

      return {
        actionOwner: getOwnerForArea(teamMembers, ['cashier', 'accountant', 'owner']),
        createdAt: order?.createdAt ?? now.toISOString(),
        evidenceCount: order?.paymentProofImageUrl ? 2 : 1,
        followUpAt: getFutureIso(now, 2),
        id: `postmortem-payment-${issue.id}`,
        impact: `${issue.title}: ${issue.detail}`,
        preventiveAction: 'Conciliar operacion, bloquear duplicados y ajustar validacion de comprobantes.',
        rootCauseHypothesis: 'Pago observado, duplicado o entregado sin verificacion completa.',
        severity: 'high',
        status: 'open',
        title: `Pago critico ${issue.orderId}`,
        trigger: 'payment_issue' as const,
      };
    });
};

export const buildPostMortemReport = ({
  appErrorEvents = [],
  cashClosures = [],
  claims = [],
  now = new Date(),
  operationalAnomalyReport,
  orders = [],
  outboxEntries = [],
  paymentReconciliationReport,
  products = [],
  teamMembers = [],
}: {
  appErrorEvents?: AppErrorEvent[];
  cashClosures?: CashClosure[];
  claims?: OrderClaim[];
  now?: Date;
  operationalAnomalyReport?: OperationalAnomalyReport;
  orders?: AdminOrder[];
  outboxEntries?: OutboxEntry[];
  paymentReconciliationReport: PaymentReconciliationReport;
  products?: Product[];
  teamMembers?: AdminTeamMember[];
}): PostMortemReport => {
  const cases = [
    ...buildErrorCases(appErrorEvents, teamMembers, now),
    ...buildClaimCases(claims, teamMembers, now),
    ...buildStockoutCases(products, teamMembers, now),
    ...buildCashCases(cashClosures, teamMembers, now),
    ...buildSyncCases(outboxEntries, teamMembers, now),
    ...buildPaymentCases(paymentReconciliationReport, orders, teamMembers, now),
    ...(operationalAnomalyReport?.lines
      .filter((line) => line.severity === 'critical')
      .slice(0, 4)
      .map<PostMortemCase>((line) => ({
        actionOwner: getOwnerForArea(teamMembers, ['owner']),
        createdAt: line.detectedAt,
        evidenceCount: 1,
        followUpAt: getFutureIso(now, 4),
        id: `postmortem-anomaly-${line.id}`,
        impact: line.detail,
        preventiveAction: line.recommendation,
        rootCauseHypothesis: `Anomalia ${line.kind} en ${line.area}.`,
        severity: 'critical',
        status: 'open',
        title: line.title,
        trigger: 'sync_failure',
      })) ?? []),
  ].sort((first, second) => {
    const rank: Record<PostMortemSeverity, number> = { critical: 0, high: 1, medium: 2 };

    return rank[first.severity] - rank[second.severity] || Date.parse(second.createdAt) - Date.parse(first.createdAt);
  });

  return {
    cases,
    generatedAt: now.toISOString(),
    summary: {
      cashImpactCount: cases.filter((caseLine) => caseLine.trigger === 'cash_difference').length,
      criticalCount: cases.filter((caseLine) => caseLine.severity === 'critical').length,
      followUpCount: cases.filter((caseLine) => caseLine.status === 'follow_up').length,
      openCount: cases.filter((caseLine) => caseLine.status === 'open').length,
      paymentImpactCount: cases.filter((caseLine) => caseLine.trigger === 'payment_issue').length,
      stockImpactCount: cases.filter((caseLine) => caseLine.trigger === 'stockout').length,
      totalCases: cases.length,
    },
  };
};
