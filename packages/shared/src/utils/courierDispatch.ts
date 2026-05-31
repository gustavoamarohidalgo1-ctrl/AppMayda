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
export type CourierRoutePlanCourier = {
  email: string;
  role?: string;
};

export type CourierWorkloadLine = {
  activeCount: number;
  assignedOrderIds: string[];
  cashToCollect: number;
  courierEmail: string;
  deliveredToday: number;
  onTheWayCount: number;
  readyCount: number;
};

export type CourierRoutePlanOrder<Order extends AdminOrder = AdminOrder> = CourierDispatchOrder<Order> & {
  assignmentReason: string;
  etaMinutes: number;
  sequence: number;
  suggestedCourierEmail?: string;
};

export type CourierRoutePlanGroup<Order extends AdminOrder = AdminOrder> = Omit<CourierDispatchGroup<Order>, 'orders'> & {
  orders: Array<CourierRoutePlanOrder<Order>>;
};

export type CourierRoutePlan<Order extends AdminOrder = AdminOrder> = {
  courierWorkloads: CourierWorkloadLine[];
  routes: Array<CourierRoutePlanGroup<Order>>;
  summary: CourierDispatchSummary & {
    activeRouteCount: number;
    assignedReadyCount: number;
    unassignedReadyCount: number;
  };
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

const isActiveDeliveryOrder = (order: AdminOrder) =>
  order.deliveryMethod === 'delivery' && !['cancelled', 'delivered'].includes(order.status);

const isOrderDeliveredToday = (
  order: AdminOrder,
  now: Date,
  statusHistoryByOrderId: Record<string, CourierDispatchStatusHistoryEvent[]> = {},
) => {
  const statusHistory = statusHistoryByOrderId[order.id] ?? [];
  const deliveredHistoryEvent = statusHistory.some(
    (event) => event.nextStatus === 'delivered' && isSameLocalDay(event.changedAt, now),
  );

  return deliveredHistoryEvent || (order.status === 'delivered' && isSameLocalDay(order.createdAt, now));
};

const createEmptyCourierWorkload = (courierEmail: string): CourierWorkloadLine => ({
  activeCount: 0,
  assignedOrderIds: [],
  cashToCollect: 0,
  courierEmail,
  deliveredToday: 0,
  onTheWayCount: 0,
  readyCount: 0,
});

export const buildCourierWorkloads = (
  orders: AdminOrder[],
  couriers: CourierRoutePlanCourier[],
  now: Date = new Date(),
  {
    statusHistoryByOrderId = {},
  }: {
    statusHistoryByOrderId?: Record<string, CourierDispatchStatusHistoryEvent[]>;
  } = {},
): CourierWorkloadLine[] => {
  const workloadByEmail = new Map(
    couriers
      .filter((courier) => courier.email)
      .map((courier) => [courier.email, createEmptyCourierWorkload(courier.email)]),
  );

  orders.forEach((order) => {
    const courierEmail = order.courierEmail;

    if (!courierEmail || !workloadByEmail.has(courierEmail)) {
      return;
    }

    const workload = workloadByEmail.get(courierEmail)!;

    if (isActiveDeliveryOrder(order)) {
      workload.activeCount += 1;
      workload.assignedOrderIds.push(order.id);

      if (order.status === 'ready') {
        workload.readyCount += 1;
      }

      if (order.estimatedDeliveryAt && order.status === 'ready') {
        workload.onTheWayCount += 1;
      }

      if (order.paymentMethod === 'Efectivo') {
        workload.cashToCollect += order.total;
      }
    }

    if (isOrderDeliveredToday(order, now, statusHistoryByOrderId)) {
      workload.deliveredToday += 1;
    }
  });

  return [...workloadByEmail.values()].sort((first, second) => {
    if (first.activeCount !== second.activeCount) {
      return first.activeCount - second.activeCount;
    }

    if (first.readyCount !== second.readyCount) {
      return first.readyCount - second.readyCount;
    }

    return first.courierEmail.localeCompare(second.courierEmail);
  });
};

export const suggestCourierForOrder = (
  order: AdminOrder,
  workloads: CourierWorkloadLine[],
) => {
  if (order.courierEmail) {
    return order.courierEmail;
  }

  const [bestCourier] = workloads;

  return bestCourier?.courierEmail;
};

export const buildCourierRoutePlan = <Order extends AdminOrder>({
  couriers,
  now = new Date(),
  orders,
  statusHistoryByOrderId = {},
}: {
  couriers: CourierRoutePlanCourier[];
  now?: Date;
  orders: Order[];
  statusHistoryByOrderId?: Record<string, CourierDispatchStatusHistoryEvent[]>;
}): CourierRoutePlan<Order> => {
  const mutableWorkloads = buildCourierWorkloads(orders, couriers, now, { statusHistoryByOrderId });
  const workloadByEmail = new Map(mutableWorkloads.map((workload) => [workload.courierEmail, workload]));
  const dispatchGroups = buildCourierDispatchGroups(orders, now);
  let sequence = 0;
  const routes = dispatchGroups.map<CourierRoutePlanGroup<Order>>((group) => ({
    ...group,
    orders: group.orders.map((dispatchOrder) => {
      const sortedWorkloads = [...workloadByEmail.values()].sort((first, second) => {
        const firstScore = first.activeCount * 4 + first.readyCount * 2 + first.onTheWayCount + first.cashToCollect / 100;
        const secondScore = second.activeCount * 4 + second.readyCount * 2 + second.onTheWayCount + second.cashToCollect / 100;

        if (firstScore !== secondScore) {
          return firstScore - secondScore;
        }

        return first.courierEmail.localeCompare(second.courierEmail);
      });
      const suggestedCourierEmail = suggestCourierForOrder(dispatchOrder.order, sortedWorkloads);
      const assignedWorkload = suggestedCourierEmail ? workloadByEmail.get(suggestedCourierEmail) : undefined;

      if (!dispatchOrder.order.courierEmail && assignedWorkload) {
        assignedWorkload.activeCount += 1;
        assignedWorkload.readyCount += 1;
        assignedWorkload.assignedOrderIds.push(dispatchOrder.order.id);

        if (dispatchOrder.order.paymentMethod === 'Efectivo') {
          assignedWorkload.cashToCollect += dispatchOrder.order.total;
        }
      }

      sequence += 1;

      return {
        ...dispatchOrder,
        assignmentReason: dispatchOrder.order.courierEmail
          ? 'Asignado manualmente'
          : suggestedCourierEmail
            ? 'Sugerido por menor carga activa'
            : 'Sin repartidor disponible',
        etaMinutes: getCourierDispatchEtaMinutes(dispatchOrder.zoneId),
        sequence,
        suggestedCourierEmail,
      };
    }),
  }));
  const finalWorkloads = [...workloadByEmail.values()].sort((first, second) => {
    if (first.activeCount !== second.activeCount) {
      return first.activeCount - second.activeCount;
    }

    return first.courierEmail.localeCompare(second.courierEmail);
  });
  const baseSummary = buildCourierDispatchSummary(orders, now, { statusHistoryByOrderId });
  const readyDeliveryOrders = orders.filter(isCourierDispatchOrderReady);

  return {
    courierWorkloads: finalWorkloads,
    routes,
    summary: {
      ...baseSummary,
      activeRouteCount: routes.length,
      assignedReadyCount: readyDeliveryOrders.filter((order) => Boolean(order.courierEmail)).length,
      unassignedReadyCount: readyDeliveryOrders.filter((order) => !order.courierEmail).length,
    },
  };
};
