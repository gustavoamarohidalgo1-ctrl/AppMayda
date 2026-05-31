import { products } from '../data/catalog';
import type { Product } from '../types/shop';
import {
  ADMIN_PRODUCT_PAGE_SIZE,
  filterIndexedAdminProducts,
  indexAdminProducts,
  isProductArchived,
  paginateItems,
  type AdminProductFilter,
  type AdminProductSort,
  type PaginationResult,
} from '../utils/adminPerformance';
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
import { normalizeStoreId } from '../utils/multiStore';
import { recordStockMovement } from './inventoryService';
import { upsertOutboxEntry } from './outboxService';
import { isSupabaseConfigured, supabaseFetch, supabaseFetchWithResponse } from './supabaseClient';
import { readJsonStorage, writeJsonStorage } from './storageService';
import { appendSyncEvent } from './syncCenterService';

const PRODUCT_STORAGE_KEY = '@appmayda/admin-products';
const PUBLIC_PRODUCT_SELECT =
  'id,name,description,price,old_price,rating,sold_count,stock,min_stock,category_id,image_url,unit,tag,active,barcode,store_id';

type ProductSaleLine = {
  productId: string;
  quantity: number;
};

type ProductSaleOptions = {
  enforceAvailability?: boolean;
  orderId?: string;
  storeId?: string;
};

type LoadProductsOptions = {
  includePrivateFields?: boolean;
};

export type ProductsPageOptions = LoadProductsOptions & {
  categoryId?: string;
  filter?: AdminProductFilter;
  page?: number;
  pageSize?: number;
  searchTerm?: string;
  sort?: AdminProductSort;
};

export type ProductsPage = PaginationResult<Product> & {
  source: 'local' | 'remote' | 'rpc';
};

type ProductsPageRpcResponse = {
  currentPage?: number;
  items?: SupabaseProductRow[];
  pageCount?: number;
  pageSize?: number;
  source?: 'rpc';
  totalCount?: number;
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

const getSafeProductPage = (page?: number) => Math.max(1, Math.floor(page ?? 1) || 1);

const getSafeProductPageSize = (pageSize?: number) =>
  Math.max(1, Math.min(100, Math.floor(pageSize ?? ADMIN_PRODUCT_PAGE_SIZE) || ADMIN_PRODUCT_PAGE_SIZE));

const parseContentRangeTotal = (contentRange: string | null, fallbackTotal: number) => {
  if (!contentRange) {
    return fallbackTotal;
  }

  const total = Number(contentRange.split('/')[1]);

  return Number.isFinite(total) ? total : fallbackTotal;
};

const createProductsPageFromRemoteRows = ({
  currentPage,
  pageCount,
  pageSize,
  rows,
  source,
  totalCount,
}: {
  currentPage: number;
  pageCount: number;
  pageSize: number;
  rows: SupabaseProductRow[];
  source: ProductsPage['source'];
  totalCount: number;
}): ProductsPage => {
  const startIndex = rows.length > 0 ? (currentPage - 1) * pageSize + 1 : 0;

  return {
    currentPage,
    endIndex: rows.length > 0 ? startIndex + rows.length - 1 : 0,
    hasNextPage: currentPage < pageCount,
    hasPreviousPage: currentPage > 1,
    items: rows.map(fromSupabaseProductRow),
    pageCount,
    pageSize,
    source,
    startIndex,
    totalCount,
  };
};

const createProductPageRpcBody = ({
  categoryId = 'all',
  filter = 'all',
  includePrivateFields,
  page,
  pageSize,
  searchTerm = '',
  sort = 'sales',
}: Required<Pick<ProductsPageOptions, 'page' | 'pageSize'>> & Omit<ProductsPageOptions, 'page' | 'pageSize'>) => ({
  category_id_input: categoryId,
  filter_input: filter,
  include_private_fields_input: includePrivateFields ?? true,
  page_input: page,
  page_size_input: pageSize,
  search_input: searchTerm,
  sort_input: sort,
});

const getRemoteProductOrder = (sort: AdminProductSort) => {
  if (sort === 'stockAsc') {
    return 'stock.asc';
  }

  if (sort === 'stockDesc') {
    return 'stock.desc';
  }

  if (sort === 'priceAsc') {
    return 'price.asc';
  }

  if (sort === 'priceDesc') {
    return 'price.desc';
  }

  return 'sold_count.desc.nullslast';
};

const canUseRemoteProductPage = (filter: AdminProductFilter) =>
  filter !== 'low' && filter !== 'risk';

const createRemoteProductsPagePath = ({
  categoryId = 'all',
  filter = 'all',
  includePrivateFields,
  page,
  pageSize,
  searchTerm = '',
  sort = 'sales',
}: Required<Pick<ProductsPageOptions, 'page' | 'pageSize'>> & Omit<ProductsPageOptions, 'page' | 'pageSize'>) => {
  const offset = (page - 1) * pageSize;
  const params = new URLSearchParams({
    limit: String(pageSize),
    offset: String(offset),
    order: getRemoteProductOrder(sort),
    select: includePrivateFields ? '*' : PUBLIC_PRODUCT_SELECT,
  });

  if (categoryId !== 'all') {
    params.set('category_id', `eq.${categoryId}`);
  }

  if (filter === 'all') {
    params.set('archived_at', 'is.null');
  } else if (filter === 'active') {
    params.set('active', 'eq.true');
    params.set('archived_at', 'is.null');
  } else if (filter === 'hidden') {
    params.set('active', 'eq.false');
    params.set('archived_at', 'is.null');
  } else if (filter === 'archived') {
    params.set('archived_at', 'not.is.null');
  }

  const query = searchTerm.trim();

  if (query) {
    const escapedQuery = query.replace(/[*,()]/g, ' ');
    params.set(
      'or',
      [
        `id.ilike.*${escapedQuery}*`,
        `name.ilike.*${escapedQuery}*`,
        `description.ilike.*${escapedQuery}*`,
        `category_id.ilike.*${escapedQuery}*`,
        `tag.ilike.*${escapedQuery}*`,
        `barcode.ilike.*${escapedQuery}*`,
      ].join(','),
    );
  }

  return `products?${params.toString()}`;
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

  const localProducts = await readJsonStorage<Product[]>(PRODUCT_STORAGE_KEY, products);

  return localProducts.map((product) => ({
    ...product,
    storeId: normalizeStoreId(product.storeId),
  }));
};

export const loadProductsPage = async (options: ProductsPageOptions = {}): Promise<ProductsPage> => {
  const page = getSafeProductPage(options.page);
  const pageSize = getSafeProductPageSize(options.pageSize);
  const filter = options.filter ?? 'all';

  if (isSupabaseConfigured()) {
    try {
      const rpcPage = await supabaseFetch<ProductsPageRpcResponse>('rpc/get_admin_product_page', {
        method: 'POST',
        body: createProductPageRpcBody({
          ...options,
          filter,
          page,
          pageSize,
        }),
      });
      const rows = rpcPage.items ?? [];
      const totalCount = Number(rpcPage.totalCount ?? rows.length);
      const resolvedPageSize = getSafeProductPageSize(rpcPage.pageSize ?? pageSize);
      const pageCount = Math.max(1, Number(rpcPage.pageCount ?? Math.ceil(totalCount / resolvedPageSize)));
      const currentPage = Math.min(getSafeProductPage(rpcPage.currentPage ?? page), pageCount);

      return createProductsPageFromRemoteRows({
        currentPage,
        pageCount,
        pageSize: resolvedPageSize,
        rows,
        source: 'rpc',
        totalCount,
      });
    } catch (rpcError) {
      if (!canUseRemoteProductPage(filter)) {
        await appendSyncEvent({
          detail: getReadableSyncError(rpcError),
          domain: 'admin-orders',
          entityId: 'products-page',
          level: 'warning',
          message: 'No se pudo paginar productos por RPC; el admin esta usando paginacion local.',
        }).catch(() => undefined);
      }
    }
  }

  if (isSupabaseConfigured() && canUseRemoteProductPage(filter)) {
    try {
      const response = await supabaseFetchWithResponse<SupabaseProductRow[]>(
        createRemoteProductsPagePath({
          ...options,
          filter,
          page,
          pageSize,
        }),
        {
          headers: {
            Prefer: 'count=exact',
          },
        },
      );
      const totalCount = parseContentRangeTotal(response.headers.get('content-range'), response.data.length);
      const pageCount = Math.max(1, Math.ceil(totalCount / pageSize));
      const currentPage = Math.min(page, pageCount);

      return createProductsPageFromRemoteRows({
        currentPage,
        pageCount,
        pageSize,
        rows: response.data,
        source: 'remote',
        totalCount,
      });
    } catch (error) {
      await appendSyncEvent({
        detail: getReadableSyncError(error),
        domain: 'admin-orders',
        entityId: 'products-page',
        level: 'warning',
        message: 'No se pudo paginar productos remotos; el admin esta usando paginacion local.',
      }).catch(() => undefined);
    }
  }

  const localProducts = await loadProducts({ includePrivateFields: options.includePrivateFields });
  const filteredProducts = filterIndexedAdminProducts(indexAdminProducts(localProducts), {
    categoryId: options.categoryId ?? 'all',
    filter,
    searchTerm: options.searchTerm ?? '',
    sort: options.sort ?? 'sales',
  });
  const paginatedProducts = paginateItems(
    filteredProducts.filter((product) => filter === 'archived' || !isProductArchived(product)),
    page,
    pageSize,
  );

  return {
    ...paginatedProducts,
    source: 'local',
  };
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
  { enforceAvailability = true, orderId, storeId }: ProductSaleOptions = {},
) => {
  const storedProducts = await readJsonStorage<Product[]>(PRODUCT_STORAGE_KEY, products);
  const currentProducts = storedProducts.map((product) => ({
    ...product,
    storeId: normalizeStoreId(product.storeId),
  }));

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
          storeId: storeId ?? previousProduct.storeId,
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
