import type { AdminOrder } from '../services/adminOrderService';
import type { CashShift } from './cashClose';
import type { CriticalApprovalRequest } from './approvalWorkflow';
import type { OrderClaim } from './orderClaims';
import type { OutboxEntry } from './outbox';
import { outboxActionLabels } from './outbox';
import type { Product } from '../types/shop';
import type { BusinessObservabilitySignal } from './businessObservability';

export type InternalNotificationKind =
  | 'approval_pending'
  | 'business_observability'
  | 'cash_shift_open'
  | 'claim_open'
  | 'critical_stock'
  | 'new_order'
  | 'payment_review'
  | 'sync_conflict';

export type InternalNotificationSeverity = 'critical' | 'high' | 'medium' | 'low';
export type InternalNotificationTarget =
  | 'cash'
  | 'orders'
  | 'products'
  | 'reports'
  | 'sync'
  | 'team';

export type InternalNotification = {
  ageMinutes: number;
  createdAt: string;
  detail: string;
  entityId: string;
  id: string;
  kind: InternalNotificationKind;
  severity: InternalNotificationSeverity;
  target: InternalNotificationTarget;
  title: string;
};

export type InternalNotificationCenter = {
  generatedAt: string;
  notifications: InternalNotification[];
  summary: {
    approvalPendingCount: number;
    businessObservabilityCount: number;
    cashShiftOpenCount: number;
    claimOpenCount: number;
    criticalCount: number;
    criticalStockCount: number;
    highCount: number;
    newOrderCount: number;
    paymentReviewCount: number;
    snapshotStaleCount: number;
    syncConflictCount: number;
    total: number;
  };
};

const severityRank: Record<InternalNotificationSeverity, number> = {
  critical: 0,
  high: 1,
  medium: 2,
  low: 3,
};

const parseTime = (value: string | undefined) => {
  const timestamp = Date.parse(value ?? '');

  return Number.isNaN(timestamp) ? 0 : timestamp;
};

const getAgeMinutes = (createdAt: string, now: Date) =>
  Math.max(0, Math.floor((now.getTime() - parseTime(createdAt)) / 60000));

const createNotification = ({
  createdAt,
  detail,
  entityId,
  kind,
  now,
  severity,
  target,
  title,
}: Omit<InternalNotification, 'ageMinutes' | 'id'> & { now: Date }): InternalNotification => ({
  ageMinutes: getAgeMinutes(createdAt, now),
  createdAt,
  detail,
  entityId,
  id: `internal-${kind}-${entityId}`,
  kind,
  severity,
  target,
  title,
});

const observabilityTargetMap: Record<BusinessObservabilitySignal['kind'], InternalNotificationTarget> = {
  cash_difference: 'cash',
  critical_stock: 'products',
  delayed_order: 'orders',
  snapshot_stale: 'reports',
  stuck_payment: 'orders',
  unassigned_order: 'orders',
};

export const buildInternalNotificationCenter = ({
  activeCashShift,
  approvalRequests = [],
  claims = [],
  now = new Date(),
  orders = [],
  outboxEntries = [],
  observabilitySignals = [],
  products = [],
}: {
  activeCashShift?: CashShift;
  approvalRequests?: CriticalApprovalRequest[];
  claims?: OrderClaim[];
  now?: Date;
  orders?: AdminOrder[];
  outboxEntries?: OutboxEntry[];
  observabilitySignals?: BusinessObservabilitySignal[];
  products?: Product[];
}): InternalNotificationCenter => {
  const notifications: InternalNotification[] = [];

  approvalRequests
    .filter((request) => request.status === 'pending_owner' || request.status === 'blocked')
    .forEach((request) => {
      notifications.push(createNotification({
        createdAt: request.createdAt,
        detail: `${request.requestedBy || 'admin'} pidio ${request.requirement.detail}.`,
        entityId: request.id,
        kind: 'approval_pending',
        now,
        severity: request.status === 'blocked' ? 'critical' : 'high',
        target: 'team',
        title: request.requirement.title,
      }));
    });

  orders
    .filter((order) => order.status === 'pending')
    .forEach((order) => {
      notifications.push(createNotification({
        createdAt: order.createdAt,
        detail: `${order.customerName} espera confirmacion por ${order.paymentMethod}.`,
        entityId: order.id,
        kind: 'new_order',
        now,
        severity: 'high',
        target: 'orders',
        title: `Nuevo pedido ${order.id}`,
      }));
    });

  orders
    .filter((order) => order.paymentStatus === 'review_required')
    .forEach((order) => {
      notifications.push(createNotification({
        createdAt: order.paymentProofSubmittedAt ?? order.createdAt,
        detail: `${order.paymentMethod} requiere validar comprobante u operacion.`,
        entityId: order.id,
        kind: 'payment_review',
        now,
        severity: 'high',
        target: 'orders',
        title: `Pago en revision ${order.id}`,
      }));
    });

  claims
    .filter((claim) => claim.status === 'open' || claim.status === 'in_review')
    .forEach((claim) => {
      notifications.push(createNotification({
        createdAt: claim.createdAt,
        detail: `${claim.customerName}: ${claim.reason.replace(/_/g, ' ')}.`,
        entityId: claim.id,
        kind: 'claim_open',
        now,
        severity: claim.status === 'open' ? 'high' : 'medium',
        target: 'orders',
        title: `Reclamo ${claim.orderId}`,
      }));
    });

  outboxEntries
    .filter((entry) => entry.status === 'conflict' || entry.status === 'failed')
    .forEach((entry) => {
      notifications.push(createNotification({
        createdAt: entry.updatedAt,
        detail: entry.conflictReason ?? entry.lastError ?? `${outboxActionLabels[entry.actionType]} no sincronizo.`,
        entityId: entry.id,
        kind: 'sync_conflict',
        now,
        severity: entry.status === 'conflict' ? 'critical' : 'high',
        target: 'sync',
        title: outboxActionLabels[entry.actionType],
      }));
    });

  products
    .filter((product) => product.active && product.stock <= Math.max(0, product.minStock ?? 0))
    .forEach((product) => {
      notifications.push(createNotification({
        createdAt: product.updatedAt ?? now.toISOString(),
        detail: `${product.stock} ${product.unit}; minimo ${product.minStock ?? 0}.`,
        entityId: product.id,
        kind: 'critical_stock',
        now,
        severity: product.stock <= 0 ? 'critical' : 'high',
        target: 'products',
        title: `Stock critico: ${product.name}`,
      }));
    });

  if (activeCashShift) {
    notifications.push(createNotification({
      createdAt: activeCashShift.openedAt,
      detail: `Turno ${activeCashShift.businessDate} abierto por ${activeCashShift.openedBy}.`,
      entityId: activeCashShift.id,
      kind: 'cash_shift_open',
      now,
      severity: 'low',
      target: 'cash',
      title: 'Caja abierta',
    }));
  }

  observabilitySignals.forEach((signal) => {
    notifications.push(createNotification({
      createdAt: signal.createdAt,
      detail: signal.detail,
      entityId: signal.entityId,
      kind: signal.kind === 'critical_stock' ? 'critical_stock' : 'business_observability',
      now,
      severity: signal.severity,
      target: observabilityTargetMap[signal.kind],
      title: signal.title,
    }));
  });

  const sortedNotifications = notifications.sort(
    (first, second) =>
      severityRank[first.severity] - severityRank[second.severity] ||
      parseTime(second.createdAt) - parseTime(first.createdAt),
  );

  return {
    generatedAt: now.toISOString(),
    notifications: sortedNotifications,
    summary: {
      approvalPendingCount: sortedNotifications.filter((notification) => notification.kind === 'approval_pending').length,
      businessObservabilityCount: sortedNotifications.filter((notification) => notification.kind === 'business_observability').length,
      cashShiftOpenCount: sortedNotifications.filter((notification) => notification.kind === 'cash_shift_open').length,
      claimOpenCount: sortedNotifications.filter((notification) => notification.kind === 'claim_open').length,
      criticalCount: sortedNotifications.filter((notification) => notification.severity === 'critical').length,
      criticalStockCount: sortedNotifications.filter((notification) => notification.kind === 'critical_stock').length,
      highCount: sortedNotifications.filter((notification) => notification.severity === 'high').length,
      newOrderCount: sortedNotifications.filter((notification) => notification.kind === 'new_order').length,
      paymentReviewCount: sortedNotifications.filter((notification) => notification.kind === 'payment_review').length,
      snapshotStaleCount: sortedNotifications.filter((notification) => notification.title === 'Snapshot vencido').length,
      syncConflictCount: sortedNotifications.filter((notification) => notification.kind === 'sync_conflict').length,
      total: sortedNotifications.length,
    },
  };
};
