import type { CartLine, Category, Product } from '../types/shop';
import { reserveStockForOrder } from './stockReservation';
import { isRecordValue } from './valueGuards';

export type CartProductLine = CartLine & { product: Product };
export type CatalogSearchSuggestion = {
  categoryId?: string;
  label: string;
  type: 'category' | 'product';
  value: string;
};

type SoldItemSnapshot = {
  price: number;
  productId: string;
  productName: string;
  quantity: number;
};

type OrderSnapshot = {
  items: SoldItemSnapshot[];
};

export const sanitizeStoredCart = (storedCart: unknown, availableProducts: Product[]) => {
  if (!Array.isArray(storedCart)) {
    return [];
  }

  return storedCart.filter((line): line is CartLine => {
    if (!isRecordValue(line) || typeof line.productId !== 'string') {
      return false;
    }

    const quantity = line.quantity;
    const product = availableProducts.find((item) => item.id === line.productId);
    return Boolean(product) && Number.isInteger(quantity) && typeof quantity === 'number' && quantity > 0;
  });
};

export const sanitizeStoredFavorites = (storedFavorites: unknown, availableProducts: Product[]) => {
  if (!Array.isArray(storedFavorites)) {
    return [];
  }

  return storedFavorites.filter(
    (productId): productId is string =>
      typeof productId === 'string' && availableProducts.some((product) => product.id === productId),
  );
};

export const applySoldItemsToCatalog = (currentProducts: Product[], soldItems: SoldItemSnapshot[]) => {
  return reserveStockForOrder(currentProducts, soldItems);
};

export const createMessageItemsFromOrder = (order: OrderSnapshot, products: Product[]): CartProductLine[] => {
  return order.items.map((item) => {
    const product = products.find((catalogProduct) => catalogProduct.id === item.productId);
    const messageProduct: Product = product
      ? { ...product, name: item.productName, price: item.price }
      : {
          active: true,
          categoryId: 'all',
          description: '',
          id: item.productId,
          imageUrl: '',
          name: item.productName,
          price: item.price,
          stock: item.quantity,
          unit: 'unidad',
        };

    return {
      product: messageProduct,
      productId: item.productId,
      quantity: item.quantity,
    };
  });
};

export const normalizeCatalogSearch = (value: string) =>
  value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .toLowerCase();

const splitSearchTokens = (value: string) =>
  normalizeCatalogSearch(value)
    .split(/[^a-z0-9]+/)
    .filter((token) => token.length >= 2);

const getEditDistance = (firstValue: string, secondValue: string) => {
  if (firstValue === secondValue) {
    return 0;
  }

  if (Math.abs(firstValue.length - secondValue.length) > 2) {
    return 3;
  }

  const rows = firstValue.length + 1;
  const columns = secondValue.length + 1;
  const distances = Array.from({ length: rows }, () => Array<number>(columns).fill(0));

  for (let rowIndex = 0; rowIndex < rows; rowIndex += 1) {
    distances[rowIndex][0] = rowIndex;
  }

  for (let columnIndex = 0; columnIndex < columns; columnIndex += 1) {
    distances[0][columnIndex] = columnIndex;
  }

  for (let rowIndex = 1; rowIndex < rows; rowIndex += 1) {
    for (let columnIndex = 1; columnIndex < columns; columnIndex += 1) {
      const cost = firstValue[rowIndex - 1] === secondValue[columnIndex - 1] ? 0 : 1;

      distances[rowIndex][columnIndex] = Math.min(
        distances[rowIndex - 1][columnIndex] + 1,
        distances[rowIndex][columnIndex - 1] + 1,
        distances[rowIndex - 1][columnIndex - 1] + cost,
      );
    }
  }

  return distances[firstValue.length][secondValue.length];
};

const tokenMatches = (queryToken: string, candidateToken: string) => {
  if (candidateToken.includes(queryToken) || queryToken.includes(candidateToken)) {
    return true;
  }

  const allowedDistance = queryToken.length >= 6 ? 2 : 1;
  return getEditDistance(queryToken, candidateToken) <= allowedDistance;
};

export const productMatchesCatalogSearch = ({
  categoryName,
  product,
  searchTerm,
}: {
  categoryName: string;
  product: Product;
  searchTerm: string;
}) => {
  const normalizedSearch = normalizeCatalogSearch(searchTerm);

  if (!normalizedSearch) {
    return true;
  }

  const searchableText = normalizeCatalogSearch(
    [product.name, product.description, categoryName, product.tag ?? ''].join(' '),
  );

  if (searchableText.includes(normalizedSearch)) {
    return true;
  }

  const queryTokens = splitSearchTokens(searchTerm);
  const productTokens = splitSearchTokens(searchableText);

  return queryTokens.every((queryToken) =>
    productTokens.some((candidateToken) => tokenMatches(queryToken, candidateToken)),
  );
};

export const buildCatalogSearchSuggestions = ({
  categories,
  limit = 5,
  products,
  searchTerm,
}: {
  categories: Category[];
  limit?: number;
  products: Product[];
  searchTerm: string;
}): CatalogSearchSuggestion[] => {
  const normalizedSearch = normalizeCatalogSearch(searchTerm);

  if (normalizedSearch.length < 2) {
    return [];
  }

  const suggestions: CatalogSearchSuggestion[] = [];
  const categorySuggestions = categories
    .filter((category) => category.id !== 'all')
    .filter((category) =>
      splitSearchTokens(category.name).some((categoryToken) => tokenMatches(normalizedSearch, categoryToken)),
    )
    .slice(0, 2)
    .map((category) => ({
      categoryId: category.id,
      label: category.name,
      type: 'category' as const,
      value: category.id,
    }));

  suggestions.push(...categorySuggestions);

  products
    .filter((product) => product.active)
    .filter((product) => {
      const categoryName = categories.find((category) => category.id === product.categoryId)?.name ?? '';
      return productMatchesCatalogSearch({ categoryName, product, searchTerm });
    })
    .slice(0, Math.max(0, limit - suggestions.length))
    .forEach((product) => {
      if (!suggestions.some((suggestion) => suggestion.label === product.name)) {
        suggestions.push({
          categoryId: product.categoryId,
          label: product.name,
          type: 'product',
          value: product.name,
        });
      }
    });

  return suggestions.slice(0, limit);
};
