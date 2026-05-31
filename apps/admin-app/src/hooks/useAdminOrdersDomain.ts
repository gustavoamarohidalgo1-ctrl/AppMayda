import { useEffect, useState } from 'react';

import {
  ADMIN_ORDER_PAGE_SIZE,
  loadAdminOrdersPage,
  useAdminOrders,
  type AdminOrder,
  type AdminOrderCourierHistoryEvent,
  type AdminOrderPaymentHistoryEvent,
  type AdminOrderStatusHistoryEvent,
  type AuditEvent,
  type StockMovement,
} from '@appmayda/shared/admin';

type UseAdminOrdersDomainParams = {
  auditEvents: AuditEvent[];
  enabled?: boolean;
  orderCourierHistory: AdminOrderCourierHistoryEvent[];
  orderPaymentHistory: AdminOrderPaymentHistoryEvent[];
  orders: AdminOrder[];
  orderStatusHistory: AdminOrderStatusHistoryEvent[];
  sessionClock: Date;
  stockMovements: StockMovement[];
};

export function useAdminOrdersDomain({
  enabled = true,
  ...params
}: UseAdminOrdersDomainParams) {
  const controller = useAdminOrders(params);
  const [serverPageState, setServerPageState] = useState({
    error: '',
    isLoading: false,
    lastLoadedAt: '',
    source: 'local' as 'local' | 'remote' | 'rpc',
    totalCount: params.orders.length,
  });

  useEffect(() => {
    if (!enabled) {
      return undefined;
    }

    let cancelled = false;

    setServerPageState((current) => ({ ...current, isLoading: true }));
    loadAdminOrdersPage({
      courierFilter: controller.courierFilter,
      dateFilter: controller.orderDateFilter,
      filter: controller.orderFilter,
      page: controller.orderPage,
      pageSize: ADMIN_ORDER_PAGE_SIZE,
      paymentFilter: controller.paymentFilter,
      searchTerm: controller.orderSearchTerm,
    })
      .then((page) => {
        if (cancelled) {
          return;
        }

        setServerPageState({
          error: '',
          isLoading: false,
          lastLoadedAt: new Date().toISOString(),
          source: page.source,
          totalCount: page.totalCount,
        });
      })
      .catch((error: unknown) => {
        if (cancelled) {
          return;
        }

        setServerPageState((current) => ({
          ...current,
          error: error instanceof Error ? error.message : 'No se pudo cargar la pagina remota.',
          isLoading: false,
        }));
      });

    return () => {
      cancelled = true;
    };
  }, [
    controller.courierFilter,
    controller.orderDateFilter,
    controller.orderFilter,
    controller.orderPage,
    controller.orderSearchTerm,
    controller.paymentFilter,
    enabled,
  ]);

  return {
    ...controller,
    serverPageState,
  };
}
