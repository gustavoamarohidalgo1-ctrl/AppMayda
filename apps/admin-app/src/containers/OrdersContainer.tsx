import { useMemo } from 'react';

import type { FilterChipRowItem } from '@appmayda/shared/admin';
import { OrdersModule, type OrdersModuleProps } from '../modules/OrdersModule';
import type { OrderFilter } from '../types/admin';

type OrdersDerivedProps = Pick<OrdersModuleProps, 'orderStatusFilterItems'>;

export type OrdersContainerProps = Omit<
  OrdersModuleProps,
  keyof OrdersDerivedProps
>;

export function OrdersContainer(props: OrdersContainerProps) {
  const orderStatusFilterItems = useMemo<Array<FilterChipRowItem<OrderFilter>>>(
    () => [
      { label: 'Activos', meta: String(props.orderLifecycle.activeOrders.length), value: 'active' },
      { label: 'Todos', meta: String(props.orders.length), value: 'all' },
      { label: 'Historico', meta: String(props.orderLifecycle.historicalOrders.length), value: 'historical' },
      { label: 'Pendientes', meta: String(props.statusCounts.pending), value: 'pending' },
      { label: 'Atrasados', meta: String(props.delayedOrders.length), value: 'delayed' },
      { label: 'Confirmados', meta: String(props.statusCounts.confirmed), value: 'confirmed' },
      { label: 'Listos', meta: String(props.statusCounts.ready), value: 'ready' },
      { label: 'Entregados', meta: String(props.statusCounts.delivered), value: 'delivered' },
    ],
    [
      props.delayedOrders.length,
      props.orderLifecycle.activeOrders.length,
      props.orderLifecycle.historicalOrders.length,
      props.orders.length,
      props.statusCounts,
    ],
  );
  const derivedProps: OrdersDerivedProps = {
    orderStatusFilterItems,
  };

  return <OrdersModule {...props} {...derivedProps} />;
}
