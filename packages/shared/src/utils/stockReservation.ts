import type { Product } from '../types/shop';

export type StockReservationLine = {
  productId: string;
  quantity: number;
};

export type UnavailableStockReservationLine = {
  active?: boolean;
  availableStock?: number;
  productId: string;
  requestedQuantity: number;
};

export const getStockReservationQuantities = (items: StockReservationLine[]) => {
  const quantityByProductId = new Map<string, number>();

  items.forEach((item) => {
    if (!Number.isFinite(item.quantity) || item.quantity <= 0) {
      return;
    }

    quantityByProductId.set(item.productId, (quantityByProductId.get(item.productId) ?? 0) + item.quantity);
  });

  return quantityByProductId;
};

export const findUnavailableStockReservationLine = (
  products: Product[],
  items: StockReservationLine[],
): UnavailableStockReservationLine | null => {
  const quantityByProductId = getStockReservationQuantities(items);

  for (const [productId, requestedQuantity] of quantityByProductId) {
    const product = products.find((currentProduct) => currentProduct.id === productId);

    if (!product || !product.active || product.stock < requestedQuantity) {
      return {
        active: product?.active,
        availableStock: product?.stock,
        productId,
        requestedQuantity,
      };
    }
  }

  return null;
};

export const reserveStockForOrder = (currentProducts: Product[], items: StockReservationLine[]) => {
  const quantityByProductId = getStockReservationQuantities(items);

  return currentProducts.map((product) => {
    const reservedQuantity = quantityByProductId.get(product.id);

    if (!reservedQuantity) {
      return product;
    }

    return {
      ...product,
      soldCount: (product.soldCount ?? 0) + reservedQuantity,
      stock: Math.max(0, product.stock - reservedQuantity),
    };
  });
};

export const releaseReservedStockForOrder = (currentProducts: Product[], items: StockReservationLine[]) => {
  const quantityByProductId = getStockReservationQuantities(items);

  return currentProducts.map((product) => {
    const releasedQuantity = quantityByProductId.get(product.id);

    if (!releasedQuantity) {
      return product;
    }

    return {
      ...product,
      soldCount: Math.max((product.soldCount ?? 0) - releasedQuantity, 0),
      stock: product.stock + releasedQuantity,
    };
  });
};
