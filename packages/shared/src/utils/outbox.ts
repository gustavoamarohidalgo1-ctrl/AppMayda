export type OutboxActionType =
  | 'admin_cash_close'
  | 'admin_courier_assignment'
  | 'admin_customer_note'
  | 'admin_order_status_change'
  | 'admin_payment_status_change'
  | 'admin_product_patch'
  | 'admin_product_upsert'
  | 'admin_purchase_entry'
  | 'admin_stock_adjustment'
  | 'customer_order_create'
  | 'customer_payment_proof_upload';

export type OutboxPriority = 'high' | 'low' | 'normal';
export type OutboxStatus = 'conflict' | 'failed' | 'queued' | 'synced' | 'syncing';
export type OutboxConflictResolution = 'discard' | 'manual' | 'retry' | 'use_local';

export type OutboxEntry<Payload = unknown> = {
  actionType: OutboxActionType;
  attemptCount: number;
  conflictReason?: string;
  createdAt: string;
  entityId: string;
  id: string;
  lastAttemptAt?: string;
  lastError?: string;
  nextAttemptAt: string;
  payload: Payload;
  priority: OutboxPriority;
  status: OutboxStatus;
  updatedAt: string;
};

export type OutboxSummary = {
  conflictCount: number;
  failedCount: number;
  queuedCount: number;
  readyCount: number;
  syncingCount: number;
  total: number;
};

export const OUTBOX_STALE_SYNCING_MS = 2 * 60 * 1000;

const priorityRank: Record<OutboxPriority, number> = {
  high: 0,
  normal: 1,
  low: 2,
};

const sequentialOutboxActions = new Set<OutboxActionType>([
  'admin_order_status_change',
  'admin_payment_status_change',
  'admin_stock_adjustment',
]);

export const calculateOutboxBackoffMs = (attemptCount: number) => {
  const safeAttemptCount = Math.max(0, attemptCount);
  const exponentialDelay = 2 ** safeAttemptCount * 1000;

  return Math.min(exponentialDelay, 5 * 60 * 1000);
};

export const isSequentialOutboxAction = (actionType: OutboxActionType) =>
  sequentialOutboxActions.has(actionType);

export const shouldReplaceOutboxEntry = (actionType: OutboxActionType) =>
  !isSequentialOutboxAction(actionType);

export const createOutboxEntry = <Payload>({
  actionType,
  entityId,
  now = new Date(),
  operationId,
  payload,
  priority = 'normal',
}: {
  actionType: OutboxActionType;
  entityId: string;
  now?: Date;
  operationId?: string;
  payload: Payload;
  priority?: OutboxPriority;
}): OutboxEntry<Payload> => {
  const timestamp = now.toISOString();
  const stableId = `${actionType}-${entityId}`;
  const sequentialId = `${stableId}-${operationId ?? `${now.getTime()}-${Math.random().toString(36).slice(2, 8)}`}`;

  return {
    actionType,
    attemptCount: 0,
    createdAt: timestamp,
    entityId,
    id: isSequentialOutboxAction(actionType) ? sequentialId : stableId,
    nextAttemptAt: timestamp,
    payload,
    priority,
    status: 'queued',
    updatedAt: timestamp,
  };
};

export const shouldAttemptOutboxEntry = (entry: OutboxEntry, now = new Date()) => {
  if (entry.status !== 'queued' && entry.status !== 'failed') {
    return false;
  }

  return Date.parse(entry.nextAttemptAt) <= now.getTime();
};

export const recoverStaleSyncingEntries = (
  entries: OutboxEntry[],
  now = new Date(),
  staleSyncingMs = OUTBOX_STALE_SYNCING_MS,
) => {
  const timestamp = now.toISOString();

  return entries.map((entry) => {
    if (entry.status !== 'syncing') {
      return entry;
    }

    const lastAttemptTime = Date.parse(entry.lastAttemptAt ?? entry.updatedAt ?? entry.createdAt);
    const isStale = Number.isNaN(lastAttemptTime) || now.getTime() - lastAttemptTime >= staleSyncingMs;

    if (!isStale) {
      return entry;
    }

    return {
      ...entry,
      lastError: entry.lastError ?? 'Reintento automatico despues de sincronizacion interrumpida.',
      nextAttemptAt: timestamp,
      status: 'failed' as const,
      updatedAt: timestamp,
    };
  });
};

export const markOutboxAttemptFailed = <Payload>(
  entry: OutboxEntry<Payload>,
  error: string,
  now = new Date(),
): OutboxEntry<Payload> => {
  const attemptCount = entry.attemptCount + 1;
  const lastAttemptAt = now.toISOString();
  const nextAttemptAt = new Date(now.getTime() + calculateOutboxBackoffMs(attemptCount)).toISOString();

  return {
    ...entry,
    attemptCount,
    lastAttemptAt,
    lastError: error,
    nextAttemptAt,
    status: 'failed',
    updatedAt: lastAttemptAt,
  };
};

export const markOutboxAttemptStarted = <Payload>(entry: OutboxEntry<Payload>, now = new Date()): OutboxEntry<Payload> => {
  const timestamp = now.toISOString();

  return {
    ...entry,
    lastAttemptAt: timestamp,
    status: 'syncing',
    updatedAt: timestamp,
  };
};

export const markOutboxAttemptSynced = <Payload>(entry: OutboxEntry<Payload>, now = new Date()): OutboxEntry<Payload> => {
  const timestamp = now.toISOString();

  return {
    ...entry,
    lastAttemptAt: timestamp,
    lastError: undefined,
    nextAttemptAt: timestamp,
    status: 'synced',
    updatedAt: timestamp,
  };
};

export const markOutboxConflict = <Payload>(
  entry: OutboxEntry<Payload>,
  conflictReason: string,
  now = new Date(),
): OutboxEntry<Payload> => {
  const timestamp = now.toISOString();

  return {
    ...entry,
    conflictReason,
    lastAttemptAt: timestamp,
    lastError: conflictReason,
    status: 'conflict',
    updatedAt: timestamp,
  };
};

export const markOutboxRetryNow = <Payload>(
  entry: OutboxEntry<Payload>,
  now = new Date(),
): OutboxEntry<Payload> => {
  const timestamp = now.toISOString();

  return {
    ...entry,
    conflictReason: undefined,
    lastError: undefined,
    nextAttemptAt: timestamp,
    status: 'queued',
    updatedAt: timestamp,
  };
};

export const markOutboxManualResolution = <Payload>(
  entry: OutboxEntry<Payload>,
  note = 'Resolucion manual pendiente.',
  now = new Date(),
): OutboxEntry<Payload> => {
  const timestamp = now.toISOString();

  return {
    ...entry,
    conflictReason: note,
    lastError: note,
    status: 'conflict',
    updatedAt: timestamp,
  };
};

export const applyOutboxConflictResolution = (
  entries: OutboxEntry[],
  entryId: string,
  resolution: OutboxConflictResolution,
  now = new Date(),
) => {
  if (resolution === 'discard' || resolution === 'use_local') {
    return entries.filter((entry) => entry.id !== entryId);
  }

  if (resolution === 'retry') {
    return entries.map((entry) =>
      entry.id === entryId ? markOutboxRetryNow(entry, now) : entry,
    );
  }

  return entries.map((entry) =>
    entry.id === entryId ? markOutboxManualResolution(entry, 'Resolucion manual solicitada desde admin.', now) : entry,
  );
};

export const summarizeOutboxEntries = (entries: OutboxEntry[], now = new Date()): OutboxSummary => {
  const readyCount = entries.filter((entry) => shouldAttemptOutboxEntry(entry, now)).length;

  return {
    conflictCount: entries.filter((entry) => entry.status === 'conflict').length,
    failedCount: entries.filter((entry) => entry.status === 'failed').length,
    queuedCount: entries.filter((entry) => entry.status === 'queued').length,
    readyCount,
    syncingCount: entries.filter((entry) => entry.status === 'syncing').length,
    total: entries.length,
  };
};

export const sortOutboxEntriesForAttempt = (entries: OutboxEntry[], now = new Date()) =>
  entries
    .filter((entry) => shouldAttemptOutboxEntry(entry, now))
    .sort((first, second) => {
      const priorityDelta = priorityRank[first.priority] - priorityRank[second.priority];

      if (priorityDelta !== 0) {
        return priorityDelta;
      }

      return Date.parse(first.createdAt) - Date.parse(second.createdAt);
    });

export const isOutboxConflictError = (errorMessage: string) =>
  /conflict|duplicate|not_found|invalid_order_status_transition|product_changed_since_loaded|product_not_found|order_not_found|insufficient_admin_role|invalid_purchase_quantity/i.test(errorMessage);
