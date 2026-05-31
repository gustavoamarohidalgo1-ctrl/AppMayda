import { DEFAULT_DELIVERY_ZONE_ID } from '../config/business';
import type { CheckoutForm, DeliveryMethod, PaymentMethod, PaymentStatus } from '../types/shop';
import { normalizeStoreId } from './multiStore';
import { deriveInitialPaymentStatus } from './paymentStatus';
import { getPaymentProofStoragePath } from './paymentProof';

export type CustomerOrderPayloadSource = {
  couponCode?: string;
  createdAt: string;
  customer: CheckoutForm;
  deliveryFee?: number;
  deliveryMethod: DeliveryMethod;
  discount?: number;
  id: string;
  items: Array<{
    productId: string;
    quantity: number;
  }>;
  paymentMethod: PaymentMethod;
  paymentOperationNumber?: string;
  paymentProofImageUrl?: string;
  paymentProofSubmittedAt?: string;
  paymentStatus?: PaymentStatus;
  storeId?: string;
};

export const createCustomerOrderRpcInput = (order: CustomerOrderPayloadSource) => ({
  id: order.id,
  store_id: normalizeStoreId(order.storeId),
  customer_name: order.customer.name,
  customer_phone: order.customer.phone,
  customer_address: order.customer.address,
  address_reference: order.customer.addressReference || null,
  delivery_zone_id: order.customer.deliveryZoneId || DEFAULT_DELIVERY_ZONE_ID,
  delivery_window: order.customer.deliveryWindow || null,
  note: order.customer.note || null,
  delivery_method: order.deliveryMethod,
  payment_method: order.paymentMethod,
  payment_operation_number: order.paymentOperationNumber?.trim() || null,
  payment_proof_image_url: getPaymentProofStoragePath(order.paymentProofImageUrl),
  payment_proof_submitted_at: order.paymentProofSubmittedAt ?? null,
  payment_status: deriveInitialPaymentStatus(order.paymentMethod, order.customer.paymentTiming),
  payment_timing: order.customer.paymentTiming,
  coupon_code: order.couponCode ?? null,
  delivery_fee: order.deliveryFee ?? 0,
  discount_amount: order.discount ?? 0,
  created_at: order.createdAt,
  items: order.items.map((item) => ({
    product_id: item.productId,
    quantity: item.quantity,
  })),
});
