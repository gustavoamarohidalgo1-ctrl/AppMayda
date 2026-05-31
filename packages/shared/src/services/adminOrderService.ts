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
import {
  ADMIN_ORDER_PAGE_SIZE,
  filterIndexedAdminOrders,
  indexAdminOrders,
  paginateItems,
  sortAdminOrdersByRecency,
  type AdminOrderDateFilter,
  type AdminOrderFilter,
  type AdminPaymentFilter,
  type PaginationResult,
} from '../utils/adminPerformance';
import { getReadableSyncError } from '../utils/syncCenter';
import { normalizeStoreId } from '../utils/multiStore';
import { normalizePaymentStatus } from '../utils/paymentStatus';
import { upsertOutboxEntry } from './outboxService';
import { isSupabaseConfigured, supabaseFetch, supabaseFetchWithResponse } from './supabaseClient';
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
  storeId?: string;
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
  store_id?: string | null;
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

export type AdminOrdersPageOptions = {
  courierFilter?: string;
  dateFilter?: AdminOrderDateFilter;
  filter?: AdminOrderFilter;
  page?: number;
  pageSize?: number;
  paymentFilter?: AdminPaymentFilter;
  searchTerm?: string;
};

export type AdminOrdersPage = PaginationResult<AdminOrder> & {
  source: 'local' | 'remote' | 'rpc';
};

type AdminOrdersPageRpcResponse = {
  currentPage?: number;
  items?: SupabaseAdminOrder[];
  pageCount?: number;
  pageSize?: number;
  source?: 'rpc';
  totalCount?: number;
};

const getSafePage = (page?: number) => Math.max(1, Math.floor(page ?? 1) || 1);

const getSafePageSize = (pageSize?: number) =>
  Math.max(1, Math.min(100, Math.floor(pageSize ?? ADMIN_ORDER_PAGE_SIZE) || ADMIN_ORDER_PAGE_SIZE));

const parseContentRangeTotal = (contentRange: string | null, fallbackTotal: number) => {
  if (!contentRange) {
    return fallbackTotal;
  }

  const total = Number(contentRange.split('/')[1]);

  return Number.isFinite(total) ? total : fallbackTotal;
};

const createOrdersPageFromRemoteRows = ({
  currentPage,
  pageCount,
  pageSize,
  rows,
  source,
  totalCount,
}: {
  currentPage: number;
  pageCount: number;
  pageSize: number;
  rows: SupabaseAdminOrder[];
  source: AdminOrdersPage['source'];
  totalCount: number;
}): AdminOrdersPage => {
  const startIndex = rows.length > 0 ? (currentPage - 1) * pageSize + 1 : 0;

  return {
    currentPage,
    endIndex: rows.length > 0 ? startIndex + rows.length - 1 : 0,
    hasNextPage: currentPage < pageCount,
    hasPreviousPage: currentPage > 1,
    items: rows.map(fromSupabaseOrder),
    pageCount,
    pageSize,
    source,
    startIndex,
    totalCount,
  };
};

const createOrderPageRpcBody = ({
  courierFilter = 'all',
  dateFilter = 'all',
  filter = 'active',
  page,
  pageSize,
  paymentFilter = 'all',
  searchTerm = '',
}: Required<Pick<AdminOrdersPageOptions, 'page' | 'pageSize'>> & Omit<AdminOrdersPageOptions, 'page' | 'pageSize'>) => ({
  courier_filter_input: courierFilter,
  date_filter_input: dateFilter,
  filter_input: filter,
  page_input: page,
  page_size_input: pageSize,
  payment_filter_input: paymentFilter,
  search_input: searchTerm,
});

const createRemoteOrdersPagePath = ({
  courierFilter = 'all',
  dateFilter = 'all',
  filter = 'active',
  page,
  pageSize,
  paymentFilter = 'all',
  searchTerm = '',
}: Required<Pick<AdminOrdersPageOptions, 'page' | 'pageSize'>> & Omit<AdminOrdersPageOptions, 'page' | 'pageSize'>) => {
  const offset = (page - 1) * pageSize;
  const params = new URLSearchParams({
    limit: String(pageSize),
    offset: String(offset),
    order: 'created_at.desc',
    select: '*,order_items(*)',
  });

  if (filter === 'active') {
    params.set('status', 'not.in.(delivered,cancelled)');
  } else if (filter === 'historical') {
    params.set('status', 'in.(delivered,cancelled)');
  } else if (filter !== 'all' && filter !== 'delayed') {
    params.set('status', `eq.${filter}`);
  }

  if (paymentFilter !== 'all') {
    params.set('payment_method', `eq.${paymentFilter}`);
  }

  if (courierFilter === 'unassigned') {
    params.set('courier_email', 'is.null');
  } else if (courierFilter !== 'all') {
    params.set('courier_email', `eq.${courierFilter}`);
  }

  if (dateFilter === 'today' || dateFilter === 'week') {
    const now = new Date();
    const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const startDate = dateFilter === 'today'
      ? startOfToday
      : new Date(startOfToday.getTime() - startOfToday.getDay() * 24 * 60 * 60 * 1000);

    params.set('created_at', `gte.${startDate.toISOString()}`);
  }

  const query = searchTerm.trim();

  if (query) {
    const escapedQuery = query.replace(/[*,()]/g, ' ');
    params.set(
      'or',
      [
        `id.ilike.*${escapedQuery}*`,
        `customer_name.ilike.*${escapedQuery}*`,
        `customer_phone.ilike.*${escapedQuery}*`,
        `customer_address.ilike.*${escapedQuery}*`,
        `courier_email.ilike.*${escapedQuery}*`,
        `payment_operation_number.ilike.*${escapedQuery}*`,
      ].join(','),
    );
  }

  return `orders?${params.toString()}`;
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
  storeId: normalizeStoreId(order.store_id),
  subtotal: Number(order.subtotal ?? 0),
  syncStatus: 'synced',
  total: Number(order.total),
});

const normalizeAdminOrder = (order: AdminOrder): AdminOrder => ({
  ...order,
  paymentStatus: normalizePaymentStatus(order.paymentStatus, order.paymentMethod, order.paymentTiming),
  storeId: normalizeStoreId(order.storeId),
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
    storeId: 'main',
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
    storeId: 'main',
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
    } catch (error) {
      await appendSyncEvent({
        detail: getReadableSyncError(error),
        domain: 'admin-orders',
        level: 'warning',
        message: 'No se pudo cargar pedidos remotos; el admin esta usando respaldo local.',
      }).catch(() => undefined);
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
    storeId?: string;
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
      storeId: normalizeStoreId(order.storeId),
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

export const loadAdminOrdersPage = async (options: AdminOrdersPageOptions = {}): Promise<AdminOrdersPage> => {
  const page = getSafePage(options.page);
  const pageSize = getSafePageSize(options.pageSize);

  if (isSupabaseConfigured()) {
    try {
      const rpcPage = await supabaseFetch<AdminOrdersPageRpcResponse>('rpc/get_admin_order_page', {
        method: 'POST',
        body: createOrderPageRpcBody({
          ...options,
          page,
          pageSize,
        }),
      });
      const rows = rpcPage.items ?? [];
      const totalCount = Number(rpcPage.totalCount ?? rows.length);
      const resolvedPageSize = getSafePageSize(rpcPage.pageSize ?? pageSize);
      const pageCount = Math.max(1, Number(rpcPage.pageCount ?? Math.ceil(totalCount / resolvedPageSize)));
      const currentPage = Math.min(getSafePage(rpcPage.currentPage ?? page), pageCount);

      return createOrdersPageFromRemoteRows({
        currentPage,
        pageCount,
        pageSize: resolvedPageSize,
        rows,
        source: 'rpc',
        totalCount,
      });
    } catch (rpcError) {
      if (options.filter === 'delayed') {
        await appendSyncEvent({
          detail: getReadableSyncError(rpcError),
          domain: 'admin-orders',
          level: 'warning',
          message: 'No se pudo paginar pedidos por RPC; el admin esta usando paginacion local.',
        }).catch(() => undefined);
      }
    }
  }

  if (isSupabaseConfigured() && options.filter !== 'delayed') {
    try {
      const response = await supabaseFetchWithResponse<SupabaseAdminOrder[]>(
        createRemoteOrdersPagePath({
          ...options,
          page,
          pageSize,
        }),
        {
          headers: {
            Prefer: 'count=exact',
          },
        },
      );
      const totalCount = parseContentRangeTotal(response.headers.get('content-range'), response.data.length);
      const pageCount = Math.max(1, Math.ceil(totalCount / pageSize));
      const currentPage = Math.min(page, pageCount);

      return createOrdersPageFromRemoteRows({
        currentPage,
        pageCount,
        pageSize,
        rows: response.data,
        source: 'remote',
        totalCount,
      });
    } catch (error) {
      await appendSyncEvent({
        detail: getReadableSyncError(error),
        domain: 'admin-orders',
        level: 'warning',
        message: 'No se pudo paginar pedidos remotos; el admin esta usando paginacion local.',
      }).catch(() => undefined);
    }
  }

  const localOrders = sortAdminOrdersByRecency(await loadAdminOrders());
  const filteredOrders = filterIndexedAdminOrders(indexAdminOrders(localOrders), {
    courierFilter: options.courierFilter ?? 'all',
    dateFilter: options.dateFilter ?? 'all',
    filter: options.filter ?? 'active',
    paymentFilter: options.paymentFilter ?? 'all',
    searchTerm: options.searchTerm ?? '',
  });
  const paginatedOrders = paginateItems(filteredOrders, page, pageSize);

  return {
    ...paginatedOrders,
    source: 'local',
  };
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

  await appendSyncEvent({
    detail: 'saveAdminOrders solo persiste el snapshot local; usa saveAdminOrderPatch para RPCs auditados.',
    domain: 'admin-orders',
    level: 'warning',
    message: 'Guardado masivo remoto bloqueado por seguridad.',
  }).catch(() => undefined);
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
