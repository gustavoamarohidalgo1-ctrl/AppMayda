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
  localSnapshot?: unknown;
  nextAttemptAt: string;
  payload: Payload;
  priority: OutboxPriority;
  remoteActor?: string;
  remoteSnapshot?: unknown;
  remoteUpdatedAt?: string;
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

export const outboxActionLabels: Record<OutboxActionType, string> = {
  admin_cash_close: 'Cierre de caja',
  admin_courier_assignment: 'Asignacion de repartidor',
  admin_customer_note: 'Nota de cliente',
  admin_order_status_change: 'Estado de pedido',
  admin_payment_status_change: 'Estado de pago',
  admin_product_patch: 'Edicion de producto',
  admin_product_upsert: 'Producto nuevo',
  admin_purchase_entry: 'Entrada de mercaderia',
  admin_stock_adjustment: 'Ajuste de stock',
  customer_order_create: 'Pedido cliente',
  customer_payment_proof_upload: 'Comprobante de pago',
};

export const outboxStatusLabels: Record<OutboxStatus, string> = {
  conflict: 'Conflicto',
  failed: 'Fallido',
  queued: 'En cola',
  synced: 'Sincronizado',
  syncing: 'Sincronizando',
};

export const outboxPriorityLabels: Record<OutboxPriority, string> = {
  high: 'Alta',
  low: 'Baja',
  normal: 'Normal',
};

export const outboxStatusTones: Record<OutboxStatus, 'blue' | 'green' | 'neutral' | 'red' | 'yellow'> = {
  conflict: 'red',
  failed: 'red',
  queued: 'yellow',
  synced: 'green',
  syncing: 'blue',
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

export const getOutboxActionLabel = (actionType: OutboxActionType) =>
  outboxActionLabels[actionType] ?? actionType;

export const getOutboxActionOfflineExplanation = (actionType: OutboxActionType) => {
  const explanations: Record<OutboxActionType, string> = {
    admin_cash_close: 'Queda retenido porque afecta caja y reportes; sincroniza antes de cerrar el dia definitivo.',
    admin_courier_assignment: 'La asignacion queda local hasta que Supabase confirme al repartidor.',
    admin_customer_note: 'La nota se guarda localmente y se subira al CRM cuando vuelva la conexion.',
    admin_order_status_change: 'El estado del pedido se conserva en cola para mantener el orden de cambios.',
    admin_payment_status_change: 'El cambio de pago queda pendiente porque afecta conciliacion y caja.',
    admin_product_patch: 'La edicion queda local y se validara contra la version remota antes de aplicar.',
    admin_product_upsert: 'El producto nuevo queda local hasta que pueda crearse en Supabase.',
    admin_purchase_entry: 'La compra queda en cola porque mueve inventario, caja y cuentas por pagar.',
    admin_stock_adjustment: 'El ajuste queda pendiente para evitar diferencias con inventario remoto.',
    customer_order_create: 'El pedido del cliente se guardo localmente y espera subida a Supabase.',
    customer_payment_proof_upload: 'El comprobante espera conexion para subir el archivo y asociarlo al pedido.',
  };

  return explanations[actionType] ?? 'La accion se mantiene local hasta recuperar conexion remota.';
};

export const getOutboxEntryRetryLabel = (entry: Pick<OutboxEntry, 'actionType'>) => {
  if (entry.actionType === 'admin_order_status_change' || entry.actionType === 'admin_payment_status_change' || entry.actionType === 'customer_order_create') {
    return 'Sincronizar este pedido';
  }

  if (entry.actionType === 'admin_product_patch' || entry.actionType === 'admin_product_upsert' || entry.actionType === 'admin_stock_adjustment') {
    return 'Sincronizar este producto';
  }

  if (entry.actionType === 'admin_cash_close') {
    return 'Sincronizar este cierre';
  }

  return 'Sincronizar esta accion';
};

export const getOutboxStatusLabel = (status: OutboxStatus) =>
  outboxStatusLabels[status] ?? status;

export const getOutboxPriorityLabel = (priority: OutboxPriority) =>
  outboxPriorityLabels[priority] ?? priority;

export const getOutboxStatusTone = (status: OutboxStatus) =>
  outboxStatusTones[status] ?? 'neutral';

export const isOutboxEntryPending = (entry: OutboxEntry) =>
  entry.status === 'queued' || entry.status === 'failed' || entry.status === 'syncing' || entry.status === 'conflict';

export const sortOutboxEntriesForDisplay = (entries: OutboxEntry[], now = new Date()) =>
  [...entries]
    .filter(isOutboxEntryPending)
    .sort((first, second) => {
      const statusRank: Record<OutboxStatus, number> = {
        conflict: 0,
        failed: 1,
        queued: 2,
        syncing: 3,
        synced: 4,
      };
      const statusDelta = statusRank[first.status] - statusRank[second.status];

      if (statusDelta !== 0) {
        return statusDelta;
      }

      const firstReady = shouldAttemptOutboxEntry(first, now) ? 0 : 1;
      const secondReady = shouldAttemptOutboxEntry(second, now) ? 0 : 1;

      if (firstReady !== secondReady) {
        return firstReady - secondReady;
      }

      const priorityDelta = priorityRank[first.priority] - priorityRank[second.priority];

      if (priorityDelta !== 0) {
        return priorityDelta;
      }

      return Date.parse(first.nextAttemptAt) - Date.parse(second.nextAttemptAt);
    });
