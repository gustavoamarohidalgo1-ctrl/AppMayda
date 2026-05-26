import type { OrderPreparationRecord } from '../utils/orderPreparationQuality';
import { readJsonStorage, writeJsonStorage } from './storageService';

const ORDER_PREPARATIONS_STORAGE_KEY = '@appmayda/order-preparations';

export const loadOrderPreparations = async () =>
  readJsonStorage<OrderPreparationRecord[]>(ORDER_PREPARATIONS_STORAGE_KEY, []);

export const saveOrderPreparations = async (preparations: OrderPreparationRecord[]) => {
  const sortedPreparations = [...preparations].sort(
    (first, second) => Date.parse(second.updatedAt) - Date.parse(first.updatedAt),
  );

  await writeJsonStorage(ORDER_PREPARATIONS_STORAGE_KEY, sortedPreparations.slice(0, 500));
};
