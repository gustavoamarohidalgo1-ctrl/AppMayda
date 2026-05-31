import { useEffect, useMemo, type Dispatch, type SetStateAction } from 'react';

import {
  ALL_STORES_SCOPE_ID,
  DEFAULT_STORE_ID,
  isAllStoresScope,
  normalizeStoreId,
  type AdminOrder,
  type AdminRole,
  type AdminTeamMember,
  type CashClosure,
  type OperatingExpense,
  type Product,
  type PurchaseEntry,
  type StockMovement,
} from '@appmayda/shared/admin';

import type { AdminStoreScopeOption } from '../shell/AdminDataProvider';

export const formatStoreScopeLabel = (storeId: string) => {
  const normalizedStoreId = normalizeStoreId(storeId);

  if (normalizedStoreId === DEFAULT_STORE_ID) {
    return 'Mayda Principal';
  }

  return normalizedStoreId
    .split(/[-_]+/)
    .filter(Boolean)
    .map((part) => `${part.slice(0, 1).toUpperCase()}${part.slice(1)}`)
    .join(' ');
};

export function useAdminStoreScope({
  adminRole,
  cashClosures,
  operatingExpenses,
  orders,
  products,
  purchaseEntries,
  selectedStoreId,
  sessionStoreId: rawSessionStoreId,
  setSelectedStoreId,
  stockMovements,
  teamMembers,
}: {
  adminRole: AdminRole;
  cashClosures: CashClosure[];
  operatingExpenses: OperatingExpense[];
  orders: AdminOrder[];
  products: Product[];
  purchaseEntries: PurchaseEntry[];
  selectedStoreId: string;
  sessionStoreId?: string;
  setSelectedStoreId: Dispatch<SetStateAction<string>>;
  stockMovements: StockMovement[];
  teamMembers: AdminTeamMember[];
}) {
  const sessionStoreId = useMemo(() => normalizeStoreId(rawSessionStoreId), [rawSessionStoreId]);
  const canUseGlobalStoreScope = adminRole === 'owner';
  const isGlobalStoreScope = canUseGlobalStoreScope && isAllStoresScope(selectedStoreId);
  const effectiveStoreId = isGlobalStoreScope
    ? DEFAULT_STORE_ID
    : normalizeStoreId(canUseGlobalStoreScope ? selectedStoreId : sessionStoreId);
  const storeOptions = useMemo<AdminStoreScopeOption[]>(() => {
    const storeStats = new Map<string, { orders: number; products: number; team: number }>();
    const ensureStore = (storeId?: string | null) => {
      const normalizedStoreId = normalizeStoreId(storeId);

      if (!storeStats.has(normalizedStoreId)) {
        storeStats.set(normalizedStoreId, { orders: 0, products: 0, team: 0 });
      }

      return storeStats.get(normalizedStoreId)!;
    };

    ensureStore(sessionStoreId);
    products.forEach((product) => {
      ensureStore(product.storeId).products += 1;
    });
    orders.forEach((order) => {
      ensureStore(order.storeId).orders += 1;
    });
    teamMembers.forEach((member) => {
      ensureStore(member.storeId).team += 1;
    });
    cashClosures.forEach((closure) => ensureStore(closure.storeId));
    stockMovements.forEach((movement) => ensureStore(movement.storeId));
    operatingExpenses.forEach((expense) => ensureStore(expense.storeId));
    purchaseEntries.forEach((entry) => ensureStore(entry.storeId));

    const scopedOptions = [...storeStats.entries()]
      .sort(([firstStoreId], [secondStoreId]) => {
        if (firstStoreId === DEFAULT_STORE_ID) {
          return -1;
        }

        if (secondStoreId === DEFAULT_STORE_ID) {
          return 1;
        }

        return firstStoreId.localeCompare(secondStoreId);
      })
      .map(([storeId, stats]) => ({
        id: storeId,
        label: formatStoreScopeLabel(storeId),
        meta: `${stats.orders} pedidos · ${stats.products} productos`,
      }));

    if (!canUseGlobalStoreScope) {
      return scopedOptions.filter((store) => normalizeStoreId(store.id) === sessionStoreId);
    }

    return [
      {
        id: ALL_STORES_SCOPE_ID,
        label: 'Todas',
        meta: `${orders.length} pedidos · ${products.length} productos`,
      },
      ...scopedOptions,
    ];
  }, [
    canUseGlobalStoreScope,
    cashClosures,
    operatingExpenses,
    orders,
    products,
    purchaseEntries,
    sessionStoreId,
    stockMovements,
    teamMembers,
  ]);
  const selectedStoreLabel = useMemo(
    () => (isGlobalStoreScope ? 'Todas las sucursales' : formatStoreScopeLabel(effectiveStoreId)),
    [effectiveStoreId, isGlobalStoreScope],
  );

  useEffect(() => {
    if (!canUseGlobalStoreScope) {
      if (selectedStoreId !== sessionStoreId) {
        setSelectedStoreId(sessionStoreId);
      }

      return;
    }

    if (!storeOptions.some((store) => store.id === selectedStoreId)) {
      setSelectedStoreId(ALL_STORES_SCOPE_ID);
    }
  }, [canUseGlobalStoreScope, selectedStoreId, sessionStoreId, setSelectedStoreId, storeOptions]);

  return {
    canUseGlobalStoreScope,
    effectiveStoreId,
    isGlobalStoreScope,
    selectedStoreLabel,
    sessionStoreId,
    storeOptions,
  };
}
