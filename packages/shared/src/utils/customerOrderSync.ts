import { DEFAULT_DELIVERY_ZONE_ID } from '../config/business';
import type {
  CheckoutForm,
  DeliveryMethod,
  OrderStatus,
  OrderSyncStatus,
  PaymentMethod,
  PaymentStatus,
} from '../types/shop';
import { normalizeStoreId } from './multiStore';
import { normalizePaymentStatus } from './paymentStatus';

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
  paymentProofUploadKey?: string;
  paymentProofLocalUri?: string;
  paymentProofMimeType?: string;
  paymentOperationNumber?: string;
  paymentProofImageUrl?: string;
  paymentProofSubmittedAt?: string;
  paymentProofUploadStatus?: PaymentProofUploadStatus;
  paymentStatus: PaymentStatus;
  status: OrderStatus;
  storeId?: string;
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

export type SupabaseCustomerOrderStatus = {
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
  store_id?: string | null;
  subtotal?: number | null;
  total: number;
};

export type CustomerOrderCreateRpcResponse =
  | SupabaseCustomerOrderStatus
  | SupabaseCustomerOrderStatus[]
  | undefined;

export const getOrderSubtotal = (order: SavedOrder) =>
  order.subtotal ?? order.items.reduce((total, item) => total + item.price * item.quantity, 0);

export const createFallbackOrderFromRemote = (
  remoteOrder: SupabaseCustomerOrderStatus,
  fallbackOrderId = remoteOrder.id,
): SavedOrder => ({
  createdAt: remoteOrder.client_created_at ?? remoteOrder.created_at,
  customer: {
    address: remoteOrder.customer_address ?? '',
    addressReference: remoteOrder.address_reference ?? '',
    deliveryZoneId: remoteOrder.delivery_zone_id ?? DEFAULT_DELIVERY_ZONE_ID,
    deliveryWindow: remoteOrder.delivery_window ?? 'Lo antes posible',
    name: remoteOrder.customer_name ?? 'Cliente',
    note: remoteOrder.note ?? '',
    paymentTiming: remoteOrder.payment_timing ?? 'onDelivery',
    phone: remoteOrder.customer_phone ?? '',
  },
  deliveryFee: Number(remoteOrder.delivery_fee ?? 0),
  deliveryMethod: remoteOrder.delivery_method,
  discount: Number(remoteOrder.discount_amount ?? 0),
  id: remoteOrder.id || fallbackOrderId,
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
  storeId: normalizeStoreId(remoteOrder.store_id),
  subtotal: Number(remoteOrder.subtotal ?? 0),
  syncStatus: 'synced',
  total: Number(remoteOrder.total),
});

export const fromSupabaseCustomerOrder = (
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
    storeId: normalizeStoreId(remoteOrder.store_id ?? fallbackOrder.storeId),
    subtotal: Number(remoteOrder.subtotal ?? fallbackOrder.subtotal ?? getOrderSubtotal(fallbackOrder)),
    syncStatus: 'synced',
    total: Number(remoteOrder.total),
  };
};

export const getFirstCustomerOrderCreateResult = (response: CustomerOrderCreateRpcResponse) =>
  Array.isArray(response) ? response[0] : response;

export const reconcileCustomerOrderCreateSync = ({
  orderId,
  remoteOrder,
  storedOrders,
  syncedAt = new Date().toISOString(),
}: {
  orderId: string;
  remoteOrder: SupabaseCustomerOrderStatus;
  storedOrders: SavedOrder[];
  syncedAt?: string;
}) => {
  const fallbackOrder =
    storedOrders.find((order) => order.id === remoteOrder.id || order.id === orderId) ??
    createFallbackOrderFromRemote(remoteOrder, orderId);
  const syncedOrder: SavedOrder = {
    ...fromSupabaseCustomerOrder(fallbackOrder, remoteOrder),
    lastSyncAttemptAt: syncedAt,
    syncError: undefined,
    syncStatus: 'synced',
  };
  let insertedSyncedOrder = false;
  const nextOrders = storedOrders.flatMap((order) => {
    if (order.id !== syncedOrder.id && order.id !== orderId) {
      return [order];
    }

    if (insertedSyncedOrder) {
      return [];
    }

    insertedSyncedOrder = true;
    return [syncedOrder];
  });

  return {
    nextOrders: (insertedSyncedOrder ? nextOrders : [syncedOrder, ...nextOrders]).slice(0, 30),
    syncedOrder,
  };
};
