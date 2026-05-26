import { initialCheckoutForm } from '../state/checkoutState';
import type { CartLine, CheckoutForm, Product } from '../types/shop';
import { isRecordValue } from './valueGuards';

export type CustomerAddress = Pick<CheckoutForm, 'address' | 'addressReference' | 'deliveryZoneId' | 'deliveryWindow'>;

export type OrderItemSnapshot = {
  price?: number;
  productId: string;
  productName: string;
  quantity: number;
};

export type CustomerOrderSnapshot = {
  customer: Partial<CheckoutForm>;
  items: OrderItemSnapshot[];
};

export type RepeatOrderResult = {
  cappedItems: OrderItemSnapshot[];
  lines: CartLine[];
  unavailableItems: OrderItemSnapshot[];
};

export type ReplacementSuggestion = {
  products: Product[];
  sourceName: string;
  sourceProductId: string;
};

const normalizeText = (value: unknown) => (typeof value === 'string' ? value.trim() : '');

const getAddressKey = (address: CustomerAddress) =>
  `${address.address.toLowerCase()}|${address.addressReference.toLowerCase()}`;

export const normalizeCustomerAddress = (source: Partial<CustomerAddress>): CustomerAddress | null => {
  const address = normalizeText(source.address);

  if (!address) {
    return null;
  }

  return {
    address,
    addressReference: normalizeText(source.addressReference),
    deliveryZoneId: normalizeText(source.deliveryZoneId) || initialCheckoutForm.deliveryZoneId,
    deliveryWindow: normalizeText(source.deliveryWindow) || initialCheckoutForm.deliveryWindow,
  };
};

export const sanitizeCustomerAddresses = (storedAddresses: unknown, limit = 6): CustomerAddress[] => {
  if (!Array.isArray(storedAddresses)) {
    return [];
  }

  const seenKeys = new Set<string>();
  const addresses: CustomerAddress[] = [];

  storedAddresses.forEach((value) => {
    if (!isRecordValue(value)) {
      return;
    }

    const normalizedAddress = normalizeCustomerAddress(value);

    if (!normalizedAddress) {
      return;
    }

    const key = getAddressKey(normalizedAddress);

    if (!seenKeys.has(key)) {
      seenKeys.add(key);
      addresses.push(normalizedAddress);
    }
  });

  return addresses.slice(0, limit);
};

export const upsertCustomerAddress = (
  currentAddresses: CustomerAddress[],
  nextAddress: Partial<CustomerAddress>,
  limit = 6,
): CustomerAddress[] => {
  const normalizedAddress = normalizeCustomerAddress(nextAddress);

  if (!normalizedAddress) {
    return currentAddresses.slice(0, limit);
  }

  const nextKey = getAddressKey(normalizedAddress);
  const dedupedAddresses = currentAddresses
    .map((address) => normalizeCustomerAddress(address))
    .filter((address): address is CustomerAddress => Boolean(address))
    .filter((address) => getAddressKey(address) !== nextKey);

  return [normalizedAddress, ...dedupedAddresses].slice(0, limit);
};

export const deriveCustomerAddresses = ({
  orders,
  profile,
  storedAddresses,
}: {
  orders: CustomerOrderSnapshot[];
  profile?: Partial<CheckoutForm> | null;
  storedAddresses: CustomerAddress[];
}) => {
  let addresses = sanitizeCustomerAddresses(storedAddresses);

  if (profile) {
    addresses = upsertCustomerAddress(addresses, profile);
  }

  [...orders].reverse().forEach((order) => {
    addresses = upsertCustomerAddress(addresses, order.customer);
  });

  return addresses;
};

export const buildRepeatOrderLines = (order: CustomerOrderSnapshot, products: Product[]): RepeatOrderResult => {
  return order.items.reduce<RepeatOrderResult>(
    (result, item) => {
      const product = products.find((catalogProduct) => catalogProduct.id === item.productId);

      if (!product || !product.active || product.stock <= 0 || item.quantity <= 0) {
        result.unavailableItems.push(item);
        return result;
      }

      const quantity = Math.min(item.quantity, product.stock);

      if (quantity < item.quantity) {
        result.cappedItems.push(item);
      }

      result.lines.push({ productId: item.productId, quantity });
      return result;
    },
    { cappedItems: [], lines: [], unavailableItems: [] },
  );
};

export const mergeCartLinesWithStock = (
  currentLines: CartLine[],
  incomingLines: CartLine[],
  products: Product[],
): CartLine[] => {
  const mergedLines = [...currentLines];

  incomingLines.forEach((line) => {
    const product = products.find((item) => item.id === line.productId);
    const maxStock = product?.stock ?? line.quantity;
    const currentIndex = mergedLines.findIndex((item) => item.productId === line.productId);

    if (currentIndex >= 0) {
      mergedLines[currentIndex] = {
        ...mergedLines[currentIndex],
        quantity: Math.min(maxStock, mergedLines[currentIndex].quantity + line.quantity),
      };
      return;
    }

    mergedLines.push({
      productId: line.productId,
      quantity: Math.min(maxStock, line.quantity),
    });
  });

  return mergedLines.filter((line) => line.quantity > 0);
};

export const getReplacementProducts = (sourceProductId: string, products: Product[], limit = 3) => {
  const sourceProduct = products.find((product) => product.id === sourceProductId);

  return products
    .filter((product) => product.id !== sourceProductId && product.active && product.stock > 0)
    .sort((first, second) => {
      const firstSameCategory = sourceProduct && first.categoryId === sourceProduct.categoryId ? 1 : 0;
      const secondSameCategory = sourceProduct && second.categoryId === sourceProduct.categoryId ? 1 : 0;

      if (firstSameCategory !== secondSameCategory) {
        return secondSameCategory - firstSameCategory;
      }

      if (sourceProduct) {
        const firstPriceDistance = Math.abs(first.price - sourceProduct.price);
        const secondPriceDistance = Math.abs(second.price - sourceProduct.price);

        if (firstPriceDistance !== secondPriceDistance) {
          return firstPriceDistance - secondPriceDistance;
        }
      }

      return (second.soldCount ?? 0) - (first.soldCount ?? 0);
    })
    .slice(0, limit);
};

export const buildReplacementSuggestions = (
  unavailableItems: OrderItemSnapshot[],
  products: Product[],
): ReplacementSuggestion[] => {
  const usedProductIds = new Set<string>();

  return unavailableItems
    .map((item) => {
      const replacements = getReplacementProducts(item.productId, products).filter((product) => {
        if (usedProductIds.has(product.id)) {
          return false;
        }

        usedProductIds.add(product.id);
        return true;
      });

      return {
        products: replacements,
        sourceName: item.productName,
        sourceProductId: item.productId,
      };
    })
    .filter((suggestion) => suggestion.products.length > 0);
};
