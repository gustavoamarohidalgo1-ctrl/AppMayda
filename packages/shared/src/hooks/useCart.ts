import { useCallback, useEffect, useMemo, useState } from 'react';

import { readJsonStorage, writeJsonStorage } from '../services/storageService';
import type { CartLine, Product } from '../types/shop';
import {
  sanitizeStoredCart,
  sanitizeStoredFavorites,
  type CartProductLine,
} from '../utils/customerCatalog';

const CART_STORAGE_KEY = '@appmayda/customer-cart';
const FAVORITE_PRODUCTS_STORAGE_KEY = '@appmayda/favorite-products';

export const useCart = (catalogProducts: Product[]) => {
  const [cart, setCart] = useState<CartLine[]>([]);
  const [favoriteProductIds, setFavoriteProductIds] = useState<string[]>([]);
  const [isCartHydrated, setIsCartHydrated] = useState(false);

  const hydrateCartFromStorage = useCallback(async (availableProducts: Product[]) => {
    const [storedCart, storedFavorites] = await Promise.all([
      readJsonStorage<unknown>(CART_STORAGE_KEY, []),
      readJsonStorage<unknown>(FAVORITE_PRODUCTS_STORAGE_KEY, []),
    ]);

    setCart(sanitizeStoredCart(storedCart, availableProducts));
    setFavoriteProductIds(sanitizeStoredFavorites(storedFavorites, availableProducts));
    setIsCartHydrated(true);
  }, []);

  const hydrateEmptyCart = useCallback(() => {
    setCart([]);
    setFavoriteProductIds([]);
    setIsCartHydrated(true);
  }, []);

  useEffect(() => {
    if (!isCartHydrated) {
      return;
    }

    writeJsonStorage(CART_STORAGE_KEY, cart).catch(() => undefined);
  }, [cart, isCartHydrated]);

  useEffect(() => {
    if (!isCartHydrated) {
      return;
    }

    writeJsonStorage(FAVORITE_PRODUCTS_STORAGE_KEY, favoriteProductIds).catch(() => undefined);
  }, [favoriteProductIds, isCartHydrated]);

  const cartItems = useMemo<CartProductLine[]>(() => {
    return cart.flatMap((line) => {
      const product = catalogProducts.find((item) => item.id === line.productId);
      return product ? [{ ...line, product }] : [];
    });
  }, [cart, catalogProducts]);

  const cartCount = useMemo(() => {
    return cart.reduce((total, line) => total + line.quantity, 0);
  }, [cart]);

  const cartProductIds = useMemo(() => {
    return new Set(cart.map((line) => line.productId));
  }, [cart]);

  return {
    cart,
    cartCount,
    cartItems,
    cartProductIds,
    favoriteProductIds,
    hydrateCartFromStorage,
    hydrateEmptyCart,
    isCartHydrated,
    setCart,
    setFavoriteProductIds,
  };
};
