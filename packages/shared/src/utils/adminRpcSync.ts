import type { OrderStatus, PaymentStatus } from '../types/shop';
import { normalizeStoreId } from './multiStore';

export type AdminRpcRequestOptions = {
  body?: unknown;
  headers?: Record<string, string>;
  method?: 'DELETE' | 'GET' | 'PATCH' | 'POST';
};

export type AdminRpcOutboxAction =
  | 'admin_cash_close'
  | 'admin_courier_assignment'
  | 'admin_order_status_change'
  | 'admin_payment_status_change'
  | 'admin_stock_adjustment';

export type AdminRpcSyncResult = {
  action: AdminRpcOutboxAction;
  error?: string;
  mode: 'local' | 'queued' | 'remote';
};

export type AdminRpcSyncDependencies = {
  enqueueOutbox: (entry: {
    actionType: AdminRpcOutboxAction;
    entityId: string;
    operationId?: string;
    payload: unknown;
    priority?: 'high' | 'low' | 'normal';
  }) => Promise<unknown>;
  isSupabaseConfigured: () => boolean;
  recordSyncEvent?: (event: {
    detail?: string;
    domain: 'admin-orders';
    entityId: string;
    level: 'warning';
    message: string;
  }) => Promise<unknown>;
  rpcFetch: (path: string, options?: AdminRpcRequestOptions) => Promise<unknown>;
};

type CashClosureRpcInput = {
  businessDate: string;
  clientActionId?: string;
  closedAt: string;
  closedBy?: string;
  countedTotal: number;
  difference: number;
  differenceReason?: string;
  expectedTotal: number;
  id: string;
  notes: string;
  openedAt?: string;
  openedBy?: string;
  openingNote?: string;
  payments: Array<{
    countedTotal: number;
    difference: number;
    expectedTotal: number;
    method: string;
  }>;
  shiftId?: string;
  snapshot?: unknown;
  storeId?: string;
};

const getReadableRpcError = (error: unknown) => {
  if (error instanceof Error) {
    return error.message;
  }

  return 'No se pudo sincronizar con Supabase.';
};

const asRecord = (payload: unknown): Record<string, unknown> =>
  payload && typeof payload === 'object' && !Array.isArray(payload) ? payload as Record<string, unknown> : {};

export const createClientActionId = (action: string, entityId: string) => {
  const timestamp = Date.now().toString(36);
  const randomSegment = Math.random().toString(36).slice(2, 10);
  const safeEntityId = entityId.replace(/[^a-zA-Z0-9_-]/g, '-').slice(0, 48);

  return `${action}-${safeEntityId}-${timestamp}-${randomSegment}`;
};

export const createCashClosureRpcBody = (closure: CashClosureRpcInput) => ({
  closure_input: {
    business_date: closure.businessDate,
    client_action_id: closure.clientActionId,
    closed_at: closure.closedAt,
    closed_by: closure.closedBy,
    counted_total: closure.countedTotal,
    difference: closure.difference,
    difference_reason: closure.differenceReason,
    expected_total: closure.expectedTotal,
    id: closure.id,
    notes: closure.notes,
    opened_at: closure.openedAt,
    opened_by: closure.openedBy,
    opening_note: closure.openingNote,
    payments: closure.payments.map((payment) => ({
      counted_total: payment.countedTotal,
      difference: payment.difference,
      expected_total: payment.expectedTotal,
      method: payment.method,
    })),
    shift_id: closure.shiftId,
    snapshot: closure.snapshot ?? null,
    store_id: normalizeStoreId(closure.storeId),
  },
});

const queueFallback = async (
  dependencies: AdminRpcSyncDependencies,
  {
    action,
    entityId,
    error,
    message,
    payload,
    priority = 'normal',
  }: {
    action: AdminRpcOutboxAction;
    entityId: string;
    error: unknown;
    message: string;
    payload: unknown;
    priority?: 'high' | 'low' | 'normal';
  },
): Promise<AdminRpcSyncResult> => {
  const readableError = getReadableRpcError(error);
  const operationId = asRecord(payload).clientActionId;

  await dependencies.enqueueOutbox({
    actionType: action,
    entityId,
    operationId: typeof operationId === 'string' ? operationId : undefined,
    payload,
    priority,
  });
  await dependencies.recordSyncEvent?.({
    detail: readableError,
    domain: 'admin-orders',
    entityId,
    level: 'warning',
    message,
  });

  return {
    action,
    error: readableError,
    mode: 'queued',
  };
};

export const syncOrderStatusRpc = async (
  {
    clientActionId,
    orderId,
    status,
  }: {
    clientActionId?: string;
    orderId: string;
    status: OrderStatus;
  },
  dependencies: AdminRpcSyncDependencies,
): Promise<AdminRpcSyncResult> => {
  const action: AdminRpcOutboxAction = 'admin_order_status_change';
  const nextClientActionId = clientActionId ?? createClientActionId(action, orderId);
  const payload = { clientActionId: nextClientActionId, orderId, status };

  if (!dependencies.isSupabaseConfigured()) {
    return { action, mode: 'local' };
  }

  try {
    await dependencies.rpcFetch(status === 'cancelled' ? 'rpc/cancel_order' : 'rpc/change_order_status', {
      method: 'POST',
      body: status === 'cancelled'
        ? { client_action_id_input: nextClientActionId, order_id_input: orderId }
        : { client_action_id_input: nextClientActionId, order_id_input: orderId, status_input: status },
    });

    return { action, mode: 'remote' };
  } catch (error) {
    return queueFallback(dependencies, {
      action,
      entityId: orderId,
      error,
      message: `Accion admin ${action} quedo pendiente.`,
      payload,
      priority: 'high',
    });
  }
};

export const syncCourierAssignmentRpc = async (
  {
    clientActionId,
    courierEmail,
    orderId,
  }: {
    clientActionId?: string;
    courierEmail: string;
    orderId: string;
  },
  dependencies: AdminRpcSyncDependencies,
): Promise<AdminRpcSyncResult> => {
  const action: AdminRpcOutboxAction = 'admin_courier_assignment';
  const nextClientActionId = clientActionId ?? createClientActionId(action, orderId);
  const payload = { clientActionId: nextClientActionId, courierEmail, orderId };

  if (!dependencies.isSupabaseConfigured()) {
    return { action, mode: 'local' };
  }

  try {
    await dependencies.rpcFetch('rpc/assign_courier', {
      method: 'POST',
      body: {
        client_action_id_input: nextClientActionId,
        courier_email_input: courierEmail,
        order_id_input: orderId,
      },
    });

    return { action, mode: 'remote' };
  } catch (error) {
    return queueFallback(dependencies, {
      action,
      entityId: orderId,
      error,
      message: `Accion admin ${action} quedo pendiente.`,
      payload,
    });
  }
};

export const syncPaymentStatusRpc = async (
  {
    clientActionId,
    note = '',
    orderId,
    paymentStatus,
  }: {
    clientActionId?: string;
    note?: string;
    orderId: string;
    paymentStatus: PaymentStatus;
  },
  dependencies: AdminRpcSyncDependencies,
): Promise<AdminRpcSyncResult> => {
  const action: AdminRpcOutboxAction = 'admin_payment_status_change';
  const nextClientActionId = clientActionId ?? createClientActionId(action, orderId);
  const payload = { clientActionId: nextClientActionId, note, orderId, paymentStatus };

  if (!dependencies.isSupabaseConfigured()) {
    return { action, mode: 'local' };
  }

  try {
    await dependencies.rpcFetch('rpc/change_order_payment_status', {
      method: 'POST',
      body: {
        client_action_id_input: nextClientActionId,
        note_input: note,
        order_id_input: orderId,
        payment_status_input: paymentStatus,
      },
    });

    return { action, mode: 'remote' };
  } catch (error) {
    return queueFallback(dependencies, {
      action,
      entityId: orderId,
      error,
      message: `Validacion de pago ${orderId} quedo pendiente.`,
      payload,
      priority:
        paymentStatus === 'rejected' || paymentStatus === 'refunded' || paymentStatus === 'review_required'
          ? 'high'
          : 'normal',
    });
  }
};

export const syncStockAdjustmentRpc = async (
  {
    clientActionId,
    productId,
    productName,
    quantityDelta,
    reason,
    storeId,
  }: {
    clientActionId?: string;
    productId: string;
    productName: string;
    quantityDelta: number;
    reason: string;
    storeId?: string;
  },
  dependencies: AdminRpcSyncDependencies,
): Promise<AdminRpcSyncResult> => {
  const action: AdminRpcOutboxAction = 'admin_stock_adjustment';
  const nextClientActionId = clientActionId ?? createClientActionId(action, productId);
  const payload = {
    clientActionId: nextClientActionId,
    productId,
    productName,
    quantityDelta,
    reason,
    ...(storeId ? { storeId: normalizeStoreId(storeId) } : {}),
  };

  if (!dependencies.isSupabaseConfigured()) {
    return { action, mode: 'local' };
  }

  try {
    await dependencies.rpcFetch('rpc/adjust_stock', {
      method: 'POST',
      body: {
        client_action_id_input: nextClientActionId,
        product_id_input: productId,
        quantity_delta: quantityDelta,
        reason_input: reason,
      },
    });

    return { action, mode: 'remote' };
  } catch (error) {
    return queueFallback(dependencies, {
      action,
      entityId: productId,
      error,
      message: `Ajuste de stock ${productName} quedo pendiente.`,
      payload,
      priority: 'high',
    });
  }
};

export const syncCashCloseRpc = async (
  closure: CashClosureRpcInput,
  dependencies: AdminRpcSyncDependencies,
): Promise<AdminRpcSyncResult> => {
  const action: AdminRpcOutboxAction = 'admin_cash_close';
  const closureWithActionId: CashClosureRpcInput = {
    ...closure,
    clientActionId: closure.clientActionId ?? createClientActionId(action, closure.id),
  };

  if (!dependencies.isSupabaseConfigured()) {
    return { action, mode: 'local' };
  }

  try {
    await dependencies.rpcFetch('rpc/close_cash_day', {
      method: 'POST',
      body: createCashClosureRpcBody(closureWithActionId),
    });

    return { action, mode: 'remote' };
  } catch (error) {
    return queueFallback(dependencies, {
      action,
      entityId: closure.id,
      error,
      message: `Cierre de caja ${closure.businessDate} quedo pendiente.`,
      payload: closureWithActionId,
      priority: 'high',
    });
  }
};
