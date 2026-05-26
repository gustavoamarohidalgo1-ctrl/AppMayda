import type {
  DeliveryMethod,
  OrderStatus,
  OrderSyncStatus,
  PaymentMethod,
  PaymentStatus,
  PaymentTiming,
} from '../types/shop';
import {
  syncCourierAssignmentRpc,
  syncOrderStatusRpc,
  syncPaymentStatusRpc,
} from '../utils/adminRpcSync';
import { getReadableSyncError } from '../utils/syncCenter';
import { normalizePaymentStatus } from '../utils/paymentStatus';
import { upsertOutboxEntry } from './outboxService';
import { isSupabaseConfigured, supabaseFetch } from './supabaseClient';
import { readJsonStorage, writeJsonStorage } from './storageService';
import { appendSyncEvent } from './syncCenterService';

const ORDER_STORAGE_KEY = '@appmayda/customer-orders';
const ADMIN_ORDER_STORAGE_KEY = '@appmayda/admin-orders';
const ADMIN_ORDER_STATUS_HISTORY_STORAGE_KEY = '@appmayda/admin-order-status-history';
const ADMIN_ORDER_COURIER_HISTORY_STORAGE_KEY = '@appmayda/admin-order-courier-history';
const ADMIN_ORDER_PAYMENT_HISTORY_STORAGE_KEY = '@appmayda/admin-order-payment-history';

export type AdminOrder = {
  addressReference?: string;
  courierEmail?: string;
  id: string;
  customerName: string;
  customerPhone: string;
  customerAddress: string;
  deliveryFee?: number;
  deliveryMethod: DeliveryMethod;
  deliveryZoneId?: string;
  deliveryWindow?: string;
  discount?: number;
  estimatedDeliveryAt?: string;
  internalNote?: string;
  paymentMethod: PaymentMethod;
  paymentOperationNumber?: string;
  paymentProofImageUrl?: string;
  paymentProofSubmittedAt?: string;
  paymentStatus: PaymentStatus;
  paymentTiming?: PaymentTiming;
  status: OrderStatus;
  subtotal?: number;
  lastSyncAttemptAt?: string;
  syncError?: string;
  syncStatus?: OrderSyncStatus;
  total: number;
  createdAt: string;
  items: Array<{
    productId: string;
    productName: string;
    quantity: number;
    price: number;
  }>;
};

export type AdminOrderPatch = Partial<
  Pick<
    AdminOrder,
    | 'courierEmail'
    | 'estimatedDeliveryAt'
    | 'internalNote'
    | 'paymentOperationNumber'
    | 'paymentProofImageUrl'
    | 'paymentProofSubmittedAt'
    | 'paymentStatus'
    | 'status'
  >
> & {
  paymentStatusNote?: string;
};

export type AdminOrderStatusHistoryEvent = {
  actorEmail: string;
  changedAt: string;
  id: string;
  nextStatus: OrderStatus;
  orderId: string;
  previousStatus?: OrderStatus;
  source: string;
};

export type AdminOrderCourierHistoryEvent = {
  actorEmail: string;
  changedAt: string;
  id: string;
  nextCourierEmail?: string;
  orderId: string;
  previousCourierEmail?: string;
  source: string;
};

export type AdminOrderPaymentHistoryEvent = {
  actorEmail: string;
  changedAt: string;
  id: string;
  nextPaymentStatus: PaymentStatus;
  note?: string;
  orderId: string;
  previousPaymentStatus?: PaymentStatus;
  source: string;
};

type SupabaseAdminOrder = {
  address_reference?: string | null;
  client_created_at?: string | null;
  created_at: string;
  courier_email?: string | null;
  customer_address: string;
  customer_name: string;
  customer_phone: string;
  delivery_fee?: number | null;
  delivery_method: DeliveryMethod;
  delivery_zone_id?: string | null;
  delivery_window?: string | null;
  discount_amount?: number | null;
  estimated_delivery_at?: string | null;
  id: string;
  internal_note?: string | null;
  order_items?: Array<{
    price: number;
    product_id: string;
    product_name: string;
    quantity: number;
  }>;
  payment_method: PaymentMethod;
  payment_operation_number?: string | null;
  payment_proof_image_url?: string | null;
  payment_proof_submitted_at?: string | null;
  payment_status?: PaymentStatus | null;
  payment_timing?: PaymentTiming | null;
  status: OrderStatus;
  subtotal?: number | null;
  total: number;
};

type SupabaseOrderStatusHistoryEvent = {
  actor_email?: string | null;
  changed_at: string;
  id: string;
  next_status: OrderStatus;
  order_id: string;
  previous_status?: OrderStatus | null;
  source?: string | null;
};

type SupabaseOrderCourierHistoryEvent = {
  actor_email?: string | null;
  changed_at: string;
  id: string;
  next_courier_email?: string | null;
  order_id: string;
  previous_courier_email?: string | null;
  source?: string | null;
};

type SupabaseOrderPaymentHistoryEvent = {
  actor_email?: string | null;
  changed_at: string;
  id: string;
  next_payment_status: PaymentStatus;
  note?: string | null;
  order_id: string;
  previous_payment_status?: PaymentStatus | null;
  source?: string | null;
};

const fromSupabaseOrder = (order: SupabaseAdminOrder): AdminOrder => ({
  addressReference: order.address_reference ?? undefined,
  createdAt: order.client_created_at ?? order.created_at,
  courierEmail: order.courier_email ?? undefined,
  customerAddress: order.customer_address,
  customerName: order.customer_name,
  customerPhone: order.customer_phone,
  deliveryFee: Number(order.delivery_fee ?? 0),
  deliveryMethod: order.delivery_method,
  deliveryZoneId: order.delivery_zone_id ?? undefined,
  deliveryWindow: order.delivery_window ?? undefined,
  discount: Number(order.discount_amount ?? 0),
  estimatedDeliveryAt: order.estimated_delivery_at ?? undefined,
  id: order.id,
  internalNote: order.internal_note ?? undefined,
  items:
    order.order_items?.map((item) => ({
      price: Number(item.price),
      productId: item.product_id,
      productName: item.product_name,
      quantity: item.quantity,
    })) ?? [],
  paymentMethod: order.payment_method,
  paymentOperationNumber: order.payment_operation_number ?? undefined,
  paymentProofImageUrl: order.payment_proof_image_url ?? undefined,
  paymentProofSubmittedAt: order.payment_proof_submitted_at ?? undefined,
  paymentStatus: normalizePaymentStatus(order.payment_status, order.payment_method, order.payment_timing ?? undefined),
  paymentTiming: order.payment_timing ?? undefined,
  status: order.status,
  subtotal: Number(order.subtotal ?? 0),
  syncStatus: 'synced',
  total: Number(order.total),
});

const normalizeAdminOrder = (order: AdminOrder): AdminOrder => ({
  ...order,
  paymentStatus: normalizePaymentStatus(order.paymentStatus, order.paymentMethod, order.paymentTiming),
});

const fromSupabaseOrderStatusHistory = (
  event: SupabaseOrderStatusHistoryEvent,
): AdminOrderStatusHistoryEvent => ({
  actorEmail: event.actor_email ?? '',
  changedAt: event.changed_at,
  id: event.id,
  nextStatus: event.next_status,
  orderId: event.order_id,
  previousStatus: event.previous_status ?? undefined,
  source: event.source ?? 'status_changed',
});

const fromSupabaseOrderCourierHistory = (
  event: SupabaseOrderCourierHistoryEvent,
): AdminOrderCourierHistoryEvent => ({
  actorEmail: event.actor_email ?? '',
  changedAt: event.changed_at,
  id: event.id,
  nextCourierEmail: event.next_courier_email ?? undefined,
  orderId: event.order_id,
  previousCourierEmail: event.previous_courier_email ?? undefined,
  source: event.source ?? 'courier_changed',
});

const fromSupabaseOrderPaymentHistory = (
  event: SupabaseOrderPaymentHistoryEvent,
): AdminOrderPaymentHistoryEvent => ({
  actorEmail: event.actor_email ?? '',
  changedAt: event.changed_at,
  id: event.id,
  nextPaymentStatus: event.next_payment_status,
  note: event.note ?? undefined,
  orderId: event.order_id,
  previousPaymentStatus: event.previous_payment_status ?? undefined,
  source: event.source ?? 'payment_changed',
});

export const createLocalAdminOrderStatusHistoryEvent = ({
  actorEmail,
  nextStatus,
  orderId,
  previousStatus,
  source = 'admin_local',
}: {
  actorEmail?: string;
  nextStatus: OrderStatus;
  orderId: string;
  previousStatus?: OrderStatus;
  source?: string;
}): AdminOrderStatusHistoryEvent => {
  const changedAt = new Date().toISOString();
  const randomSegment = Math.random().toString(36).slice(2, 10);

  return {
    actorEmail: actorEmail ?? 'admin local',
    changedAt,
    id: `local-status-${Date.now().toString(36)}-${randomSegment}`,
    nextStatus,
    orderId,
    previousStatus,
    source,
  };
};

export const createLocalAdminOrderCourierHistoryEvent = ({
  actorEmail,
  nextCourierEmail,
  orderId,
  previousCourierEmail,
  source = 'admin_local',
}: {
  actorEmail?: string;
  nextCourierEmail?: string;
  orderId: string;
  previousCourierEmail?: string;
  source?: string;
}): AdminOrderCourierHistoryEvent => {
  const changedAt = new Date().toISOString();
  const randomSegment = Math.random().toString(36).slice(2, 10);

  return {
    actorEmail: actorEmail ?? 'admin local',
    changedAt,
    id: `local-courier-${Date.now().toString(36)}-${randomSegment}`,
    nextCourierEmail,
    orderId,
    previousCourierEmail,
    source,
  };
};

export const createLocalAdminOrderPaymentHistoryEvent = ({
  actorEmail,
  nextPaymentStatus,
  note,
  orderId,
  previousPaymentStatus,
  source = 'admin_local',
}: {
  actorEmail?: string;
  nextPaymentStatus: PaymentStatus;
  note?: string;
  orderId: string;
  previousPaymentStatus?: PaymentStatus;
  source?: string;
}): AdminOrderPaymentHistoryEvent => {
  const changedAt = new Date().toISOString();
  const randomSegment = Math.random().toString(36).slice(2, 10);

  return {
    actorEmail: actorEmail ?? 'admin local',
    changedAt,
    id: `local-payment-${Date.now().toString(36)}-${randomSegment}`,
    nextPaymentStatus,
    note: note?.trim() || undefined,
    orderId,
    previousPaymentStatus,
    source,
  };
};

const createOrderStatusHistoryFromOrders = (orders: AdminOrder[]): AdminOrderStatusHistoryEvent[] =>
  orders.map((order) => ({
    actorEmail: '',
    changedAt: order.createdAt,
    id: `local-status-${order.id}-${order.status}`,
    nextStatus: order.status,
    orderId: order.id,
    previousStatus: undefined,
    source: 'local_snapshot',
  }));

const createOrderCourierHistoryFromOrders = (orders: AdminOrder[]): AdminOrderCourierHistoryEvent[] =>
  orders
    .filter((order) => Boolean(order.courierEmail))
    .map((order) => ({
      actorEmail: '',
      changedAt: order.createdAt,
      id: `local-courier-${order.id}-${order.courierEmail}`,
      nextCourierEmail: order.courierEmail,
      orderId: order.id,
      previousCourierEmail: undefined,
      source: 'local_snapshot',
    }));

const createOrderPaymentHistoryFromOrders = (orders: AdminOrder[]): AdminOrderPaymentHistoryEvent[] =>
  orders.map((order) => ({
    actorEmail: '',
    changedAt: order.paymentProofSubmittedAt ?? order.createdAt,
    id: `local-payment-${order.id}-${order.paymentStatus}`,
    nextPaymentStatus: order.paymentStatus,
    note: order.paymentOperationNumber ? `Operacion ${order.paymentOperationNumber}` : undefined,
    orderId: order.id,
    previousPaymentStatus: undefined,
    source: 'local_snapshot',
  }));

const toSupabaseOrderPatch = (patch: AdminOrderPatch) => {
  const nextPatch: Record<string, string | null | undefined> = {};

  if (Object.prototype.hasOwnProperty.call(patch, 'courierEmail')) {
    nextPatch.courier_email = patch.courierEmail ?? null;
  }

  if (Object.prototype.hasOwnProperty.call(patch, 'estimatedDeliveryAt')) {
    nextPatch.estimated_delivery_at = patch.estimatedDeliveryAt ?? null;
  }

  if (Object.prototype.hasOwnProperty.call(patch, 'internalNote')) {
    nextPatch.internal_note = patch.internalNote ?? null;
  }

  if (Object.prototype.hasOwnProperty.call(patch, 'status')) {
    nextPatch.status = patch.status;
  }

  if (Object.prototype.hasOwnProperty.call(patch, 'paymentStatus')) {
    nextPatch.payment_status = patch.paymentStatus;
  }

  if (Object.prototype.hasOwnProperty.call(patch, 'paymentOperationNumber')) {
    nextPatch.payment_operation_number = patch.paymentOperationNumber ?? null;
  }

  if (Object.prototype.hasOwnProperty.call(patch, 'paymentProofImageUrl')) {
    nextPatch.payment_proof_image_url = patch.paymentProofImageUrl ?? null;
  }

  if (Object.prototype.hasOwnProperty.call(patch, 'paymentProofSubmittedAt')) {
    nextPatch.payment_proof_submitted_at = patch.paymentProofSubmittedAt ?? null;
  }

  return nextPatch;
};

const sampleOrders: AdminOrder[] = [
  {
    id: 'MYD-102381',
    customerName: 'Cliente frecuente',
    customerPhone: '987654321',
    customerAddress: 'Av. Principal 123',
    deliveryFee: 5,
    deliveryMethod: 'delivery',
    deliveryZoneId: 'standard',
    deliveryWindow: '15:00 - 19:00',
    discount: 0,
    paymentMethod: 'Yape',
    paymentStatus: 'pending',
    paymentTiming: 'now',
    status: 'pending',
    subtotal: 37.8,
    total: 42.8,
    createdAt: new Date().toISOString(),
    items: [
      { productId: 'p-001', productName: 'Arroz extra 5 kg', quantity: 2, price: 18.9 },
    ],
  },
  {
    id: 'MYD-204118',
    customerName: 'Pedido tienda',
    customerPhone: '999888777',
    customerAddress: 'Recojo en tienda',
    deliveryFee: 0,
    deliveryMethod: 'pickup',
    deliveryZoneId: 'pickup',
    deliveryWindow: 'Lo antes posible',
    discount: 0,
    paymentMethod: 'Efectivo',
    paymentStatus: 'pending',
    paymentTiming: 'onDelivery',
    status: 'confirmed',
    subtotal: 20.9,
    total: 20.9,
    createdAt: new Date(Date.now() - 1000 * 60 * 45).toISOString(),
    items: [
      { productId: 'p-003', productName: 'Gaseosa familiar', quantity: 1, price: 11 },
      { productId: 'p-004', productName: 'Agua mineral pack', quantity: 1, price: 9.9 },
    ],
  },
];

export const loadAdminOrders = async () => {
  if (isSupabaseConfigured()) {
    try {
      const rows = await supabaseFetch<SupabaseAdminOrder[]>(
        'orders?select=*,order_items(*)&order=created_at.desc',
      );
      return rows.map(fromSupabaseOrder);
    } catch {
      // Local orders keep the admin usable while Supabase permissions are being configured.
    }
  }

  const storedAdminOrders = await readJsonStorage<AdminOrder[] | null>(ADMIN_ORDER_STORAGE_KEY, null);

  if (storedAdminOrders) {
    return storedAdminOrders.map(normalizeAdminOrder);
  }

  const storedCustomerOrders = await readJsonStorage<Array<{
    id: string;
    createdAt: string;
    customer: {
      name: string;
      phone: string;
      address: string;
      deliveryZoneId?: string;
      deliveryWindow?: string;
      addressReference?: string;
      paymentTiming?: PaymentTiming;
    };
    deliveryFee?: number;
    deliveryMethod: DeliveryMethod;
    discount?: number;
      paymentMethod: PaymentMethod;
      paymentOperationNumber?: string;
      paymentProofImageUrl?: string;
      paymentProofSubmittedAt?: string;
      paymentStatus?: PaymentStatus;
      status?: OrderStatus;
      subtotal?: number;
    total: number;
    items: AdminOrder['items'];
    lastSyncAttemptAt?: string;
    syncError?: string;
    syncStatus?: OrderSyncStatus;
  }> | null>(ORDER_STORAGE_KEY, null);

  if (storedCustomerOrders) {
    return storedCustomerOrders.map((order) => ({
      id: order.id,
      customerName: order.customer.name,
      customerPhone: order.customer.phone,
      customerAddress: order.customer.address,
      addressReference: order.customer.addressReference,
      deliveryFee: order.deliveryFee ?? 0,
      deliveryMethod: order.deliveryMethod,
      deliveryZoneId: order.customer.deliveryZoneId,
      deliveryWindow: order.customer.deliveryWindow,
      discount: order.discount ?? 0,
      paymentMethod: order.paymentMethod,
      paymentOperationNumber: order.paymentOperationNumber,
      paymentProofImageUrl: order.paymentProofImageUrl,
      paymentProofSubmittedAt: order.paymentProofSubmittedAt,
      paymentStatus: normalizePaymentStatus(order.paymentStatus, order.paymentMethod, order.customer.paymentTiming),
      paymentTiming: order.customer.paymentTiming,
      status: order.status ?? 'pending',
      subtotal: order.subtotal,
      lastSyncAttemptAt: order.lastSyncAttemptAt,
      syncError: order.syncError,
      syncStatus: order.syncStatus,
      total: order.total,
      createdAt: order.createdAt,
      items: order.items,
    })) satisfies AdminOrder[];
  }

  await writeJsonStorage(ADMIN_ORDER_STORAGE_KEY, sampleOrders);
  return sampleOrders;
};

export const loadAdminOrderStatusHistory = async () => {
  if (isSupabaseConfigured()) {
    try {
      const rows = await supabaseFetch<SupabaseOrderStatusHistoryEvent[]>(
        'order_status_history?select=*&order=changed_at.desc&limit=500',
      );
      const history = rows.map(fromSupabaseOrderStatusHistory);
      await writeJsonStorage(ADMIN_ORDER_STATUS_HISTORY_STORAGE_KEY, history).catch(() => undefined);
      return history;
    } catch {
      // Local history keeps the admin usable while Supabase permissions are being configured.
    }
  }

  const storedHistory = await readJsonStorage<AdminOrderStatusHistoryEvent[] | null>(
    ADMIN_ORDER_STATUS_HISTORY_STORAGE_KEY,
    null,
  );

  if (storedHistory) {
    return storedHistory;
  }

  const orders = await loadAdminOrders();
  const localHistory = createOrderStatusHistoryFromOrders(orders);
  await writeJsonStorage(ADMIN_ORDER_STATUS_HISTORY_STORAGE_KEY, localHistory);
  return localHistory;
};

export const saveAdminOrderStatusHistory = async (history: AdminOrderStatusHistoryEvent[]) => {
  await writeJsonStorage(ADMIN_ORDER_STATUS_HISTORY_STORAGE_KEY, history.slice(0, 500));
};

export const loadAdminOrderCourierHistory = async () => {
  if (isSupabaseConfigured()) {
    try {
      const rows = await supabaseFetch<SupabaseOrderCourierHistoryEvent[]>(
        'order_courier_history?select=*&order=changed_at.desc&limit=500',
      );
      const history = rows.map(fromSupabaseOrderCourierHistory);
      await writeJsonStorage(ADMIN_ORDER_COURIER_HISTORY_STORAGE_KEY, history).catch(() => undefined);
      return history;
    } catch {
      // Local courier history keeps the admin usable while Supabase permissions are being configured.
    }
  }

  const storedHistory = await readJsonStorage<AdminOrderCourierHistoryEvent[] | null>(
    ADMIN_ORDER_COURIER_HISTORY_STORAGE_KEY,
    null,
  );

  if (storedHistory) {
    return storedHistory;
  }

  const orders = await loadAdminOrders();
  const localHistory = createOrderCourierHistoryFromOrders(orders);
  await writeJsonStorage(ADMIN_ORDER_COURIER_HISTORY_STORAGE_KEY, localHistory);
  return localHistory;
};

export const saveAdminOrderCourierHistory = async (history: AdminOrderCourierHistoryEvent[]) => {
  await writeJsonStorage(ADMIN_ORDER_COURIER_HISTORY_STORAGE_KEY, history.slice(0, 500));
};

export const loadAdminOrderPaymentHistory = async () => {
  if (isSupabaseConfigured()) {
    try {
      const rows = await supabaseFetch<SupabaseOrderPaymentHistoryEvent[]>(
        'order_payment_history?select=*&order=changed_at.desc&limit=500',
      );
      const history = rows.map(fromSupabaseOrderPaymentHistory);
      await writeJsonStorage(ADMIN_ORDER_PAYMENT_HISTORY_STORAGE_KEY, history).catch(() => undefined);
      return history;
    } catch {
      // Local payment history keeps the admin usable while Supabase permissions are being configured.
    }
  }

  const storedHistory = await readJsonStorage<AdminOrderPaymentHistoryEvent[] | null>(
    ADMIN_ORDER_PAYMENT_HISTORY_STORAGE_KEY,
    null,
  );

  if (storedHistory) {
    return storedHistory;
  }

  const orders = await loadAdminOrders();
  const localHistory = createOrderPaymentHistoryFromOrders(orders);
  await writeJsonStorage(ADMIN_ORDER_PAYMENT_HISTORY_STORAGE_KEY, localHistory);
  return localHistory;
};

export const saveAdminOrderPaymentHistory = async (history: AdminOrderPaymentHistoryEvent[]) => {
  await writeJsonStorage(ADMIN_ORDER_PAYMENT_HISTORY_STORAGE_KEY, history.slice(0, 500));
};

export const saveAdminOrders = async (orders: AdminOrder[]) => {
  await writeJsonStorage(ADMIN_ORDER_STORAGE_KEY, orders);

  if (!isSupabaseConfigured()) {
    return;
  }

  await Promise.all(
    orders.map((order) =>
      supabaseFetch(`orders?id=eq.${encodeURIComponent(order.id)}`, {
        method: 'PATCH',
        headers: { Prefer: 'return=minimal' },
        body: {
          courier_email: order.courierEmail ?? null,
          estimated_delivery_at: order.estimatedDeliveryAt ?? null,
          internal_note: order.internalNote ?? null,
          payment_operation_number: order.paymentOperationNumber ?? null,
          payment_proof_image_url: order.paymentProofImageUrl ?? null,
          payment_proof_submitted_at: order.paymentProofSubmittedAt ?? null,
          payment_status: order.paymentStatus,
          status: order.status,
        },
      }).catch(() => undefined),
    ),
  );
};

export const saveAdminOrderPatch = async (orders: AdminOrder[], orderId: string, patch: AdminOrderPatch) => {
  await writeJsonStorage(ADMIN_ORDER_STORAGE_KEY, orders);

  if (!isSupabaseConfigured()) {
    return;
  }

  if (Object.prototype.hasOwnProperty.call(patch, 'status') && patch.status) {
    await syncOrderStatusRpc(
      {
        orderId,
        status: patch.status,
      },
      {
        enqueueOutbox: upsertOutboxEntry,
        isSupabaseConfigured,
        recordSyncEvent: appendSyncEvent,
        rpcFetch: supabaseFetch,
      },
    );
  }

  if (Object.prototype.hasOwnProperty.call(patch, 'courierEmail')) {
    await syncCourierAssignmentRpc(
      {
        courierEmail: patch.courierEmail ?? '',
        orderId,
      },
      {
        enqueueOutbox: upsertOutboxEntry,
        isSupabaseConfigured,
        recordSyncEvent: appendSyncEvent,
        rpcFetch: supabaseFetch,
      },
    );
  }

  if (Object.prototype.hasOwnProperty.call(patch, 'paymentStatus') && patch.paymentStatus) {
    await syncPaymentStatusRpc(
      {
        note: patch.paymentStatusNote ?? '',
        orderId,
        paymentStatus: patch.paymentStatus,
      },
      {
        enqueueOutbox: upsertOutboxEntry,
        isSupabaseConfigured,
        recordSyncEvent: appendSyncEvent,
        rpcFetch: supabaseFetch,
      },
    );
  }

  const restPatch: AdminOrderPatch = {
    ...(Object.prototype.hasOwnProperty.call(patch, 'estimatedDeliveryAt')
      ? { estimatedDeliveryAt: patch.estimatedDeliveryAt }
      : {}),
    ...(Object.prototype.hasOwnProperty.call(patch, 'internalNote')
      ? { internalNote: patch.internalNote }
      : {}),
    ...(Object.prototype.hasOwnProperty.call(patch, 'paymentOperationNumber')
      ? { paymentOperationNumber: patch.paymentOperationNumber }
      : {}),
    ...(Object.prototype.hasOwnProperty.call(patch, 'paymentProofImageUrl')
      ? { paymentProofImageUrl: patch.paymentProofImageUrl }
      : {}),
    ...(Object.prototype.hasOwnProperty.call(patch, 'paymentProofSubmittedAt')
      ? { paymentProofSubmittedAt: patch.paymentProofSubmittedAt }
      : {}),
  };

  if (Object.keys(restPatch).length > 0) {
    await supabaseFetch(`orders?id=eq.${encodeURIComponent(orderId)}`, {
      method: 'PATCH',
      headers: { Prefer: 'return=minimal' },
      body: toSupabaseOrderPatch(restPatch),
    }).catch((error) =>
      appendSyncEvent({
        detail: getReadableSyncError(error),
        domain: 'admin-orders',
        entityId: orderId,
        level: 'warning',
        message: `Detalle de pedido ${orderId} quedo solo local.`,
      }).catch(() => undefined),
    );
  }
};
