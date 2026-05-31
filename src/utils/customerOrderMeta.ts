import type { OrderStatus, PaymentStatus } from '@appmayda/shared/customer';

export const customerOrderStatusMeta: Record<OrderStatus, {
  detail: string;
  label: string;
  nextAction: string;
  tone: 'blue' | 'green' | 'red' | 'yellow';
}> = {
  pending: {
    detail: 'Recibimos tu pedido y falta confirmacion de tienda.',
    label: 'Pendiente',
    nextAction: 'Te confirmaremos por WhatsApp.',
    tone: 'yellow',
  },
  confirmed: {
    detail: 'La tienda ya confirmo tu pedido.',
    label: 'Confirmado',
    nextAction: 'Estamos preparando tus productos.',
    tone: 'blue',
  },
  ready: {
    detail: 'Tu pedido esta listo.',
    label: 'Listo',
    nextAction: 'Solo falta despacho o recojo.',
    tone: 'green',
  },
  delivered: {
    detail: 'Pedido entregado correctamente.',
    label: 'Entregado',
    nextAction: 'Puedes repetir esta compra cuando quieras.',
    tone: 'green',
  },
  cancelled: {
    detail: 'Este pedido fue cancelado.',
    label: 'Cancelado',
    nextAction: 'Puedes armar un nuevo pedido desde el catalogo.',
    tone: 'red',
  },
};

export const customerPaymentStatusTone: Record<PaymentStatus, 'blue' | 'green' | 'red' | 'yellow'> = {
  pending: 'yellow',
  review_required: 'yellow',
  verified: 'green',
  rejected: 'red',
  refunded: 'blue',
};
