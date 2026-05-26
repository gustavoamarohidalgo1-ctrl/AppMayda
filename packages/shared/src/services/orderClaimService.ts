import type { OrderClaim } from '../utils/orderClaims';
import { readJsonStorage, writeJsonStorage } from './storageService';

const ORDER_CLAIMS_STORAGE_KEY = '@appmayda/order-claims';

export const loadOrderClaims = async () => readJsonStorage<OrderClaim[]>(ORDER_CLAIMS_STORAGE_KEY, []);

export const saveOrderClaims = async (claims: OrderClaim[]) => {
  const sortedClaims = [...claims].sort((first, second) => Date.parse(second.createdAt) - Date.parse(first.createdAt));

  await writeJsonStorage(ORDER_CLAIMS_STORAGE_KEY, sortedClaims.slice(0, 500));
};
