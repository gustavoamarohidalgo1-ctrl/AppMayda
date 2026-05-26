import { DEFAULT_DELIVERY_ZONE_ID } from '../config/business';
import type {
  CheckoutForm,
  DeliveryMethod,
  OrderStatus,
  OrderSyncStatus,
  PaymentMethod,
  PaymentStatus,
} from '../types/shop';
import { createCustomerOrderRpcInput } from '../utils/customerOrderPayload';
import { normalizePaymentStatus } from '../utils/paymentStatus';
import { getReadableSyncError, isRetryableCustomerOrderSyncError } from '../utils/syncCenter';
import { upsertOutboxEntry } from './outboxService';
import { reserveLocalProductStock } from './productService';
import { isSupabaseConfigured, supabaseFetch } from './supabaseClient';
import { readJsonStorage, writeJsonStorage } from './storageService';
import { appendSyncEvent } from './syncCenterService';

const ORDER_STORAGE_KEY = '@appmayda/customer-orders';

export type PaymentProofUploadStatus = 'failed' | 'queued' | 'uploaded' | 'uploading';

export type SavedOrder = {
  id: string;
  createdAt: string;
  customer: CheckoutForm;
  couponCode?: string;
  deliveryMethod: DeliveryMethod;
  deliveryFee?: number;
  discount?: number;
  paymentMethod: PaymentMethod;
  paymentProofFileName?: string;
  paymentProofLocalUri?: string;
  paymentProofMimeType?: string;
  paymentOperationNumber?: string;
  paymentProofImageUrl?: string;
  paymentProofSubmittedAt?: string;
  paymentProofUploadStatus?: PaymentProofUploadStatus;
  paymentStatus: PaymentStatus;
  status: OrderStatus;
  subtotal?: number;
  lastSyncAttemptAt?: string;
  syncError?: string;
  syncStatus?: OrderSyncStatus;
  total: number;
  items: Array<{
    productId: string;
    productName: string;
    quantity: number;
    price: number;
  }>;
};

type SupabaseCustomerOrderStatus = {
  address_reference?: string | null;
  client_created_at?: string | null;
  created_at: string;
  customer_address?: string | null;
  customer_name?: string | null;
  customer_phone?: string | null;
  delivery_method: DeliveryMethod;
  delivery_fee?: number | null;
  delivery_zone_id?: string | null;
  delivery_window?: string | null;
  discount_amount?: number | null;
  id: string;
  items: Array<{
    price: number;
    product_id: string;
    product_name: string;
    quantity: number;
  }>;
  note?: string | null;
  payment_method: PaymentMethod;
  payment_operation_number?: string | null;
  payment_proof_image_url?: string | null;
  payment_proof_submitted_at?: string | null;
  payment_status?: PaymentStatus | null;
  payment_timing?: CheckoutForm['paymentTiming'] | null;
  status: OrderStatus;
  subtotal?: number | null;
  total: number;
};

const getOrderSubtotal = (order: SavedOrder) =>
  order.subtotal ?? order.items.reduce((total, item) => total + item.price * item.quantity, 0);

const fromSupabaseCustomerOrder = (
  fallbackOrder: SavedOrder,
  remoteOrder: SupabaseCustomerOrderStatus,
): SavedOrder => {
  const remotePaymentProofImageUrl = remoteOrder.payment_proof_image_url ?? undefined;

  return {
    ...fallbackOrder,
    customer: {
      ...fallbackOrder.customer,
      address: remoteOrder.customer_address ?? fallbackOrder.customer.address,
      addressReference: remoteOrder.address_reference ?? fallbackOrder.customer.addressReference ?? '',
      deliveryZoneId: remoteOrder.delivery_zone_id ?? fallbackOrder.customer.deliveryZoneId ?? DEFAULT_DELIVERY_ZONE_ID,
      deliveryWindow: remoteOrder.delivery_window ?? fallbackOrder.customer.deliveryWindow ?? 'Lo antes posible',
      name: remoteOrder.customer_name ?? fallbackOrder.customer.name,
      note: remoteOrder.note ?? fallbackOrder.customer.note,
      paymentTiming: remoteOrder.payment_timing ?? fallbackOrder.customer.paymentTiming ?? 'onDelivery',
      phone: remoteOrder.customer_phone ?? fallbackOrder.customer.phone,
    },
    createdAt: remoteOrder.client_created_at ?? remoteOrder.created_at,
    deliveryMethod: remoteOrder.delivery_method,
    deliveryFee: Number(remoteOrder.delivery_fee ?? fallbackOrder.deliveryFee ?? 0),
    discount: Number(remoteOrder.discount_amount ?? fallbackOrder.discount ?? 0),
    id: remoteOrder.id,
    items: remoteOrder.items.map((item) => ({
      price: Number(item.price),
      productId: item.product_id,
      productName: item.product_name,
      quantity: item.quantity,
    })),
    paymentMethod: remoteOrder.payment_method,
    paymentOperationNumber: remoteOrder.payment_operation_number ?? fallbackOrder.paymentOperationNumber,
    paymentProofImageUrl: remotePaymentProofImageUrl ?? fallbackOrder.paymentProofImageUrl,
    paymentProofLocalUri: remotePaymentProofImageUrl ? undefined : fallbackOrder.paymentProofLocalUri,
    paymentProofSubmittedAt: remoteOrder.payment_proof_submitted_at ?? fallbackOrder.paymentProofSubmittedAt,
    paymentProofUploadStatus: remotePaymentProofImageUrl ? 'uploaded' : fallbackOrder.paymentProofUploadStatus,
    paymentStatus: normalizePaymentStatus(
      remoteOrder.payment_status,
      remoteOrder.payment_method,
      remoteOrder.payment_timing ?? fallbackOrder.customer.paymentTiming,
    ),
    status: remoteOrder.status,
    subtotal: Number(remoteOrder.subtotal ?? fallbackOrder.subtotal ?? getOrderSubtotal(fallbackOrder)),
    syncStatus: 'synced',
    total: Number(remoteOrder.total),
  };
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
    paymentOperationNumber: order.paymentOperationNumber,
    paymentProofImageUrl: order.paymentProofImageUrl,
    paymentProofLocalUri: order.paymentProofLocalUri,
    paymentProofMimeType: order.paymentProofMimeType,
    paymentProofSubmittedAt: order.paymentProofSubmittedAt,
    paymentProofUploadStatus: order.paymentProofUploadStatus,
    syncError: order.syncError,
    status: order.status ?? 'pending',
    subtotal: order.subtotal ?? getOrderSubtotal(order),
    syncStatus: order.syncStatus ?? 'synced',
  })) satisfies SavedOrder[];
};

export const enqueuePaymentProofUpload = async (order: SavedOrder) => {
  if (!order.paymentProofLocalUri) {
    return;
  }

  await upsertOutboxEntry({
    actionType: 'customer_payment_proof_upload',
    entityId: order.id,
    payload: {
      fileName: order.paymentProofFileName,
      customerPhone: order.customer.phone,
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

  const fallbackOrder: SavedOrder = {
    createdAt: remoteOrder.client_created_at ?? remoteOrder.created_at,
    customer: {
      address: remoteOrder.customer_address ?? '',
      addressReference: remoteOrder.address_reference ?? '',
      deliveryZoneId: remoteOrder.delivery_zone_id ?? DEFAULT_DELIVERY_ZONE_ID,
      deliveryWindow: remoteOrder.delivery_window ?? 'Lo antes posible',
      name: remoteOrder.customer_name ?? 'Cliente',
      note: remoteOrder.note ?? '',
      paymentTiming: remoteOrder.payment_timing ?? 'onDelivery',
      phone: remoteOrder.customer_phone ?? normalizedPhone,
    },
    deliveryFee: Number(remoteOrder.delivery_fee ?? 0),
    deliveryMethod: remoteOrder.delivery_method,
    discount: Number(remoteOrder.discount_amount ?? 0),
    id: remoteOrder.id,
    items: [],
    paymentMethod: remoteOrder.payment_method,
    paymentOperationNumber: remoteOrder.payment_operation_number ?? undefined,
    paymentProofImageUrl: remoteOrder.payment_proof_image_url ?? undefined,
    paymentProofSubmittedAt: remoteOrder.payment_proof_submitted_at ?? undefined,
    paymentStatus: normalizePaymentStatus(
      remoteOrder.payment_status,
      remoteOrder.payment_method,
      remoteOrder.payment_timing ?? 'onDelivery',
    ),
    status: remoteOrder.status,
    subtotal: Number(remoteOrder.subtotal ?? 0),
    syncStatus: 'synced',
    total: Number(remoteOrder.total),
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

      const syncedOrder: SavedOrder = {
        ...fromSupabaseCustomerOrder(order, confirmedOrder),
        lastSyncAttemptAt: new Date().toISOString(),
        syncError: undefined,
      };
      nextOrders = nextOrders.map((savedOrder) => (savedOrder.id === order.id ? syncedOrder : savedOrder));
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
