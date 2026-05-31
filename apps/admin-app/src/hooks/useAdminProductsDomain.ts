import { useEffect, useState } from 'react';

import {
  ADMIN_PRODUCT_PAGE_SIZE,
  useInventory,
  type Category,
  type Product,
  type RemoteProductSnapshot,
  type StockMovement,
} from '@appmayda/shared/admin';
import { loadProductsPage } from '@appmayda/shared/catalog';
import type { OutboxEntry } from '@appmayda/shared/sync';

type UseAdminProductsDomainParams = {
  categories: Category[];
  enabled?: boolean;
  outboxEntries: OutboxEntry[];
  products: Product[];
  remoteProductSnapshots: RemoteProductSnapshot[];
  stockMovements: StockMovement[];
};

export function useAdminProductsDomain({
  enabled = true,
  ...params
}: UseAdminProductsDomainParams) {
  const controller = useInventory(params);
  const [serverPageState, setServerPageState] = useState({
    error: '',
    isLoading: false,
    lastLoadedAt: '',
    source: 'local' as 'local' | 'remote' | 'rpc',
    totalCount: params.products.length,
  });

  useEffect(() => {
    if (!enabled) {
      return undefined;
    }

    let cancelled = false;

    setServerPageState((current) => ({ ...current, isLoading: true }));
    loadProductsPage({
      categoryId: controller.selectedCategoryId,
      filter: controller.productFilter,
      includePrivateFields: true,
      page: controller.productPage,
      pageSize: ADMIN_PRODUCT_PAGE_SIZE,
      searchTerm: controller.productSearchTerm,
      sort: controller.productSort,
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
    controller.productFilter,
    controller.productPage,
    controller.productSearchTerm,
    controller.productSort,
    controller.selectedCategoryId,
    enabled,
  ]);

  return {
    ...controller,
    serverPageState,
  };
}
