import type { OrderStatus } from '../types/shop';

export const ORDER_STATUS_TRANSITIONS: Record<OrderStatus, OrderStatus[]> = {
  pending: ['confirmed', 'cancelled'],
  confirmed: ['ready', 'cancelled'],
  ready: ['delivered', 'cancelled'],
  delivered: [],
  cancelled: [],
};

export const canTransitionOrderStatus = (currentStatus: OrderStatus, nextStatus: OrderStatus) => {
  if (currentStatus === nextStatus) {
    return true;
  }

  return ORDER_STATUS_TRANSITIONS[currentStatus].includes(nextStatus);
};

export const getNextOperationalOrderStatus = (status: OrderStatus) => {
  if (status === 'pending') {
    return 'confirmed';
  }

  if (status === 'confirmed') {
    return 'ready';
  }

  if (status === 'ready') {
    return 'delivered';
  }

  return null;
};
