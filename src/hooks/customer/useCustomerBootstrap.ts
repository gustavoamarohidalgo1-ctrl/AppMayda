import { useEffect, useState, type Dispatch, type SetStateAction } from 'react';

import {
  getStoreOpenState,
  isRecordValue,
  loadCategories,
  loadPromotions,
  loadSavedOrders,
  normalizeCheckoutProfile,
  sanitizeCustomerAddresses,
  type Category,
  type CheckoutForm,
  type CustomerAddress,
  type Product,
  type SavedOrder,
} from '@appmayda/shared/customer';
import { loadProducts } from '@appmayda/shared/catalog';
import { loadSyncEvents, readJsonStorage, type SyncEvent } from '@appmayda/shared/sync';
import type { PromotionSettings } from '@appmayda/shared/catalog';

export const CUSTOMER_PROFILE_STORAGE_KEY = '@appmayda/customer-profile';
export const CUSTOMER_ADDRESSES_STORAGE_KEY = '@appmayda/customer-addresses';

export type CustomerErrorContext = {
  action: string;
  entityId?: string;
  entityType?: string;
  metadata?: Record<string, string | number | boolean | null>;
  severity?: 'error' | 'fatal' | 'warning';
};

type UseCustomerBootstrapParams = {
  hydrateCartFromStorage: (availableProducts: Product[]) => Promise<void>;
  hydrateEmptyCart: () => void;
  recordCustomerError: (error: unknown, context: CustomerErrorContext) => Promise<void>;
  setCatalogCategories: Dispatch<SetStateAction<Category[]>>;
  setCatalogError: Dispatch<SetStateAction<string>>;
  setCatalogProducts: Dispatch<SetStateAction<Product[]>>;
  setCheckoutForm: Dispatch<SetStateAction<CheckoutForm>>;
  setPromotions: Dispatch<SetStateAction<PromotionSettings | null>>;
  setSavedCustomerAddresses: Dispatch<SetStateAction<CustomerAddress[]>>;
  setSavedCustomerProfile: Dispatch<SetStateAction<CheckoutForm | null>>;
  setSavedOrders: Dispatch<SetStateAction<SavedOrder[]>>;
  setSyncEvents: Dispatch<SetStateAction<SyncEvent[]>>;
};

export function useCustomerBootstrap({
  hydrateCartFromStorage,
  hydrateEmptyCart,
  recordCustomerError,
  setCatalogCategories,
  setCatalogError,
  setCatalogProducts,
  setCheckoutForm,
  setPromotions,
  setSavedCustomerAddresses,
  setSavedCustomerProfile,
  setSavedOrders,
  setSyncEvents,
}: UseCustomerBootstrapParams) {
  const [storeStatus, setStoreStatus] = useState(() => getStoreOpenState());

  useEffect(() => {
    const hydrateApp = async () => {
      try {
        const [
          storedCategories,
          storedProducts,
          storedOrders,
          storedProfile,
          storedAddresses,
          storedPromotions,
          storedSyncEvents,
        ] = await Promise.all([
          loadCategories(),
          loadProducts(),
          loadSavedOrders(),
          readJsonStorage<Partial<CheckoutForm> | null>(CUSTOMER_PROFILE_STORAGE_KEY, null),
          readJsonStorage<unknown>(CUSTOMER_ADDRESSES_STORAGE_KEY, []),
          loadPromotions(),
          loadSyncEvents(),
        ]);

        setCatalogCategories(storedCategories);
        setCatalogProducts(storedProducts);
        setSavedOrders(storedOrders);
        setSavedCustomerAddresses(sanitizeCustomerAddresses(storedAddresses));
        setPromotions(storedPromotions);
        setSyncEvents(storedSyncEvents);
        setCatalogError('');

        if (isRecordValue(storedProfile)) {
          const parsedProfile = normalizeCheckoutProfile(storedProfile as Partial<CheckoutForm>);
          setSavedCustomerProfile(parsedProfile);
          setCheckoutForm(parsedProfile);
        }

        await hydrateCartFromStorage(storedProducts);
      } catch (error) {
        await recordCustomerError(error, {
          action: 'customer_bootstrap_failed',
          severity: 'warning',
        });
        setCatalogError('No pudimos cargar datos actualizados. Estas viendo informacion local.');
        hydrateEmptyCart();
      }
    };

    hydrateApp();
  }, [
    hydrateCartFromStorage,
    hydrateEmptyCart,
    recordCustomerError,
    setCatalogCategories,
    setCatalogError,
    setCatalogProducts,
    setCheckoutForm,
    setPromotions,
    setSavedCustomerAddresses,
    setSavedCustomerProfile,
    setSavedOrders,
    setSyncEvents,
  ]);

  useEffect(() => {
    const intervalId = setInterval(() => {
      setStoreStatus(getStoreOpenState());
    }, 60 * 1000);

    return () => clearInterval(intervalId);
  }, []);

  return { storeStatus };
}
