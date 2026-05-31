import { DEFAULT_DELIVERY_ZONE_ID } from '../config/business';
import type {
  OrderStatus,
  OrderSyncStatus,
  PaymentStatus,
} from '../types/shop';
import { createCustomerOrderRpcInput } from '../utils/customerOrderPayload';
import {
  createFallbackOrderFromRemote,
  fromSupabaseCustomerOrder,
  getFirstCustomerOrderCreateResult,
  getOrderSubtotal,
  reconcileCustomerOrderCreateSync,
  type CustomerOrderCreateRpcResponse,
  type SavedOrder,
  type SupabaseCustomerOrderStatus,
} from '../utils/customerOrderSync';
import { normalizePaymentStatus } from '../utils/paymentStatus';
import { getReadableSyncError, isRetryableCustomerOrderSyncError } from '../utils/syncCenter';
import { normalizeStoreId } from '../utils/multiStore';
import { removeOutboxEntriesForEntityAction, upsertOutboxEntry } from './outboxService';
import { createPaymentProofUploadKey } from './paymentProofService';
import { reserveLocalProductStock } from './productService';
import { isSupabaseConfigured, supabaseFetch } from './supabaseClient';
import { readJsonStorage, writeJsonStorage } from './storageService';
import { appendSyncEvent } from './syncCenterService';

const ORDER_STORAGE_KEY = '@appmayda/customer-orders';

export type {
  CustomerOrderCreateRpcResponse,
  PaymentProofUploadStatus,
  SavedOrder,
  SupabaseCustomerOrderStatus,
} from '../utils/customerOrderSync';

export const markCustomerOrderCreateSynced = async ({
  orderId,
  remoteOrders,
  syncedAt,
}: {
  orderId: string;
  remoteOrders: CustomerOrderCreateRpcResponse;
  syncedAt?: string;
}) => {
  const remoteOrder = getFirstCustomerOrderCreateResult(remoteOrders);

  if (!remoteOrder) {
    throw new Error('Order could not be confirmed.');
  }

  const storedOrders = await loadSavedOrders();
  const { nextOrders, syncedOrder } = reconcileCustomerOrderCreateSync({
    orderId,
    remoteOrder,
    storedOrders,
    syncedAt,
  });

  await persistLocalOrders(nextOrders);
  return syncedOrder;
};

const upsertStoredOrder = async (order: SavedOrder) => {
  const storedOrders = await loadSavedOrders();
  const nextOrders = storedOrders.some((savedOrder) => savedOrder.id === order.id)
    ? storedOrders.map((savedOrder) => (savedOrder.id === order.id ? order : savedOrder))
    : [order, ...storedOrders].slice(0, 30);

  await persistLocalOrders(nextOrders);
};

export const createOrderId = () => {
  const timeSegment = Date.now().toString(36).toUpperCase();
  const randomSegment = Math.random().toString(36).slice(2, 8).toUpperCase();

  return `MYD-${timeSegment}-${randomSegment}`;
};

const persistLocalOrders = async (orders: SavedOrder[]) => {
  await writeJsonStorage(ORDER_STORAGE_KEY, orders.slice(0, 30));
};

const saveLocalOrderDraft = async (
  order: SavedOrder,
  {
    applySale = true,
    enforceStock = true,
  }: {
    applySale?: boolean;
    enforceStock?: boolean;
  } = {},
) => {
  const orders = await readJsonStorage<SavedOrder[]>(ORDER_STORAGE_KEY, []);
  const hasOrder = orders.some((savedOrder) => savedOrder.id === order.id);
  const nextOrders = hasOrder
    ? orders.map((savedOrder) => (savedOrder.id === order.id ? order : savedOrder))
    : [order, ...orders].slice(0, 30);

  if (applySale && !hasOrder) {
    await reserveLocalProductStock(order.items, {
      enforceAvailability: enforceStock,
      orderId: order.id,
      storeId: order.storeId,
    });
  }

  await persistLocalOrders(nextOrders);
};

export const saveOrderDraft = async (order: SavedOrder, options: { queueWhenOffline?: boolean } = {}) => {
  if (!isSupabaseConfigured()) {
    const localOrder: SavedOrder = { ...order, syncStatus: 'local' };
    await saveLocalOrderDraft(localOrder, { enforceStock: true });
    return localOrder;
  }

  try {
    const rows = await supabaseFetch<SupabaseCustomerOrderStatus[]>('rpc/create_customer_order', {
      method: 'POST',
      body: {
        order_input: createCustomerOrderRpcInput(order),
      },
    });
    const confirmedOrder = rows[0];

    if (!confirmedOrder) {
      throw new Error('Order could not be confirmed.');
    }

    const nextOrder = fromSupabaseCustomerOrder(order, confirmedOrder);
    await saveLocalOrderDraft(nextOrder, { enforceStock: false });
    await enqueuePaymentProofUpload(nextOrder);

    return nextOrder;
  } catch (error) {
    if (!options.queueWhenOffline && !isRetryableCustomerOrderSyncError(error)) {
      throw error;
    }

    const syncError = getReadableSyncError(error);
    const queuedOrder: SavedOrder = {
      ...order,
      lastSyncAttemptAt: new Date().toISOString(),
      syncError,
      syncStatus: 'queued',
    };
    await saveLocalOrderDraft(queuedOrder, { enforceStock: true });
    await upsertOutboxEntry({
      actionType: 'customer_order_create',
      entityId: order.id,
      payload: createCustomerOrderRpcInput(order),
      priority: 'high',
    }).catch(() => undefined);
    await enqueuePaymentProofUpload(queuedOrder);
    await appendSyncEvent({
      detail: syncError,
      domain: 'customer-orders',
      entityId: order.id,
      level: 'warning',
      message: `Pedido ${order.id} quedo en cola local.`,
    }).catch(() => undefined);
    return queuedOrder;
  }
};

export const loadSavedOrders = async () => {
  const orders = await readJsonStorage<
    Array<SavedOrder & { paymentStatus?: PaymentStatus; status?: OrderStatus; syncStatus?: OrderSyncStatus }>
  >(
    ORDER_STORAGE_KEY,
    [],
  );
  return orders.map((order): SavedOrder => ({
    ...order,
    customer: {
      ...order.customer,
      addressReference: order.customer.addressReference ?? '',
      deliveryZoneId: order.customer.deliveryZoneId ?? DEFAULT_DELIVERY_ZONE_ID,
      deliveryWindow: order.customer.deliveryWindow ?? 'Lo antes posible',
      paymentTiming: order.customer.paymentTiming ?? 'onDelivery',
    },
    deliveryFee: order.deliveryFee ?? 0,
    discount: order.discount ?? Math.max(0, getOrderSubtotal(order) - order.total),
    lastSyncAttemptAt: order.lastSyncAttemptAt,
    paymentStatus: normalizePaymentStatus(order.paymentStatus, order.paymentMethod, order.customer.paymentTiming),
    paymentProofFileName: order.paymentProofFileName,
    paymentProofUploadKey: order.paymentProofUploadKey,
    paymentOperationNumber: order.paymentOperationNumber,
    paymentProofImageUrl: order.paymentProofImageUrl,
    paymentProofLocalUri: order.paymentProofLocalUri,
    paymentProofMimeType: order.paymentProofMimeType,
    paymentProofSubmittedAt: order.paymentProofSubmittedAt,
    paymentProofUploadStatus: order.paymentProofUploadStatus,
    syncError: order.syncError,
    status: order.status ?? 'pending',
    storeId: normalizeStoreId(order.storeId),
    subtotal: order.subtotal ?? getOrderSubtotal(order),
    syncStatus: order.syncStatus ?? 'synced',
  })) satisfies SavedOrder[];
};

export const enqueuePaymentProofUpload = async (order: SavedOrder) => {
  if (!order.paymentProofLocalUri) {
    return;
  }

  const idempotencyKey = order.paymentProofUploadKey ?? createPaymentProofUploadKey(order.id);

  await upsertOutboxEntry({
    actionType: 'customer_payment_proof_upload',
    entityId: order.id,
    payload: {
      fileName: order.paymentProofFileName,
      customerPhone: order.customer.phone,
      idempotencyKey,
      localUri: order.paymentProofLocalUri,
      mimeType: order.paymentProofMimeType,
      orderId: order.id,
      submittedAt: order.paymentProofSubmittedAt,
    },
    priority: 'normal',
  }).catch(() => undefined);
};

export const markOrderPaymentProofUploaded = async ({
  orderId,
  submittedAt,
  remoteUrl,
}: {
  orderId: string;
  remoteUrl: string;
  submittedAt?: string;
}) => {
  const storedOrders = await loadSavedOrders();
  const nextOrders = storedOrders.map((order): SavedOrder =>
    order.id === orderId
      ? {
          ...order,
          paymentProofImageUrl: remoteUrl,
          paymentProofLocalUri: undefined,
          paymentProofSubmittedAt: submittedAt ?? order.paymentProofSubmittedAt ?? new Date().toISOString(),
          paymentProofUploadStatus: 'uploaded',
        }
      : order,
  );

  await persistLocalOrders(nextOrders);
  return nextOrders;
};

export const syncSavedOrderStatus = async (order: SavedOrder) => {
  if (!isSupabaseConfigured()) {
    return order;
  }

  const rows = await supabaseFetch<SupabaseCustomerOrderStatus[]>('rpc/get_customer_order_status', {
    method: 'POST',
    body: {
      order_id_input: order.id,
      phone_input: order.customer.phone,
    },
  });
  const remoteOrder = rows[0];

  if (!remoteOrder) {
    throw new Error('Order not found.');
  }

  const nextOrder = fromSupabaseCustomerOrder(order, remoteOrder);
  await upsertStoredOrder(nextOrder);

  return nextOrder;
};

export const lookupCustomerOrderStatus = async (orderId: string, phone: string) => {
  if (!isSupabaseConfigured()) {
    throw new Error('Supabase is not configured.');
  }

  const normalizedOrderId = orderId.trim();
  const normalizedPhone = phone.trim();

  if (!normalizedOrderId || !normalizedPhone) {
    throw new Error('Order ID and phone are required.');
  }

  const rows = await supabaseFetch<SupabaseCustomerOrderStatus[]>('rpc/get_customer_order_status', {
    method: 'POST',
    body: {
      order_id_input: normalizedOrderId,
      phone_input: normalizedPhone,
    },
  });
  const remoteOrder = rows[0];

  if (!remoteOrder) {
    throw new Error('Order not found.');
  }

  const remoteFallbackOrder = createFallbackOrderFromRemote(remoteOrder);
  const fallbackOrder: SavedOrder = {
    ...remoteFallbackOrder,
    customer: {
      ...remoteFallbackOrder.customer,
      phone: remoteOrder.customer_phone ?? normalizedPhone,
    },
  };
  const nextOrder = fromSupabaseCustomerOrder(fallbackOrder, remoteOrder);

  await upsertStoredOrder(nextOrder);
  return nextOrder;
};

export const flushQueuedOrders = async () => {
  if (!isSupabaseConfigured()) {
    return [] satisfies SavedOrder[];
  }

  const storedOrders = await loadSavedOrders();
  const queuedOrders = storedOrders.filter((order) => order.syncStatus === 'queued' || order.syncStatus === 'failed');

  if (queuedOrders.length === 0) {
    return storedOrders;
  }

  const syncStartedAt = new Date().toISOString();
  let nextOrders: SavedOrder[] = storedOrders.map((order): SavedOrder =>
    queuedOrders.some((queuedOrder) => queuedOrder.id === order.id)
      ? { ...order, lastSyncAttemptAt: syncStartedAt, syncError: undefined, syncStatus: 'syncing' }
      : order,
  );
  await persistLocalOrders(nextOrders);
  await appendSyncEvent({
    domain: 'customer-orders',
    level: 'info',
    message: `Reintentando ${queuedOrders.length} pedido${queuedOrders.length === 1 ? '' : 's'} en cola.`,
  }).catch(() => undefined);

  for (const order of queuedOrders) {
    try {
      const rows = await supabaseFetch<SupabaseCustomerOrderStatus[]>('rpc/create_customer_order', {
        method: 'POST',
        body: {
          order_input: createCustomerOrderRpcInput(order),
        },
      });
      const confirmedOrder = rows[0];

      if (!confirmedOrder) {
        throw new Error('Order could not be confirmed.');
      }

      const reconciliation = reconcileCustomerOrderCreateSync({
        orderId: order.id,
        remoteOrder: confirmedOrder,
        storedOrders: nextOrders,
        syncedAt: new Date().toISOString(),
      });
      nextOrders = reconciliation.nextOrders;
      await removeOutboxEntriesForEntityAction({
        actionType: 'customer_order_create',
        entityId: order.id,
      }).catch(() => undefined);
      await appendSyncEvent({
        domain: 'customer-orders',
        entityId: order.id,
        level: 'success',
        message: `Pedido ${order.id} sincronizado correctamente.`,
      }).catch(() => undefined);
    } catch (error) {
      const syncError = getReadableSyncError(error);
      nextOrders = nextOrders.map((savedOrder) =>
        savedOrder.id === order.id
          ? { ...savedOrder, lastSyncAttemptAt: new Date().toISOString(), syncError, syncStatus: 'failed' }
          : savedOrder,
      );
      await appendSyncEvent({
        detail: syncError,
        domain: 'customer-orders',
        entityId: order.id,
        level: 'error',
        message: `Pedido ${order.id} no pudo sincronizarse.`,
      }).catch(() => undefined);
    }
  }

  await persistLocalOrders(nextOrders);
  return nextOrders;
};
