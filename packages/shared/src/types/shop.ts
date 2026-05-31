export type Category = {
  id: string;
  name: string;
  accent: string;
};

export type Product = {
  id: string;
  name: string;
  description: string;
  price: number;
  oldPrice?: number;
  rating?: number;
  soldCount?: number;
  stock: number;
  minStock?: number;
  categoryId: string;
  imageUrl: string;
  unit: string;
  tag?: string;
  active: boolean;
  archivedAt?: string;
  archivedBy?: string;
  archiveReason?: string;
  barcode?: string;
  cost?: number;
  storeId?: string;
  updatedAt?: string;
};

export type CartLine = {
  productId: string;
  quantity: number;
};

export type PaymentMethod = 'Efectivo' | 'Yape' | 'Plin';

export type PaymentTiming = 'now' | 'onDelivery';

export type PaymentStatus = 'pending' | 'review_required' | 'verified' | 'rejected' | 'refunded';

export type DeliveryMethod = 'delivery' | 'pickup';

export type OrderStatus = 'pending' | 'confirmed' | 'ready' | 'delivered' | 'cancelled';

export type OrderSyncStatus = 'local' | 'queued' | 'syncing' | 'synced' | 'failed';

export type CheckoutForm = {
  name: string;
  phone: string;
  address: string;
  addressReference: string;
  deliveryZoneId: string;
  deliveryWindow: string;
  note: string;
  paymentTiming: PaymentTiming;
};
