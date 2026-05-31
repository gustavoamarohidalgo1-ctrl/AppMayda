import { useCallback, type Dispatch, type SetStateAction } from 'react';

import type { AdminTab } from '@appmayda/shared/admin';
import type {
  OperationalAlert,
  OrderFilter,
  PaymentFilter,
  ProductFilter,
} from '../types/admin';

export function useAdminActionBus({
  setActiveTab,
  setCourierFilter,
  setOrderFilter,
  setPaymentFilter,
  setProductFilter,
  setSelectedCategoryId,
}: {
  setActiveTab: Dispatch<SetStateAction<AdminTab>>;
  setCourierFilter: Dispatch<SetStateAction<string>>;
  setOrderFilter: Dispatch<SetStateAction<OrderFilter>>;
  setPaymentFilter: Dispatch<SetStateAction<PaymentFilter>>;
  setProductFilter: Dispatch<SetStateAction<ProductFilter>>;
  setSelectedCategoryId: Dispatch<SetStateAction<string>>;
}) {
  const openOperationalAlert = useCallback((alert: OperationalAlert) => {
    if (alert.kind === 'stock' || alert.kind === 'stock_critical') {
      setProductFilter('low');
      setSelectedCategoryId('all');
      setActiveTab('products');
      return;
    }

    if (alert.kind === 'outbox' || alert.kind === 'sync' || alert.kind === 'cash_difference') {
      setActiveTab('dashboard');
      return;
    }

    if (alert.kind === 'cash') {
      setCourierFilter('all');
      setOrderFilter('active');
      setPaymentFilter('Efectivo');
      setActiveTab('orders');
      return;
    }

    if (alert.kind === 'delayed') {
      setCourierFilter('all');
      setPaymentFilter('all');
      setOrderFilter('delayed');
      setActiveTab('orders');
      return;
    }

    if (alert.kind === 'pending') {
      setCourierFilter('all');
      setPaymentFilter('all');
      setOrderFilter('pending');
      setActiveTab('orders');
      return;
    }

    if (alert.kind === 'ready_unassigned') {
      setCourierFilter('unassigned');
      setPaymentFilter('all');
      setOrderFilter('ready');
      setActiveTab('orders');
      return;
    }

    if (alert.kind === 'ready') {
      setCourierFilter('all');
      setPaymentFilter('all');
      setOrderFilter('ready');
      setActiveTab('orders');
      return;
    }

    setCourierFilter('all');
    setPaymentFilter('all');
    setOrderFilter('active');
    setActiveTab('orders');
  }, [
    setActiveTab,
    setCourierFilter,
    setOrderFilter,
    setPaymentFilter,
    setProductFilter,
    setSelectedCategoryId,
  ]);

  return {
    openOperationalAlert,
  };
}
