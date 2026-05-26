import type { OrderStatus, PaymentStatus } from '@appmayda/shared/customer';

export const customerOrderStatusMeta: Record<OrderStatus, { label: string; tone: 'blue' | 'green' | 'red' | 'yellow' }> = {
  pending: { label: 'Pendiente', tone: 'yellow' },
  confirmed: { label: 'Confirmado', tone: 'blue' },
  ready: { label: 'Listo', tone: 'green' },
  delivered: { label: 'Entregado', tone: 'green' },
  cancelled: { label: 'Cancelado', tone: 'red' },
};

export const customerPaymentStatusTone: Record<PaymentStatus, 'blue' | 'green' | 'red' | 'yellow'> = {
  pending: 'yellow',
  review_required: 'yellow',
  verified: 'green',
  rejected: 'red',
  refunded: 'blue',
};
