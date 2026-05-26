import { useInventory } from '@appmayda/shared/admin';
import type { Category, Product } from '@appmayda/shared/admin';
import type { StockMovement } from '@appmayda/shared/admin';
import type { RemoteProductSnapshot } from '@appmayda/shared/admin';
import type { OutboxEntry } from '@appmayda/shared/sync';

type UseAdminCatalogParams = {
  categories: Category[];
  outboxEntries: OutboxEntry[];
  products: Product[];
  remoteProductSnapshots: RemoteProductSnapshot[];
  stockMovements: StockMovement[];
};

export function useAdminCatalog(params: UseAdminCatalogParams) {
  return useInventory(params);
}
