import { useMemo } from 'react';

import {
  filterByStore,
  normalizeStoreId,
  type AdminOrder,
  type AdminOrderCourierHistoryEvent,
  type AdminOrderPaymentHistoryEvent,
  type AdminOrderStatusHistoryEvent,
  type AdminTeamMember,
  type AuditEvent,
  type CashClosure,
  type OperatingExpense,
  type OrderClaim,
  type OrderPreparationRecord,
  type Product,
  type PurchaseEntry,
  type RemoteProductSnapshot,
  type StockMovement,
} from '@appmayda/shared/admin';

export function useScopedAdminData({
  auditEvents,
  cashClosures,
  effectiveStoreId,
  isGlobalStoreScope,
  operatingExpenses,
  orderClaims,
  orderCourierHistory,
  orderPaymentHistory,
  orderPreparations,
  orders,
  orderStatusHistory,
  products,
  purchaseEntries,
  remoteProductSnapshots,
  stockMovements,
  teamMembers,
}: {
  auditEvents: AuditEvent[];
  cashClosures: CashClosure[];
  effectiveStoreId: string;
  isGlobalStoreScope: boolean;
  operatingExpenses: OperatingExpense[];
  orderClaims: OrderClaim[];
  orderCourierHistory: AdminOrderCourierHistoryEvent[];
  orderPaymentHistory: AdminOrderPaymentHistoryEvent[];
  orderPreparations: OrderPreparationRecord[];
  orders: AdminOrder[];
  orderStatusHistory: AdminOrderStatusHistoryEvent[];
  products: Product[];
  purchaseEntries: PurchaseEntry[];
  remoteProductSnapshots: RemoteProductSnapshot[];
  stockMovements: StockMovement[];
  teamMembers: AdminTeamMember[];
}) {
  const visibleProducts = useMemo(
    () => (isGlobalStoreScope ? products : filterByStore(products, effectiveStoreId)),
    [effectiveStoreId, isGlobalStoreScope, products],
  );
  const visibleProductIds = useMemo(
    () => new Set(visibleProducts.map((product) => product.id)),
    [visibleProducts],
  );
  const visibleRemoteProductSnapshots = useMemo(
    () => (isGlobalStoreScope
      ? remoteProductSnapshots
      : remoteProductSnapshots.filter((snapshot) => visibleProductIds.has(snapshot.id))),
    [isGlobalStoreScope, remoteProductSnapshots, visibleProductIds],
  );
  const visibleOrders = useMemo(
    () => (isGlobalStoreScope ? orders : filterByStore(orders, effectiveStoreId)),
    [effectiveStoreId, isGlobalStoreScope, orders],
  );
  const visibleOrderIds = useMemo(
    () => new Set(visibleOrders.map((order) => order.id)),
    [visibleOrders],
  );
  const visibleOrderStatusHistory = useMemo(
    () => orderStatusHistory.filter((event) => visibleOrderIds.has(event.orderId)),
    [orderStatusHistory, visibleOrderIds],
  );
  const visibleOrderCourierHistory = useMemo(
    () => orderCourierHistory.filter((event) => visibleOrderIds.has(event.orderId)),
    [orderCourierHistory, visibleOrderIds],
  );
  const visibleOrderPaymentHistory = useMemo(
    () => orderPaymentHistory.filter((event) => visibleOrderIds.has(event.orderId)),
    [orderPaymentHistory, visibleOrderIds],
  );
  const visibleOrderClaims = useMemo(
    () => orderClaims.filter((claim) => visibleOrderIds.has(claim.orderId)),
    [orderClaims, visibleOrderIds],
  );
  const visibleOrderPreparations = useMemo(
    () => orderPreparations.filter((preparation) => visibleOrderIds.has(preparation.orderId)),
    [orderPreparations, visibleOrderIds],
  );
  const visibleStockMovements = useMemo(
    () => (isGlobalStoreScope ? stockMovements : filterByStore(stockMovements, effectiveStoreId)),
    [effectiveStoreId, isGlobalStoreScope, stockMovements],
  );
  const visibleOperatingExpenses = useMemo(
    () => (isGlobalStoreScope ? operatingExpenses : filterByStore(operatingExpenses, effectiveStoreId)),
    [effectiveStoreId, isGlobalStoreScope, operatingExpenses],
  );
  const visibleCashClosures = useMemo(
    () => (isGlobalStoreScope ? cashClosures : filterByStore(cashClosures, effectiveStoreId)),
    [cashClosures, effectiveStoreId, isGlobalStoreScope],
  );
  const visiblePurchaseEntries = useMemo(
    () => (isGlobalStoreScope
      ? purchaseEntries
      : purchaseEntries.filter(
        (entry) => normalizeStoreId(entry.storeId) === effectiveStoreId || visibleProductIds.has(entry.productId),
      )),
    [effectiveStoreId, isGlobalStoreScope, purchaseEntries, visibleProductIds],
  );
  const visibleTeamMembers = useMemo(
    () => (isGlobalStoreScope ? teamMembers : filterByStore(teamMembers, effectiveStoreId)),
    [effectiveStoreId, isGlobalStoreScope, teamMembers],
  );
  const visibleAuditEvents = useMemo(() => {
    if (isGlobalStoreScope) {
      return auditEvents;
    }

    return auditEvents.filter((event) => {
      const metadataStoreId = typeof event.metadata?.storeId === 'string'
        ? event.metadata.storeId
        : typeof event.metadata?.store_id === 'string'
          ? event.metadata.store_id
          : undefined;

      if (metadataStoreId && normalizeStoreId(metadataStoreId) !== effectiveStoreId) {
        return false;
      }

      if (event.entityType === 'order') {
        return visibleOrderIds.has(event.entityId);
      }

      if (event.entityType === 'product' || event.entityType === 'stock') {
        return visibleProductIds.has(event.entityId) || event.entityId === 'bulk';
      }

      return !metadataStoreId || normalizeStoreId(metadataStoreId) === effectiveStoreId;
    });
  }, [auditEvents, effectiveStoreId, isGlobalStoreScope, visibleOrderIds, visibleProductIds]);

  return {
    visibleAuditEvents,
    visibleCashClosures,
    visibleOperatingExpenses,
    visibleOrderClaims,
    visibleOrderCourierHistory,
    visibleOrderIds,
    visibleOrderPaymentHistory,
    visibleOrderPreparations,
    visibleOrders,
    visibleOrderStatusHistory,
    visibleProductIds,
    visibleProducts,
    visiblePurchaseEntries,
    visibleRemoteProductSnapshots,
    visibleStockMovements,
    visibleTeamMembers,
  };
}
