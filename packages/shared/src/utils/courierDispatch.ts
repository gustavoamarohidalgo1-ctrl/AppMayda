import type { AdminOrder } from '../services/adminOrderService';
import { DEFAULT_DELIVERY_ZONE_ID, DELIVERY_ZONES, getDeliveryZoneById } from '../config/business';
import { getAdminOrderAgeMinutes } from './adminPerformance';

export type CourierDispatchPriorityTone = 'green' | 'red' | 'yellow';

export type CourierDispatchPriority = {
  detail: string;
  label: string;
  score: number;
  tone: CourierDispatchPriorityTone;
};

export type CourierDispatchOrder<Order extends AdminOrder = AdminOrder> = {
  cashToCollect: number;
  order: Order;
  paymentSignal: string;
  priority: CourierDispatchPriority;
  routeRank: number;
  zoneHint: string;
  zoneId: string;
  zoneLabel: string;
};

export type CourierDispatchGroup<Order extends AdminOrder = AdminOrder> = {
  orders: Array<CourierDispatchOrder<Order>>;
  routeRank: number;
  totalCashToCollect: number;
  zoneHint: string;
  zoneId: string;
  zoneLabel: string;
};

export type CourierDispatchSummary = {
  cashToCollect: number;
  deliveredToday: number;
  pendingDispatch: number;
};
export type CourierDispatchStatusHistoryEvent = {
  changedAt: string;
  nextStatus: string;
};

const zoneRankById = new Map(DELIVERY_ZONES.map((zone, index) => [zone.id, index]));

const getZoneRank = (zoneId: string) => zoneRankById.get(zoneId) ?? DELIVERY_ZONES.length;

const isSameLocalDay = (value: string, now: Date) => {
  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return false;
  }

  return (
    date.getFullYear() === now.getFullYear() &&
    date.getMonth() === now.getMonth() &&
    date.getDate() === now.getDate()
  );
};

export const isCourierDispatchOrderReady = (order: AdminOrder) =>
  order.deliveryMethod === 'delivery' && order.status === 'ready';

export const getCourierDispatchEtaMinutes = (zoneId?: string) => {
  if (zoneId === 'near') {
    return 15;
  }

  if (zoneId === 'extended') {
    return 40;
  }

  return 25;
};

export const getCourierPaymentSignal = (order: AdminOrder) => {
  if (order.paymentStatus === 'verified') {
    return 'Pago confirmado';
  }

  if (order.paymentMethod === 'Efectivo') {
    return 'Cobrar efectivo';
  }

  if (order.paymentStatus === 'review_required') {
    return 'Pago en revision';
  }

  if (order.paymentStatus === 'rejected') {
    return 'Pago rechazado';
  }

  if (order.paymentStatus === 'refunded') {
    return 'Pago devuelto';
  }

  return 'Pago pendiente';
};

export const getCourierDispatchPriority = (
  order: AdminOrder,
  now: number | Date = Date.now(),
): CourierDispatchPriority => {
  const timestampNow = now instanceof Date ? now.getTime() : now;
  const ageMinutes = getAdminOrderAgeMinutes(order.createdAt, timestampNow);
  const zoneId = order.deliveryZoneId ?? DEFAULT_DELIVERY_ZONE_ID;
  const zoneRank = getZoneRank(zoneId);
  const paymentReady = order.paymentStatus === 'verified' || order.paymentMethod === 'Efectivo';
  const ageScore = ageMinutes >= 90 ? 4 : ageMinutes >= 60 ? 3 : ageMinutes >= 30 ? 2 : ageMinutes >= 15 ? 1 : 0;
  const score = ageScore * 3 + zoneRank + (paymentReady ? 1 : 0);
  const label = score >= 9 || ageMinutes >= 60 ? 'Alta' : score >= 5 ? 'Media' : 'Normal';
  const tone: CourierDispatchPriorityTone = label === 'Alta' ? 'red' : label === 'Media' ? 'yellow' : 'green';

  return {
    detail: `${ageMinutes} min espera · ${getCourierPaymentSignal(order)} · ${getDeliveryZoneById(zoneId).label}`,
    label,
    score,
    tone,
  };
};

export const buildCourierDispatchGroups = <Order extends AdminOrder>(
  orders: Order[],
  now: number | Date = Date.now(),
): Array<CourierDispatchGroup<Order>> => {
  const dispatchOrders = orders
    .filter(isCourierDispatchOrderReady)
    .map<CourierDispatchOrder<Order>>((order) => {
      const zone = getDeliveryZoneById(order.deliveryZoneId ?? DEFAULT_DELIVERY_ZONE_ID);
      const routeRank = getZoneRank(zone.id);

      return {
        cashToCollect: order.paymentMethod === 'Efectivo' ? order.total : 0,
        order,
        paymentSignal: getCourierPaymentSignal(order),
        priority: getCourierDispatchPriority(order, now),
        routeRank,
        zoneHint: zone.hint,
        zoneId: zone.id,
        zoneLabel: zone.label,
      };
    })
    .sort((first, second) => {
      if (first.routeRank !== second.routeRank) {
        return first.routeRank - second.routeRank;
      }

      if (first.priority.score !== second.priority.score) {
        return second.priority.score - first.priority.score;
      }

      return Date.parse(first.order.createdAt) - Date.parse(second.order.createdAt);
    });
  const groups = new Map<string, CourierDispatchGroup<Order>>();

  dispatchOrders.forEach((dispatchOrder) => {
    const currentGroup = groups.get(dispatchOrder.zoneId) ?? {
      orders: [],
      routeRank: dispatchOrder.routeRank,
      totalCashToCollect: 0,
      zoneHint: dispatchOrder.zoneHint,
      zoneId: dispatchOrder.zoneId,
      zoneLabel: dispatchOrder.zoneLabel,
    };

    currentGroup.orders.push(dispatchOrder);
    currentGroup.totalCashToCollect += dispatchOrder.cashToCollect;
    groups.set(dispatchOrder.zoneId, currentGroup);
  });

  return [...groups.values()].sort((first, second) => first.routeRank - second.routeRank);
};

export const buildCourierDispatchSummary = (
  orders: AdminOrder[],
  now: Date = new Date(),
  {
    statusHistoryByOrderId = {},
  }: {
    statusHistoryByOrderId?: Record<string, CourierDispatchStatusHistoryEvent[]>;
  } = {},
): CourierDispatchSummary => {
  const activeDeliveryOrders = orders.filter(
    (order) => order.deliveryMethod === 'delivery' && !['cancelled', 'delivered'].includes(order.status),
  );
  const wasDeliveredToday = (order: AdminOrder) => {
    const statusHistory = statusHistoryByOrderId[order.id] ?? [];
    const deliveredHistoryEvent = statusHistory.some(
      (event) => event.nextStatus === 'delivered' && isSameLocalDay(event.changedAt, now),
    );

    return deliveredHistoryEvent || (order.status === 'delivered' && isSameLocalDay(order.createdAt, now));
  };

  return {
    cashToCollect: activeDeliveryOrders
      .filter((order) => order.paymentMethod === 'Efectivo')
      .reduce((total, order) => total + order.total, 0),
    deliveredToday: orders.filter((order) => order.deliveryMethod === 'delivery' && wasDeliveredToday(order)).length,
    pendingDispatch: activeDeliveryOrders.length,
  };
};
