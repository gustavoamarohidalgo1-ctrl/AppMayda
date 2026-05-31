import type { Product } from '../types/shop';
import { normalizeStoreId } from './multiStore';

export type SupabaseProductRow = {
  active: boolean;
  archive_reason?: string | null;
  archived_at?: string | null;
  archived_by?: string | null;
  barcode?: string | null;
  category_id: string;
  cost?: number | null;
  description: string;
  id: string;
  image_url: string;
  name: string;
  old_price: number | null;
  price: number;
  rating: number | null;
  sold_count: number | null;
  stock: number;
  store_id?: string | null;
  min_stock: number | null;
  tag: string | null;
  unit: string;
  updated_at?: string | null;
};

export type ProductPatch = Partial<
  Pick<
    Product,
    | 'active'
    | 'archiveReason'
    | 'archivedAt'
    | 'archivedBy'
    | 'barcode'
    | 'categoryId'
    | 'cost'
    | 'description'
    | 'imageUrl'
    | 'minStock'
    | 'name'
    | 'oldPrice'
    | 'price'
    | 'storeId'
    | 'tag'
    | 'unit'
  >
>;

const hasOwn = (value: object, key: string) => Object.prototype.hasOwnProperty.call(value, key);

export const fromSupabaseProductRow = (product: SupabaseProductRow): Product => ({
  active: product.active,
  archiveReason: product.archive_reason ?? undefined,
  archivedAt: product.archived_at ?? undefined,
  archivedBy: product.archived_by ?? undefined,
  barcode: product.barcode ?? undefined,
  categoryId: product.category_id,
  cost: product.cost ?? undefined,
  description: product.description,
  id: product.id,
  imageUrl: product.image_url,
  name: product.name,
  oldPrice: product.old_price ?? undefined,
  price: Number(product.price),
  rating: product.rating ?? undefined,
  soldCount: product.sold_count ?? undefined,
  stock: product.stock,
  storeId: normalizeStoreId(product.store_id),
  minStock: product.min_stock ?? undefined,
  tag: product.tag ?? undefined,
  unit: product.unit,
  updatedAt: product.updated_at ?? undefined,
});

export const toSupabaseProductRow = (product: Product): SupabaseProductRow => ({
  active: product.active,
  archive_reason: product.archiveReason ?? null,
  archived_at: product.archivedAt ?? null,
  archived_by: product.archivedBy ?? null,
  barcode: product.barcode ?? null,
  category_id: product.categoryId,
  cost: product.cost ?? null,
  description: product.description,
  id: product.id,
  image_url: product.imageUrl,
  name: product.name,
  old_price: product.oldPrice ?? null,
  price: product.price,
  rating: product.rating ?? null,
  sold_count: product.soldCount ?? 0,
  stock: product.stock,
  store_id: normalizeStoreId(product.storeId),
  min_stock: product.minStock ?? 5,
  tag: product.tag ?? null,
  unit: product.unit,
});

export const toSupabaseProductPatch = (patch: ProductPatch) => {
  const nextPatch: Record<string, boolean | number | string | null> = {};

  if (hasOwn(patch, 'active')) {
    nextPatch.active = patch.active ?? true;
  }

  if (hasOwn(patch, 'archiveReason')) {
    nextPatch.archive_reason = patch.archiveReason ?? null;
  }

  if (hasOwn(patch, 'archivedAt')) {
    nextPatch.archived_at = patch.archivedAt ?? null;
  }

  if (hasOwn(patch, 'archivedBy')) {
    nextPatch.archived_by = patch.archivedBy ?? null;
  }

  if (hasOwn(patch, 'categoryId')) {
    nextPatch.category_id = patch.categoryId ?? 'all';
  }

  if (hasOwn(patch, 'barcode')) {
    nextPatch.barcode = patch.barcode ?? null;
  }

  if (hasOwn(patch, 'cost')) {
    nextPatch.cost = patch.cost ?? null;
  }

  if (hasOwn(patch, 'description')) {
    nextPatch.description = patch.description ?? '';
  }

  if (hasOwn(patch, 'imageUrl')) {
    nextPatch.image_url = patch.imageUrl ?? '';
  }

  if (hasOwn(patch, 'minStock')) {
    nextPatch.min_stock = patch.minStock ?? 5;
  }

  if (hasOwn(patch, 'name')) {
    nextPatch.name = patch.name ?? '';
  }

  if (hasOwn(patch, 'oldPrice')) {
    nextPatch.old_price = patch.oldPrice ?? null;
  }

  if (hasOwn(patch, 'price')) {
    nextPatch.price = patch.price ?? 0;
  }

  if (hasOwn(patch, 'storeId')) {
    nextPatch.store_id = normalizeStoreId(patch.storeId);
  }

  if (hasOwn(patch, 'tag')) {
    nextPatch.tag = patch.tag ?? null;
  }

  if (hasOwn(patch, 'unit')) {
    nextPatch.unit = patch.unit ?? 'unidad';
  }

  return nextPatch;
};

export const createProductPatchRpcBody = ({
  expectedUpdatedAt,
  patch,
  productId,
}: {
  expectedUpdatedAt?: string;
  patch: ProductPatch;
  productId: string;
}) => ({
  expected_updated_at_input: expectedUpdatedAt ?? null,
  patch_input: toSupabaseProductPatch(patch),
  product_id_input: productId,
});

export const isProductConcurrencyError = (error: unknown) => {
  const message = error instanceof Error ? error.message : String(error);

  return /product_changed_since_loaded|product_not_found/i.test(message);
};
