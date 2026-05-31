import type { Product } from '../types/shop';
import { normalizeStoreId } from './multiStore';

export type CatalogVersionField =
  | 'active'
  | 'archivedAt'
  | 'categoryId'
  | 'cost'
  | 'imageUrl'
  | 'minStock'
  | 'name'
  | 'price'
  | 'stock'
  | 'tag'
  | 'unit';

export type CatalogVersionEvent = {
  actorEmail: string;
  afterData: Partial<Product>;
  beforeData: Partial<Product>;
  changedFields: CatalogVersionField[];
  createdAt: string;
  id: string;
  productId: string;
  productName: string;
  reason: string;
  storeId: string;
  validFrom: string;
  validTo?: string;
};

export type CatalogVersionTimeline = {
  events: CatalogVersionEvent[];
  productId: string;
  summary: {
    changeCount: number;
    latestChangeAt?: string;
    priceChangeCount: number;
    visibilityChangeCount: number;
  };
};

const catalogVersionFields: CatalogVersionField[] = [
  'active',
  'archivedAt',
  'categoryId',
  'cost',
  'imageUrl',
  'minStock',
  'name',
  'price',
  'stock',
  'tag',
  'unit',
];

const getProductField = (product: Product | undefined, field: CatalogVersionField) =>
  product?.[field as keyof Product];

const valuesEqual = (first: unknown, second: unknown) => JSON.stringify(first) === JSON.stringify(second);

export const getCatalogChangedFields = (
  beforeProduct: Product | undefined,
  afterProduct: Product,
): CatalogVersionField[] =>
  catalogVersionFields.filter((field) => !valuesEqual(getProductField(beforeProduct, field), getProductField(afterProduct, field)));

export const createCatalogVersionEvent = ({
  actorEmail,
  beforeProduct,
  now = new Date(),
  product,
  reason = 'catalog_update',
  validFrom,
}: {
  actorEmail: string;
  beforeProduct?: Product;
  now?: Date;
  product: Product;
  reason?: string;
  validFrom?: string;
}): CatalogVersionEvent => {
  const changedFields = getCatalogChangedFields(beforeProduct, product);
  const beforeData = changedFields.reduce<Partial<Product>>((data, field) => {
    if (beforeProduct) {
      data[field] = getProductField(beforeProduct, field) as never;
    }

    return data;
  }, {});
  const afterData = changedFields.reduce<Partial<Product>>((data, field) => {
    data[field] = getProductField(product, field) as never;
    return data;
  }, {});
  const createdAt = now.toISOString();

  return {
    actorEmail,
    afterData,
    beforeData,
    changedFields,
    createdAt,
    id: `catalog-version-${product.id}-${Date.parse(createdAt) || now.getTime()}`,
    productId: product.id,
    productName: product.name,
    reason,
    storeId: normalizeStoreId(product.storeId),
    validFrom: validFrom ?? createdAt,
  };
};

export const buildCatalogVersionTimeline = (
  events: CatalogVersionEvent[],
  productId: string,
): CatalogVersionTimeline => {
  const productEvents = events
    .filter((event) => event.productId === productId)
    .sort((first, second) => Date.parse(second.validFrom) - Date.parse(first.validFrom));

  return {
    events: productEvents,
    productId,
    summary: {
      changeCount: productEvents.length,
      latestChangeAt: productEvents[0]?.validFrom,
      priceChangeCount: productEvents.filter((event) => event.changedFields.includes('price') || event.changedFields.includes('cost')).length,
      visibilityChangeCount: productEvents.filter((event) => event.changedFields.includes('active') || event.changedFields.includes('archivedAt')).length,
    },
  };
};

export const getEffectiveCatalogEvent = (
  events: CatalogVersionEvent[],
  productId: string,
  at: Date,
) =>
  events
    .filter((event) => event.productId === productId)
    .filter((event) => Date.parse(event.validFrom) <= at.getTime())
    .filter((event) => !event.validTo || Date.parse(event.validTo) > at.getTime())
    .sort((first, second) => Date.parse(second.validFrom) - Date.parse(first.validFrom))[0];
