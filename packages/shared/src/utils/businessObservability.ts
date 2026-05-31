import type { AdminOrder } from '../services/adminOrderService';
import type { CashClosure } from '../services/cashCloseService';
import type { Product } from '../types/shop';
import { DEFAULT_STORE_ID, isSameStore, normalizeStoreId } from './multiStore';
import type { ReportSnapshot } from './reportSnapshots';

export type BusinessObservabilityKind =
  | 'cash_difference'
  | 'critical_stock'
  | 'delayed_order'
  | 'snapshot_stale'
  | 'stuck_payment'
  | 'unassigned_order';

export type BusinessObservabilitySeverity = 'critical' | 'high' | 'medium' | 'low';

export type BusinessObservabilitySignal = {
  ageMinutes: number;
  createdAt: string;
  detail: string;
  entityId: string;
  id: string;
  kind: BusinessObservabilityKind;
  severity: BusinessObservabilitySeverity;
  storeId: string;
  title: string;
};

export type BusinessObservabilityPanel = {
  generatedAt: string;
  signals: BusinessObservabilitySignal[];
  summary: {
    cashDifferenceCount: number;
    criticalCount: number;
    criticalStockCount: number;
    delayedOrderCount: number;
    highCount: number;
    snapshotStaleCount: number;
    stuckPaymentCount: number;
    total: number;
    unassignedOrderCount: number;
  };
};

const activeStatuses = new Set<AdminOrder['status']>(['pending', 'confirmed', 'ready']);
const digitalMethods = new Set(['Yape', 'Plin']);

const parseTime = (value?: string) => {
  const timestamp = Date.parse(value ?? '');

  return Number.isNaN(timestamp) ? 0 : timestamp;
};

const getAgeMinutes = (createdAt: string, now: Date) =>
  Math.max(0, Math.floor((now.getTime() - parseTime(createdAt)) / 60000));

const createSignal = ({
  createdAt,
  detail,
  entityId,
  kind,
  now,
  severity,
  storeId,
  title,
}: Omit<BusinessObservabilitySignal, 'ageMinutes' | 'id'> & { now: Date }): BusinessObservabilitySignal => ({
  ageMinutes: getAgeMinutes(createdAt, now),
  createdAt,
  detail,
  entityId,
  id: `business-${kind}-${normalizeStoreId(storeId)}-${entityId}`,
  kind,
  severity,
  storeId: normalizeStoreId(storeId),
  title,
});

const isOrderDelayed = (order: AdminOrder, now: Date, delayedOrderMinutes: number, readyDelayMinutes: number) => {
  if (!activeStatuses.has(order.status)) {
    return false;
  }

  const ageMinutes = getAgeMinutes(order.createdAt, now);

  return order.status === 'ready'
    ? ageMinutes >= readyDelayMinutes
    : ageMinutes >= delayedOrderMinutes;
};

export const buildBusinessObservabilityPanel = ({
  cashClosures = [],
  cashDifferenceThreshold = 1,
  delayedOrderMinutes = 45,
  now = new Date(),
  orders = [],
  paymentStuckMinutes = 30,
  products = [],
  readyDelayMinutes = 20,
  snapshotStaleHours = 25,
  snapshots = [],
  storeId,
  unassignedOrderMinutes = 15,
}: {
  cashClosures?: CashClosure[];
  cashDifferenceThreshold?: number;
  delayedOrderMinutes?: number;
  now?: Date;
  orders?: AdminOrder[];
  paymentStuckMinutes?: number;
  products?: Product[];
  readyDelayMinutes?: number;
  snapshotStaleHours?: number;
  snapshots?: ReportSnapshot[];
  storeId?: string;
  unassignedOrderMinutes?: number;
}): BusinessObservabilityPanel => {
  const normalizedStoreId = normalizeStoreId(storeId ?? DEFAULT_STORE_ID);
  const signals: BusinessObservabilitySignal[] = [];
  const scopedOrders = orders.filter((order) => isSameStore(order.storeId, normalizedStoreId));
  const scopedProducts = products.filter((product) => isSameStore(product.storeId, normalizedStoreId));
  const scopedClosures = cashClosures.filter((closure) => isSameStore(closure.storeId, normalizedStoreId));
  const scopedSnapshots = snapshots.filter((snapshot) => isSameStore(snapshot.storeId, normalizedStoreId));

  scopedOrders
    .filter((order) => isOrderDelayed(order, now, delayedOrderMinutes, readyDelayMinutes))
    .forEach((order) => {
      signals.push(createSignal({
        createdAt: order.createdAt,
        detail: `${order.customerName} lleva ${getAgeMinutes(order.createdAt, now)} min en ${order.status}.`,
        entityId: order.id,
        kind: 'delayed_order',
        now,
        severity: order.status === 'ready' ? 'high' : 'critical',
        storeId: normalizeStoreId(order.storeId),
        title: `Pedido demorado ${order.id}`,
      }));
    });

  scopedOrders
    .filter((order) =>
      digitalMethods.has(order.paymentMethod) &&
      (order.paymentStatus === 'review_required' ||
        (order.paymentStatus === 'pending' &&
          getAgeMinutes(order.paymentProofSubmittedAt ?? order.createdAt, now) >= paymentStuckMinutes)),
    )
    .forEach((order) => {
      signals.push(createSignal({
        createdAt: order.paymentProofSubmittedAt ?? order.createdAt,
        detail: `${order.paymentMethod} esta ${order.paymentStatus}; revisar operacion antes de despacho.`,
        entityId: order.id,
        kind: 'stuck_payment',
        now,
        severity: order.paymentStatus === 'review_required' ? 'critical' : 'high',
        storeId: normalizeStoreId(order.storeId),
        title: `Pago atascado ${order.id}`,
      }));
    });

  scopedProducts
    .filter((product) => product.active !== false && product.stock <= (product.minStock ?? 5))
    .forEach((product) => {
      signals.push(createSignal({
        createdAt: product.updatedAt ?? now.toISOString(),
        detail: `${product.stock} ${product.unit}; minimo ${product.minStock ?? 5}.`,
        entityId: product.id,
        kind: 'critical_stock',
        now,
        severity: product.stock <= 0 ? 'critical' : 'high',
        storeId: normalizeStoreId(product.storeId),
        title: `Stock critico: ${product.name}`,
      }));
    });

  scopedClosures
    .filter((closure) => Math.abs(closure.difference) >= cashDifferenceThreshold)
    .forEach((closure) => {
      signals.push(createSignal({
        createdAt: closure.closedAt,
        detail: `Diferencia S/ ${closure.difference.toFixed(2)} en ${closure.businessDate}.`,
        entityId: closure.id,
        kind: 'cash_difference',
        now,
        severity: Math.abs(closure.difference) >= cashDifferenceThreshold * 5 ? 'critical' : 'high',
        storeId: normalizeStoreId(closure.storeId),
        title: 'Caja descuadrada',
      }));
    });

  scopedOrders
    .filter((order) =>
      activeStatuses.has(order.status) &&
      order.deliveryMethod === 'delivery' &&
      !order.courierEmail &&
      getAgeMinutes(order.createdAt, now) >= unassignedOrderMinutes,
    )
    .forEach((order) => {
      signals.push(createSignal({
        createdAt: order.createdAt,
        detail: `${order.customerName} sigue sin repartidor asignado.`,
        entityId: order.id,
        kind: 'unassigned_order',
        now,
        severity: 'medium',
        storeId: normalizeStoreId(order.storeId),
        title: `Pedido sin repartidor ${order.id}`,
      }));
    });

  const latestSnapshot = [...scopedSnapshots].sort(
    (first, second) => parseTime(second.generatedAt) - parseTime(first.generatedAt),
  )[0];
  const snapshotAgeHours = latestSnapshot
    ? getAgeMinutes(latestSnapshot.generatedAt, now) / 60
    : Number.POSITIVE_INFINITY;

  if (!latestSnapshot || snapshotAgeHours >= snapshotStaleHours) {
    signals.push(createSignal({
      createdAt: latestSnapshot?.generatedAt ?? now.toISOString(),
      detail: latestSnapshot
        ? `Ultimo snapshot hace ${Math.floor(snapshotAgeHours)} h.`
        : 'No hay snapshot generado para esta tienda.',
      entityId: latestSnapshot?.id ?? normalizedStoreId,
      kind: 'snapshot_stale',
      now,
      severity: latestSnapshot ? 'medium' : 'high',
      storeId: normalizedStoreId,
      title: 'Snapshot vencido',
    }));
  }

  const sortedSignals = signals.sort(
    (first, second) =>
      severityScore(first.severity) - severityScore(second.severity) ||
      parseTime(second.createdAt) - parseTime(first.createdAt),
  );

  return {
    generatedAt: now.toISOString(),
    signals: sortedSignals,
    summary: {
      cashDifferenceCount: sortedSignals.filter((signal) => signal.kind === 'cash_difference').length,
      criticalCount: sortedSignals.filter((signal) => signal.severity === 'critical').length,
      criticalStockCount: sortedSignals.filter((signal) => signal.kind === 'critical_stock').length,
      delayedOrderCount: sortedSignals.filter((signal) => signal.kind === 'delayed_order').length,
      highCount: sortedSignals.filter((signal) => signal.severity === 'high').length,
      snapshotStaleCount: sortedSignals.filter((signal) => signal.kind === 'snapshot_stale').length,
      stuckPaymentCount: sortedSignals.filter((signal) => signal.kind === 'stuck_payment').length,
      total: sortedSignals.length,
      unassignedOrderCount: sortedSignals.filter((signal) => signal.kind === 'unassigned_order').length,
    },
  };
};

const severityScore = (severity: BusinessObservabilitySeverity) => {
  if (severity === 'critical') {
    return 0;
  }

  if (severity === 'high') {
    return 1;
  }

  if (severity === 'medium') {
    return 2;
  }

  return 3;
};
