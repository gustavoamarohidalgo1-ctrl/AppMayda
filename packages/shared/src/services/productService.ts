import { products } from '../data/catalog';
import type { Product } from '../types/shop';
import {
  createProductPatchRpcBody,
  fromSupabaseProductRow,
  isProductConcurrencyError,
  toSupabaseProductRow,
  type ProductPatch,
  type SupabaseProductRow,
} from '../utils/productSync';
import type { RemoteProductSnapshot } from '../utils/inventoryConsistency';
import { getReadableSyncError } from '../utils/syncCenter';
import {
  findUnavailableStockReservationLine,
  getStockReservationQuantities,
  reserveStockForOrder,
} from '../utils/stockReservation';
import { recordStockMovement } from './inventoryService';
import { upsertOutboxEntry } from './outboxService';
import { isSupabaseConfigured, supabaseFetch } from './supabaseClient';
import { readJsonStorage, writeJsonStorage } from './storageService';
import { appendSyncEvent } from './syncCenterService';

const PRODUCT_STORAGE_KEY = '@appmayda/admin-products';
const PUBLIC_PRODUCT_SELECT =
  'id,name,description,price,old_price,rating,sold_count,stock,min_stock,category_id,image_url,unit,tag,active';

type ProductSaleLine = {
  productId: string;
  quantity: number;
};

type ProductSaleOptions = {
  enforceAvailability?: boolean;
  orderId?: string;
};

type LoadProductsOptions = {
  includePrivateFields?: boolean;
};

type SaveProductsOptions = {
  syncRemote?: boolean;
};

type ProductMutationMode = 'local' | 'queued' | 'remote';

type ProductMutationResult = {
  mode: ProductMutationMode;
  product: Product;
  products: Product[];
};

const replaceProduct = (currentProducts: Product[], nextProduct: Product) => {
  const hasProduct = currentProducts.some((product) => product.id === nextProduct.id);

  return hasProduct
    ? currentProducts.map((product) => (product.id === nextProduct.id ? nextProduct : product))
    : [nextProduct, ...currentProducts];
};

const readRpcProduct = (response: SupabaseProductRow | SupabaseProductRow[] | undefined, fallbackProduct: Product) => {
  const row = Array.isArray(response) ? response[0] : response;

  return row ? fromSupabaseProductRow(row) : fallbackProduct;
};

export const loadProducts = async (options: LoadProductsOptions = {}) => {
  if (isSupabaseConfigured()) {
    try {
      const path = options.includePrivateFields
        ? 'products?select=*&order=name.asc'
        : `catalog_products?select=${PUBLIC_PRODUCT_SELECT}&order=name.asc`;
      const rows = await supabaseFetch<SupabaseProductRow[]>(path);
      return rows.map(fromSupabaseProductRow);
    } catch {
      // The local catalog keeps the app usable while Supabase credentials or policies are being configured.
    }
  }

  return readJsonStorage<Product[]>(PRODUCT_STORAGE_KEY, products);
};

export const saveProducts = async (nextProducts: Product[], options: SaveProductsOptions = {}) => {
  await writeJsonStorage(PRODUCT_STORAGE_KEY, nextProducts);

  if (options.syncRemote === false || !isSupabaseConfigured()) {
    return;
  }

  await supabaseFetch<SupabaseProductRow[]>('products?on_conflict=id', {
    method: 'POST',
    headers: {
      Prefer: 'resolution=merge-duplicates,return=representation',
    },
    body: nextProducts.map(toSupabaseProductRow),
  }).catch(() => undefined);
};

export const loadRemoteProductSnapshots = async (): Promise<RemoteProductSnapshot[]> => {
  if (!isSupabaseConfigured()) {
    return [];
  }

  const rows = await supabaseFetch<Array<{
    id: string;
    name: string;
    stock: number;
    updated_at?: string | null;
  }>>('products?select=id,name,stock,updated_at&order=name.asc');

  return rows.map((product) => ({
    id: product.id,
    name: product.name,
    stock: Number(product.stock),
    updatedAt: product.updated_at ?? undefined,
  }));
};

export const saveProductRecord = async (
  currentProducts: Product[],
  nextProduct: Product,
): Promise<ProductMutationResult> => {
  const localProducts = replaceProduct(currentProducts, nextProduct);

  if (!isSupabaseConfigured()) {
    await writeJsonStorage(PRODUCT_STORAGE_KEY, localProducts);
    return { mode: 'local', product: nextProduct, products: localProducts };
  }

  try {
    const response = await supabaseFetch<SupabaseProductRow | SupabaseProductRow[]>('products?on_conflict=id', {
      method: 'POST',
      headers: {
        Prefer: 'resolution=merge-duplicates,return=representation',
      },
      body: toSupabaseProductRow(nextProduct),
    });
    const savedProduct = readRpcProduct(response, nextProduct);
    const savedProducts = replaceProduct(currentProducts, savedProduct);

    await writeJsonStorage(PRODUCT_STORAGE_KEY, savedProducts);
    return { mode: 'remote', product: savedProduct, products: savedProducts };
  } catch (error) {
    const syncError = getReadableSyncError(error);

    await writeJsonStorage(PRODUCT_STORAGE_KEY, localProducts);
    await upsertOutboxEntry({
      actionType: 'admin_product_upsert',
      entityId: nextProduct.id,
      payload: nextProduct,
      priority: 'normal',
    }).catch(() => undefined);
    await appendSyncEvent({
      detail: syncError,
      domain: 'admin-orders',
      entityId: nextProduct.id,
      level: 'warning',
      message: `Producto ${nextProduct.name} quedo pendiente.`,
    }).catch(() => undefined);

    return { mode: 'queued', product: nextProduct, products: localProducts };
  }
};

export const saveProductPatch = async (
  currentProducts: Product[],
  productId: string,
  patch: ProductPatch,
  {
    expectedUpdatedAt,
  }: {
    expectedUpdatedAt?: string;
  } = {},
): Promise<ProductMutationResult> => {
  const currentProduct = currentProducts.find((product) => product.id === productId);

  if (!currentProduct) {
    throw new Error('product_not_found');
  }

  const localProduct = { ...currentProduct, ...patch };
  const localProducts = replaceProduct(currentProducts, localProduct);

  if (!isSupabaseConfigured()) {
    await writeJsonStorage(PRODUCT_STORAGE_KEY, localProducts);
    return { mode: 'local', product: localProduct, products: localProducts };
  }

  try {
    const response = await supabaseFetch<SupabaseProductRow | SupabaseProductRow[]>('rpc/update_product_patch', {
      method: 'POST',
      body: createProductPatchRpcBody({
        expectedUpdatedAt,
        patch,
        productId,
      }),
    });
    const savedProduct = readRpcProduct(response, localProduct);
    const savedProducts = replaceProduct(currentProducts, savedProduct);

    await writeJsonStorage(PRODUCT_STORAGE_KEY, savedProducts);
    return { mode: 'remote', product: savedProduct, products: savedProducts };
  } catch (error) {
    if (isProductConcurrencyError(error)) {
      throw error;
    }

    const syncError = getReadableSyncError(error);

    await writeJsonStorage(PRODUCT_STORAGE_KEY, localProducts);
    await upsertOutboxEntry({
      actionType: 'admin_product_patch',
      entityId: productId,
      payload: {
        expectedUpdatedAt,
        patch,
        productId,
      },
      priority: 'normal',
    }).catch(() => undefined);
    await appendSyncEvent({
      detail: syncError,
      domain: 'admin-orders',
      entityId: productId,
      level: 'warning',
      message: `Cambio de producto ${currentProduct.name} quedo pendiente.`,
    }).catch(() => undefined);

    return { mode: 'queued', product: localProduct, products: localProducts };
  }
};

export const reserveLocalProductStock = async (
  items: ProductSaleLine[],
  { enforceAvailability = true, orderId }: ProductSaleOptions = {},
) => {
  const currentProducts = await readJsonStorage<Product[]>(PRODUCT_STORAGE_KEY, products);

  if (enforceAvailability) {
    const unavailableLine = findUnavailableStockReservationLine(currentProducts, items);

    if (unavailableLine) {
      throw new Error('not_enough_stock');
    }
  }

  const nextProducts = reserveStockForOrder(currentProducts, items);
  const reservedQuantities = getStockReservationQuantities(items);

  await writeJsonStorage(PRODUCT_STORAGE_KEY, nextProducts);
  await Promise.all(
    [...reservedQuantities.entries()].map(async ([productId, reservedQuantity]) => {
      const previousProduct = currentProducts.find((product) => product.id === productId);
      const nextProduct = nextProducts.find((product) => product.id === productId);

      if (!previousProduct || !nextProduct) {
        return;
      }

      await recordStockMovement(
        {
          productId,
          productName: previousProduct.name,
          quantity: -reservedQuantity,
          previousStock: previousProduct.stock,
          nextStock: nextProduct.stock,
          type: 'sale',
          reason: orderId ? `Stock reservado ${orderId}` : 'Stock reservado por pedido',
        },
        { syncRemote: false },
      );
    }),
  );
  return nextProducts;
};

export const applyLocalProductSale = reserveLocalProductStock;

export const deleteProductById = async (productId: string) => {
  const currentProducts = await readJsonStorage<Product[]>(PRODUCT_STORAGE_KEY, products);
  const nextProducts = currentProducts.filter((product) => product.id !== productId);
  await writeJsonStorage(PRODUCT_STORAGE_KEY, nextProducts);

  if (!isSupabaseConfigured()) {
    return;
  }

  await supabaseFetch(`products?id=eq.${encodeURIComponent(productId)}`, {
    method: 'DELETE',
  }).catch(() => undefined);
};

export const createProductId = () => `prd-${Date.now()}`;
