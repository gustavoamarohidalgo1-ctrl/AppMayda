export const DEFAULT_STORE_ID = 'main';
export const ALL_STORES_SCOPE_ID = '__all_stores__';

export type StoreStatus = 'active' | 'inactive';

export type Store = {
  id: string;
  name: string;
  status: StoreStatus;
  address?: string;
  createdAt?: string;
  updatedAt?: string;
};

export type StoreScoped = {
  storeId?: string;
};

export const normalizeStoreId = (storeId?: string | null) => {
  const normalized = storeId
    ?.trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '');

  return normalized || DEFAULT_STORE_ID;
};

export const isSameStore = (firstStoreId?: string | null, secondStoreId?: string | null) =>
  normalizeStoreId(firstStoreId) === normalizeStoreId(secondStoreId);

export const filterByStore = <Item extends StoreScoped>(
  items: Item[],
  storeId: string = DEFAULT_STORE_ID,
) => {
  const normalizedStoreId = normalizeStoreId(storeId);

  return items.filter((item) => normalizeStoreId(item.storeId) === normalizedStoreId);
};

export const createStoreScopedKey = (prefix: string, storeId?: string | null, suffix?: string) =>
  [prefix, normalizeStoreId(storeId), suffix].filter(Boolean).join('-');

export const isAllStoresScope = (storeId?: string | null) => storeId === ALL_STORES_SCOPE_ID;
