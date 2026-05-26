import { useEffect, useMemo, useState } from 'react';

import type {
  AdminOrder,
  AdminOrderCourierHistoryEvent,
  AdminOrderPaymentHistoryEvent,
  AdminOrderStatusHistoryEvent,
} from '../services/adminOrderService';
import type { AuditEvent } from '../services/auditService';
import type { StockMovement } from '../services/inventoryService';
import type { OrderStatus } from '../types/shop';
import {
  ADMIN_ORDER_PAGE_SIZE,
  filterIndexedAdminOrders,
  getAdminOrderAgeMinutes,
  indexAdminOrders,
  isDelayedAdminOrder,
  paginateItems,
  sortAdminOrdersByRecency,
  splitAdminOrdersByLifecycle,
  type AdminOrderDateFilter,
  type AdminOrderFilter,
  type AdminPaymentFilter,
} from '../utils/adminPerformance';

export const useAdminOrders = ({
  auditEvents,
  orderCourierHistory,
  orderPaymentHistory,
  orders,
  orderStatusHistory,
  sessionClock,
  stockMovements,
}: {
  auditEvents: AuditEvent[];
  orderCourierHistory: AdminOrderCourierHistoryEvent[];
  orderPaymentHistory: AdminOrderPaymentHistoryEvent[];
  orders: AdminOrder[];
  orderStatusHistory: AdminOrderStatusHistoryEvent[];
  sessionClock: Date;
  stockMovements: StockMovement[];
}) => {
  const [orderSearchTerm, setOrderSearchTerm] = useState('');
  const [orderPage, setOrderPage] = useState(1);
  const [orderFilter, setOrderFilter] = useState<AdminOrderFilter>('active');
  const [orderDateFilter, setOrderDateFilter] = useState<AdminOrderDateFilter>('all');
  const [courierFilter, setCourierFilter] = useState('all');
  const [paymentFilter, setPaymentFilter] = useState<AdminPaymentFilter>('all');

  useEffect(() => {
    setOrderPage(1);
  }, [courierFilter, orderDateFilter, orderFilter, orderSearchTerm, paymentFilter]);

  const sortedOrders = useMemo(() => sortAdminOrdersByRecency(orders), [orders]);
  const orderStatusHistoryByOrderId = useMemo(() => {
    const groupedHistory: Record<string, AdminOrderStatusHistoryEvent[]> = {};

    orderStatusHistory.forEach((event) => {
      groupedHistory[event.orderId] = [...(groupedHistory[event.orderId] ?? []), event];
    });

    return groupedHistory;
  }, [orderStatusHistory]);
  const orderCourierHistoryByOrderId = useMemo(() => {
    const groupedHistory: Record<string, AdminOrderCourierHistoryEvent[]> = {};

    orderCourierHistory.forEach((event) => {
      groupedHistory[event.orderId] = [...(groupedHistory[event.orderId] ?? []), event];
    });

    return groupedHistory;
  }, [orderCourierHistory]);
  const orderPaymentHistoryByOrderId = useMemo(() => {
    const groupedHistory: Record<string, AdminOrderPaymentHistoryEvent[]> = {};

    orderPaymentHistory.forEach((event) => {
      groupedHistory[event.orderId] = [...(groupedHistory[event.orderId] ?? []), event];
    });

    return groupedHistory;
  }, [orderPaymentHistory]);
  const orderAuditEventsByOrderId = useMemo(() => {
    const groupedEvents: Record<string, AuditEvent[]> = {};

    auditEvents
      .filter((event) => event.entityType === 'order')
      .forEach((event) => {
        groupedEvents[event.entityId] = [...(groupedEvents[event.entityId] ?? []), event];
      });

    return groupedEvents;
  }, [auditEvents]);
  const orderStockMovementsByOrderId = useMemo(() => {
    const groupedMovements: Record<string, StockMovement[]> = {};

    stockMovements.forEach((movement) => {
      const normalizedReason = movement.reason.toLowerCase();

      sortedOrders.forEach((order) => {
        if (!normalizedReason.includes(order.id.toLowerCase())) {
          return;
        }

        groupedMovements[order.id] = [...(groupedMovements[order.id] ?? []), movement];
      });
    });

    return groupedMovements;
  }, [sortedOrders, stockMovements]);
  const orderLifecycle = useMemo(() => splitAdminOrdersByLifecycle(sortedOrders), [sortedOrders]);
  const indexedOrders = useMemo(() => indexAdminOrders(sortedOrders), [sortedOrders]);
  const delayedOrders = useMemo(() => {
    const now = Date.now();

    return sortedOrders.filter((order) => isDelayedAdminOrder(order, now));
  }, [sortedOrders]);
  const readyOrders = useMemo(() => {
    return sortedOrders.filter((order) => order.status === 'ready');
  }, [sortedOrders]);
  const readyOrdersWithoutCourier = useMemo(() => {
    return readyOrders.filter((order) => order.deliveryMethod === 'delivery' && !order.courierEmail);
  }, [readyOrders]);
  const cashOrders = useMemo(() => {
    return sortedOrders.filter(
      (order) => order.paymentMethod === 'Efectivo' && !['cancelled', 'delivered'].includes(order.status),
    );
  }, [sortedOrders]);
  const operationalQueue = useMemo(() => {
    const queueCandidates = [
      ...delayedOrders,
      ...sortedOrders.filter((order) => order.status === 'pending'),
      ...readyOrders,
    ];
    const seenOrderIds = new Set<string>();

    return queueCandidates
      .filter((order) => {
        if (seenOrderIds.has(order.id)) {
          return false;
        }

        seenOrderIds.add(order.id);
        return true;
      })
      .slice(0, 4);
  }, [delayedOrders, readyOrders, sortedOrders]);
  const filteredOrders = useMemo(
    () =>
      filterIndexedAdminOrders(indexedOrders, {
        courierFilter,
        dateFilter: orderDateFilter,
        filter: orderFilter,
        now: sessionClock.getTime(),
        paymentFilter,
        searchTerm: orderSearchTerm,
      }),
    [courierFilter, indexedOrders, orderDateFilter, orderFilter, orderSearchTerm, paymentFilter, sessionClock],
  );
  const paginatedOrders = useMemo(
    () => paginateItems(filteredOrders, orderPage, ADMIN_ORDER_PAGE_SIZE),
    [filteredOrders, orderPage],
  );
  const statusCounts = useMemo(() => {
    return orders.reduce<Record<OrderStatus, number>>(
      (accumulator, order) => {
        accumulator[order.status] += 1;
        return accumulator;
      },
      { pending: 0, confirmed: 0, ready: 0, delivered: 0, cancelled: 0 },
    );
  }, [orders]);

  useEffect(() => {
    if (orderPage !== paginatedOrders.currentPage) {
      setOrderPage(paginatedOrders.currentPage);
    }
  }, [orderPage, paginatedOrders.currentPage]);

  return {
    cashOrders,
    courierFilter,
    delayedOrders,
    filteredOrders,
    getOrderAgeMinutes: getAdminOrderAgeMinutes,
    operationalQueue,
    orderAuditEventsByOrderId,
    orderCourierHistoryByOrderId,
    orderDateFilter,
    orderFilter,
    orderLifecycle,
    orderPage,
    orderPaymentHistoryByOrderId,
    orderSearchTerm,
    orderStatusHistoryByOrderId,
    orderStockMovementsByOrderId,
    paginatedOrders,
    paymentFilter,
    readyOrders,
    readyOrdersWithoutCourier,
    setCourierFilter,
    setOrderDateFilter,
    setOrderFilter,
    setOrderPage,
    setOrderSearchTerm,
    setPaymentFilter,
    sortedOrders,
    statusCounts,
  };
};
