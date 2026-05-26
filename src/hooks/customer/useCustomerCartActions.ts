import { useCallback, type Dispatch, type SetStateAction } from 'react';

import type { CartLine, Product, PromoCombo } from '@appmayda/shared/customer';
import type { CustomerScreen } from '../../screens/customer/CustomerScreens';

type UseCustomerCartActionsParams = {
  catalogProducts: Product[];
  setCart: Dispatch<SetStateAction<CartLine[]>>;
  setFavoriteProductIds: Dispatch<SetStateAction<string[]>>;
  setScreen: Dispatch<SetStateAction<CustomerScreen>>;
  setSelectedProduct: Dispatch<SetStateAction<Product | null>>;
};

export function useCustomerCartActions({
  catalogProducts,
  setCart,
  setFavoriteProductIds,
  setScreen,
  setSelectedProduct,
}: UseCustomerCartActionsParams) {
  const addToCart = useCallback(
    (product: Product, quantity = 1) => {
      setCart((current) => {
        const existingLine = current.find((line) => line.productId === product.id);

        if (!existingLine) {
          return [...current, { productId: product.id, quantity: Math.min(product.stock, quantity) }];
        }

        return current.map((line) =>
          line.productId === product.id
            ? { ...line, quantity: Math.min(product.stock, line.quantity + quantity) }
            : line,
        );
      });
    },
    [setCart],
  );

  const changeQuantity = useCallback(
    (productId: string, nextQuantity: number) => {
      const product = catalogProducts.find((item) => item.id === productId);
      const maxStock = product?.stock ?? nextQuantity;

      setCart((current) => {
        if (nextQuantity <= 0) {
          return current.filter((line) => line.productId !== productId);
        }

        return current.map((line) =>
          line.productId === productId
            ? { ...line, quantity: Math.min(maxStock, nextQuantity) }
            : line,
        );
      });
    },
    [catalogProducts, setCart],
  );

  const toggleFavoriteProduct = useCallback(
    (productId: string) => {
      setFavoriteProductIds((current) =>
        current.includes(productId) ? current.filter((id) => id !== productId) : [productId, ...current].slice(0, 30),
      );
    },
    [setFavoriteProductIds],
  );

  const buyNow = useCallback(
    (product: Product) => {
      addToCart(product);
      setSelectedProduct(null);
      setScreen('checkout');
    },
    [addToCart, setScreen, setSelectedProduct],
  );

  const addComboToCart = useCallback(
    (combo: PromoCombo) => {
      combo.productIds.forEach((productId) => {
        const product = catalogProducts.find((item) => item.id === productId);

        if (product && product.active && product.stock > 0) {
          addToCart(product);
        }
      });
      setScreen('cart');
    },
    [addToCart, catalogProducts, setScreen],
  );

  return {
    addComboToCart,
    addToCart,
    buyNow,
    changeQuantity,
    toggleFavoriteProduct,
  };
}
