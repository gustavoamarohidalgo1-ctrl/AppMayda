import { useAdminOrders } from '@appmayda/shared/admin';
import type {
  AdminOrder,
  AdminOrderCourierHistoryEvent,
  AdminOrderPaymentHistoryEvent,
  AdminOrderStatusHistoryEvent,
} from '@appmayda/shared/admin';
import type { AuditEvent } from '@appmayda/shared/admin';
import type { StockMovement } from '@appmayda/shared/admin';

type UseAdminOrdersControllerParams = {
  auditEvents: AuditEvent[];
  orderCourierHistory: AdminOrderCourierHistoryEvent[];
  orderPaymentHistory: AdminOrderPaymentHistoryEvent[];
  orders: AdminOrder[];
  orderStatusHistory: AdminOrderStatusHistoryEvent[];
  sessionClock: Date;
  stockMovements: StockMovement[];
};

export function useAdminOrdersController(params: UseAdminOrdersControllerParams) {
  return useAdminOrders(params);
}
