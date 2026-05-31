import { useEffect, useMemo, useState } from 'react';

import type { Category, Product } from '../types/shop';
import {
  ADMIN_PRODUCT_PAGE_SIZE,
  filterIndexedAdminProducts,
  indexAdminProducts,
  isProductArchived,
  paginateItems,
  type AdminProductFilter,
  type AdminProductSort,
} from '../utils/adminPerformance';
import {
  buildInventoryReconciliation,
  type RemoteProductSnapshot,
} from '../utils/inventoryConsistency';
import { buildInventoryRiskProducts } from '../utils/inventoryPlanning';
import type { OutboxEntry } from '../utils/outbox';
import type { StockMovement } from '../services/inventoryService';

export const useInventory = ({
  categories,
  outboxEntries,
  products,
  remoteProductSnapshots,
  stockMovements,
}: {
  categories: Category[];
  outboxEntries: OutboxEntry[];
  products: Product[];
  remoteProductSnapshots: RemoteProductSnapshot[];
  stockMovements: StockMovement[];
}) => {
  const [productSearchTerm, setProductSearchTerm] = useState('');
  const [selectedProductIds, setSelectedProductIds] = useState<string[]>([]);
  const [selectedProductHistoryId, setSelectedProductHistoryId] = useState<string | null>(null);
  const [productPage, setProductPage] = useState(1);
  const [productFilter, setProductFilter] = useState<AdminProductFilter>('all');
  const [productSort, setProductSort] = useState<AdminProductSort>('sales');
  const [selectedCategoryId, setSelectedCategoryId] = useState('all');

  useEffect(() => {
    setProductPage(1);
  }, [productFilter, productSearchTerm, productSort, selectedCategoryId]);

  const lowStockProducts = useMemo(() => {
    return products.filter((product) => product.active && !isProductArchived(product) && product.stock <= (product.minStock ?? 5));
  }, [products]);

  const criticalStockProducts = useMemo(() => {
    return products.filter((product) => {
      const criticalThreshold = Math.max(1, Math.floor((product.minStock ?? 5) / 2));

      return product.active && !isProductArchived(product) && product.stock <= criticalThreshold;
    });
  }, [products]);

  const stockRiskProducts = useMemo(
    () => buildInventoryRiskProducts(products.filter((product) => !isProductArchived(product))),
    [products],
  );

  const inventoryReconciliation = useMemo(
    () =>
      buildInventoryReconciliation({
        localProducts: products,
        movements: stockMovements,
        outboxEntries,
        remoteProducts: remoteProductSnapshots,
      }),
    [outboxEntries, products, remoteProductSnapshots, stockMovements],
  );

  const topProducts = useMemo(() => {
    return [...products]
      .filter((product) => product.active && !isProductArchived(product))
      .sort((a, b) => (b.soldCount ?? 0) - (a.soldCount ?? 0))
      .slice(0, 4);
  }, [products]);

  const indexedProducts = useMemo(() => indexAdminProducts(products), [products]);

  const filteredProducts = useMemo(
    () =>
      filterIndexedAdminProducts(indexedProducts, {
        categoryId: selectedCategoryId,
        filter: productFilter,
        searchTerm: productSearchTerm,
        sort: productSort,
      }),
    [indexedProducts, productFilter, productSearchTerm, productSort, selectedCategoryId],
  );

  const paginatedProducts = useMemo(
    () => paginateItems(filteredProducts, productPage, ADMIN_PRODUCT_PAGE_SIZE),
    [filteredProducts, productPage],
  );

  const categoryCounts = useMemo(() => {
    const counts = categories.reduce<Record<string, number>>(
      (accumulator, category) => ({ ...accumulator, [category.id]: 0 }),
      {},
    );

    counts.all = products.filter((product) => !isProductArchived(product)).length;
    products.forEach((product) => {
      if (isProductArchived(product)) {
        return;
      }

      counts[product.categoryId] = (counts[product.categoryId] ?? 0) + 1;
    });

    return counts;
  }, [categories, products]);

  const selectedProductHistory = useMemo(() => {
    if (!selectedProductHistoryId) {
      return { movements: [], product: null as Product | null };
    }

    return {
      product: products.find((product) => product.id === selectedProductHistoryId) ?? null,
      movements: stockMovements.filter((movement) => movement.productId === selectedProductHistoryId),
    };
  }, [products, selectedProductHistoryId, stockMovements]);

  useEffect(() => {
    if (productPage !== paginatedProducts.currentPage) {
      setProductPage(paginatedProducts.currentPage);
    }
  }, [paginatedProducts.currentPage, productPage]);

  return {
    categoryCounts,
    criticalStockProducts,
    filteredProducts,
    inventoryReconciliation,
    lowStockProducts,
    paginatedProducts,
    productFilter,
    productPage,
    productSearchTerm,
    productSort,
    selectedCategoryId,
    selectedProductHistory,
    selectedProductHistoryId,
    selectedProductIds,
    setProductFilter,
    setProductPage,
    setProductSearchTerm,
    setProductSort,
    setSelectedCategoryId,
    setSelectedProductHistoryId,
    setSelectedProductIds,
    stockRiskProducts,
    topProducts,
  };
};
