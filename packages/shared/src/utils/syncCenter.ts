import type { OrderSyncStatus } from '../types/shop';

export type SyncEventLevel = 'error' | 'info' | 'success' | 'warning';
export type SyncEventDomain = 'admin-orders' | 'customer-orders';

export type SyncEvent = {
  createdAt: string;
  detail?: string;
  domain: SyncEventDomain;
  entityId?: string;
  id: string;
  level: SyncEventLevel;
  message: string;
};

export type SyncTrackableOrder = {
  createdAt?: string;
  id: string;
  lastSyncAttemptAt?: string;
  syncError?: string;
  syncStatus?: OrderSyncStatus;
};

export type SyncSummary = {
  activeCount: number;
  counts: Record<OrderSyncStatus, number>;
  failedCount: number;
  healthLabel: string;
  healthTone: 'blue' | 'green' | 'neutral' | 'red' | 'yellow';
  needsAttentionCount: number;
  total: number;
};

export const emptySyncCounts = (): Record<OrderSyncStatus, number> => ({
  failed: 0,
  local: 0,
  queued: 0,
  synced: 0,
  syncing: 0,
});

export const calculateOrderSyncSummary = (orders: SyncTrackableOrder[]): SyncSummary => {
  const counts = emptySyncCounts();

  orders.forEach((order) => {
    const status = order.syncStatus ?? 'synced';
    counts[status] += 1;
  });

  const failedCount = counts.failed;
  const activeCount = counts.queued + counts.syncing;
  const needsAttentionCount = counts.failed + counts.queued + counts.syncing;

  if (failedCount > 0) {
    return {
      activeCount,
      counts,
      failedCount,
      healthLabel: 'Requiere revision',
      healthTone: 'red',
      needsAttentionCount,
      total: orders.length,
    };
  }

  if (activeCount > 0) {
    return {
      activeCount,
      counts,
      failedCount,
      healthLabel: 'Sincronizando',
      healthTone: 'yellow',
      needsAttentionCount,
      total: orders.length,
    };
  }

  if (counts.local > 0) {
    return {
      activeCount,
      counts,
      failedCount,
      healthLabel: 'Modo local',
      healthTone: 'blue',
      needsAttentionCount,
      total: orders.length,
    };
  }

  return {
    activeCount,
    counts,
    failedCount,
    healthLabel: orders.length > 0 ? 'Todo sincronizado' : 'Sin pedidos',
    healthTone: orders.length > 0 ? 'green' : 'neutral',
    needsAttentionCount,
    total: orders.length,
  };
};

export const getReadableSyncError = (error: unknown) => {
  if (error instanceof Error && error.message.trim()) {
    return error.message.trim();
  }

  if (typeof error === 'string' && error.trim()) {
    return error.trim();
  }

  return 'No se pudo sincronizar. Revisa la conexion o los permisos de Supabase.';
};

const permanentCustomerOrderErrors = [
  'duplicate_order_id',
  'duplicate_payment_operation_number',
  'invalid_customer_name',
  'invalid_customer_phone',
  'invalid_delivery_method',
  'invalid_delivery_zone',
  'invalid_discount',
  'invalid_order_items',
  'invalid_payment_method',
  'invalid_payment_status',
  'invalid_payment_timing',
  'invalid_product',
  'not_enough_stock',
];

const retryableErrorSignals = [
  'aborterror',
  'connection lost',
  'eai_again',
  'econnreset',
  'enotfound',
  'etimedout',
  'failed to fetch',
  'internet',
  'network request failed',
  'offline',
  'timeout',
  'timed out',
];

export const isRetryableCustomerOrderSyncError = (error: unknown) => {
  const message = getReadableSyncError(error).toLowerCase();

  if (permanentCustomerOrderErrors.some((errorCode) => message.includes(errorCode))) {
    return false;
  }

  const statusMatch = message.match(/\b(?:status|with)\s+(4\d\d|5\d\d)\b/);
  const statusCode = statusMatch ? Number(statusMatch[1]) : undefined;

  if (statusCode && (statusCode >= 500 || statusCode === 408 || statusCode === 429)) {
    return true;
  }

  if (statusCode && statusCode >= 400) {
    return false;
  }

  return retryableErrorSignals.some((signal) => message.includes(signal));
};

export const createSyncEvent = ({
  detail,
  domain,
  entityId,
  level,
  message,
  now = new Date(),
}: {
  detail?: string;
  domain: SyncEventDomain;
  entityId?: string;
  level: SyncEventLevel;
  message: string;
  now?: Date;
}): SyncEvent => ({
  createdAt: now.toISOString(),
  detail,
  domain,
  entityId,
  id: `sync-${now.getTime()}-${Math.random().toString(36).slice(2, 8)}`,
  level,
  message,
});
