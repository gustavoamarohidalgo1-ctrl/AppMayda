import type { AdminOrder } from '../services/adminOrderService';
import type {
  OutboxActionType,
  OutboxEntry,
  OutboxPriority,
  OutboxStatus,
} from './outbox';
import {
  getOutboxActionLabel,
  getOutboxPriorityLabel,
  getOutboxStatusLabel,
  isOutboxConflictError,
  shouldAttemptOutboxEntry,
  sortOutboxEntriesForDisplay,
} from './outbox';
import type { SyncEvent } from './syncCenter';

export type OfflineFirstState = 'conflict' | 'failed' | 'local' | 'pending' | 'synced' | 'syncing';
export type OfflineFirstTone = 'blue' | 'green' | 'neutral' | 'red' | 'yellow';

export type OfflineFirstQueueLine = {
  actionLabel: string;
  actionType: OutboxActionType;
  attemptCount: number;
  canRetryNow: boolean;
  detail: string;
  entityId: string;
  id: string;
  lastError?: string;
  nextAttemptAt: string;
  priority: OutboxPriority;
  priorityLabel: string;
  status: OutboxStatus;
  statusLabel: string;
  waitMs: number;
};

export type OfflineFirstConflictLine = OfflineFirstQueueLine & {
  conflictReason: string;
  suggestedResolution: 'discard_local' | 'manual_review' | 'retry' | 'use_local';
};

export type OfflineFirstRecentError = {
  createdAt: string;
  detail: string;
  domain: string;
  entityId?: string;
  id: string;
  message: string;
};

export type OfflineFirstReport = {
  conflicts: OfflineFirstConflictLine[];
  generatedAt: string;
  healthLabel: string;
  healthTone: OfflineFirstTone;
  queue: OfflineFirstQueueLine[];
  recentErrors: OfflineFirstRecentError[];
  retryPlan: OfflineFirstQueueLine[];
  statusCounts: Record<OfflineFirstState, number>;
  summary: {
    conflictOperations: number;
    failedOperations: number;
    inventoryConflictCount: number;
    localOrderCount: number;
    localPaymentProofCount: number;
    pendingOperations: number;
    readyForRetryCount: number;
    syncedOrderCount: number;
    totalPendingSurface: number;
  };
};

const pendingOutboxStatuses = new Set<OutboxStatus>(['conflict', 'failed', 'queued', 'syncing']);
const localOrderStatuses = new Set(['failed', 'local', 'queued', 'syncing']);

const toOfflineState = (entry: OutboxEntry): OfflineFirstState => {
  if (entry.status === 'conflict') {
    return 'conflict';
  }

  if (entry.status === 'failed') {
    return 'failed';
  }

  if (entry.status === 'syncing') {
    return 'syncing';
  }

  if (entry.status === 'queued') {
    return 'pending';
  }

  return 'synced';
};

const createEmptyCounts = (): Record<OfflineFirstState, number> => ({
  conflict: 0,
  failed: 0,
  local: 0,
  pending: 0,
  synced: 0,
  syncing: 0,
});

const createQueueDetail = (entry: OutboxEntry) => {
  const attempts = entry.attemptCount === 1 ? '1 intento' : `${entry.attemptCount} intentos`;

  return `${getOutboxActionLabel(entry.actionType)} · ${attempts}`;
};

const toQueueLine = (entry: OutboxEntry, now: Date): OfflineFirstQueueLine => {
  const nextAttemptTime = Date.parse(entry.nextAttemptAt);
  const waitMs = Number.isNaN(nextAttemptTime) ? 0 : Math.max(0, nextAttemptTime - now.getTime());

  return {
    actionLabel: getOutboxActionLabel(entry.actionType),
    actionType: entry.actionType,
    attemptCount: entry.attemptCount,
    canRetryNow: shouldAttemptOutboxEntry(entry, now),
    detail: createQueueDetail(entry),
    entityId: entry.entityId,
    id: entry.id,
    lastError: entry.lastError,
    nextAttemptAt: entry.nextAttemptAt,
    priority: entry.priority,
    priorityLabel: getOutboxPriorityLabel(entry.priority),
    status: entry.status,
    statusLabel: getOutboxStatusLabel(entry.status),
    waitMs,
  };
};

const getSuggestedConflictResolution = (
  entry: OutboxEntry,
): OfflineFirstConflictLine['suggestedResolution'] => {
  const message = `${entry.conflictReason ?? ''} ${entry.lastError ?? ''}`.toLowerCase();

  if (entry.actionType === 'customer_order_create' && /duplicate/.test(message)) {
    return 'discard_local';
  }

  if (entry.actionType === 'admin_stock_adjustment') {
    return 'manual_review';
  }

  if (entry.actionType === 'admin_product_patch' || entry.actionType === 'admin_product_upsert') {
    return 'use_local';
  }

  return 'retry';
};

const isLocalOrder = (order: AdminOrder) =>
  order.syncStatus ? localOrderStatuses.has(order.syncStatus) : false;

export const buildOfflineFirstReport = ({
  now = new Date(),
  orders,
  outboxEntries,
  syncEvents = [],
}: {
  now?: Date;
  orders: AdminOrder[];
  outboxEntries: OutboxEntry[];
  syncEvents?: SyncEvent[];
}): OfflineFirstReport => {
  const statusCounts = createEmptyCounts();
  const pendingOutboxEntries = sortOutboxEntriesForDisplay(outboxEntries, now).filter((entry) =>
    pendingOutboxStatuses.has(entry.status),
  );
  const queue = pendingOutboxEntries.map((entry) => toQueueLine(entry, now));
  const conflicts = pendingOutboxEntries
    .filter((entry) => entry.status === 'conflict' || isOutboxConflictError(entry.lastError ?? entry.conflictReason ?? ''))
    .map((entry) => ({
      ...toQueueLine(entry, now),
      conflictReason: entry.conflictReason ?? entry.lastError ?? 'Conflicto pendiente de revision.',
      suggestedResolution: getSuggestedConflictResolution(entry),
    }));
  const retryPlan = queue.filter((entry) => entry.canRetryNow && entry.status !== 'conflict');
  const localOrders = orders.filter(isLocalOrder);
  const syncedOrders = orders.filter((order) => (order.syncStatus ?? 'synced') === 'synced');

  outboxEntries.forEach((entry) => {
    statusCounts[toOfflineState(entry)] += 1;
  });
  statusCounts.local += localOrders.length;
  statusCounts.synced += syncedOrders.length;

  const recentErrors = syncEvents
    .filter((event) => event.level === 'error' || event.level === 'warning')
    .sort((first, second) => Date.parse(second.createdAt) - Date.parse(first.createdAt))
    .slice(0, 6)
    .map((event) => ({
      createdAt: event.createdAt,
      detail: event.detail ?? event.message,
      domain: event.domain,
      entityId: event.entityId,
      id: event.id,
      message: event.message,
    }));

  const inventoryConflictCount = pendingOutboxEntries.filter(
    (entry) => entry.actionType === 'admin_stock_adjustment' && (entry.status === 'conflict' || entry.status === 'failed'),
  ).length;
  const localPaymentProofCount = pendingOutboxEntries.filter(
    (entry) => entry.actionType === 'customer_payment_proof_upload',
  ).length;
  const failedOperations = pendingOutboxEntries.filter((entry) => entry.status === 'failed').length;
  const pendingOperations = pendingOutboxEntries.filter((entry) => entry.status === 'queued' || entry.status === 'syncing').length;
  const conflictOperations = conflicts.length;
  const totalPendingSurface =
    localOrders.length +
    localPaymentProofCount +
    inventoryConflictCount +
    failedOperations +
    pendingOperations +
    conflictOperations;
  const healthTone: OfflineFirstTone =
    conflictOperations > 0 || failedOperations > 0
      ? 'red'
      : pendingOperations > 0 || localOrders.length > 0
        ? 'yellow'
        : orders.length > 0 || outboxEntries.length > 0
          ? 'green'
          : 'neutral';
  const healthLabel =
    healthTone === 'red'
      ? 'Requiere conciliacion'
      : healthTone === 'yellow'
        ? 'Offline activo'
        : healthTone === 'green'
          ? 'Todo sincronizado'
          : 'Sin actividad offline';

  return {
    conflicts,
    generatedAt: now.toISOString(),
    healthLabel,
    healthTone,
    queue,
    recentErrors,
    retryPlan,
    statusCounts,
    summary: {
      conflictOperations,
      failedOperations,
      inventoryConflictCount,
      localOrderCount: localOrders.length,
      localPaymentProofCount,
      pendingOperations,
      readyForRetryCount: retryPlan.length,
      syncedOrderCount: syncedOrders.length,
      totalPendingSurface,
    },
  };
};
