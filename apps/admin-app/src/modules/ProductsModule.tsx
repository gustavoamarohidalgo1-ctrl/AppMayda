import type { Dispatch, SetStateAction } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { Eye, EyeOff, PackagePlus } from 'lucide-react-native';

import { FilterChipRow, type FilterChipRowItem } from '@appmayda/shared/admin';
import { PaginationControls } from '@appmayda/shared/admin';
import { SearchBar } from '@appmayda/shared/admin';
import { SectionHeader } from '@appmayda/shared/components/ui';
import type {
  DashboardStats,
  OrderFilter,
  ProductFilter,
  ProductSort,
} from '../types/admin';
import type { AdminOrder, Category, Product, OrderStatus } from '@appmayda/shared/admin';
import type { InventoryReconciliationLine, InventoryReconciliationSummary, RemoteProductSnapshot } from '@appmayda/shared/admin';
import type { PaginationResult } from '@appmayda/shared/admin';
import { EmptyAdminState } from '../components/common/AdminCommon';
import { InventoryAlert, InventoryReconciliationPanel, RestockPurchaseListPanel } from '../components/inventory';
import { OrderCommandPanel } from '../components/orders';
import { ProductAdminCard, ProductCsvPanel, ProductSortPanel } from '../components/products';
import { styles } from '../styles/adminStyles';

type StatusCounts = Record<OrderStatus, number>;
type CashCloseStats = { pendingCashTotal: number };

export type ProductsModuleProps = {
  adjustStock: (productId: string, delta: number, reason?: string) => void;
  adminCategories: Category[];
  applyBulkProductVisibility: (active: boolean) => void;
  applyBulkRestock: () => void;
  canCreateProducts: boolean;
  canDeleteProducts: boolean;
  canEditProductStock: boolean;
  canEditProductVisibility: boolean;
  canExportProducts: boolean;
  canManageCatalog: boolean;
  cashCloseStats: CashCloseStats;
  categoryFilterItems: Array<FilterChipRowItem<string>>;
  dashboardStats: DashboardStats;
  delayedOrders: unknown[];
  exportProductsCsv: () => void;
  filteredOrders: unknown[];
  filteredProducts: Product[];
  importProductsCsv: () => void;
  inventoryReconciliation: {
    lines: InventoryReconciliationLine[];
    summary: InventoryReconciliationSummary;
  };
  isReconcilingInventory: boolean;
  lowStockProducts: Product[];
  openProductModal: (product?: Product) => void;
  orders: AdminOrder[];
  paginatedProducts: PaginationResult<Product>;
  productCsvDraft: string;
  productFilter: ProductFilter;
  productFilterItems: Array<FilterChipRowItem<ProductFilter>>;
  products: Product[];
  productSearchTerm: string;
  productSort: ProductSort;
  refreshInventoryReconciliation: () => void;
  remoteProductSnapshots: RemoteProductSnapshot[];
  removeProduct: (productId: string) => void;
  selectedCategoryId: string;
  selectedProductIds: string[];
  setOrderFilter: Dispatch<SetStateAction<OrderFilter>>;
  setProductCsvDraft: Dispatch<SetStateAction<string>>;
  setProductFilter: Dispatch<SetStateAction<ProductFilter>>;
  setProductPage: Dispatch<SetStateAction<number>>;
  setProductSearchTerm: Dispatch<SetStateAction<string>>;
  setProductSort: Dispatch<SetStateAction<ProductSort>>;
  setSelectedCategoryId: Dispatch<SetStateAction<string>>;
  setSelectedProductHistoryId: Dispatch<SetStateAction<string | null>>;
  statusCounts: StatusCounts;
  stockRiskProducts: Product[];
  toggleProductActive: (productId: string) => void;
  toggleProductSelection: (productId: string) => void;
};

export function ProductsModule(props: ProductsModuleProps) {
  const {
    adjustStock,
    adminCategories,
    applyBulkProductVisibility,
    applyBulkRestock,
    canCreateProducts,
    canDeleteProducts,
    canEditProductStock,
    canEditProductVisibility,
    canExportProducts,
    canManageCatalog,
    cashCloseStats,
    categoryFilterItems,
    dashboardStats,
    delayedOrders,
    exportProductsCsv,
    filteredOrders,
    filteredProducts,
    importProductsCsv,
    inventoryReconciliation,
    isReconcilingInventory,
    lowStockProducts,
    openProductModal,
    orders,
    paginatedProducts,
    productCsvDraft,
    productFilter,
    productFilterItems,
    products,
    productSearchTerm,
    productSort,
    refreshInventoryReconciliation,
    remoteProductSnapshots,
    removeProduct,
    selectedCategoryId,
    selectedProductIds,
    setOrderFilter,
    setProductCsvDraft,
    setProductFilter,
    setProductPage,
    setProductSearchTerm,
    setProductSort,
    setSelectedCategoryId,
    setSelectedProductHistoryId,
    statusCounts,
    stockRiskProducts,
    toggleProductActive,
    toggleProductSelection,
  } = props;

  return (
    !canManageCatalog ? (
      <EmptyAdminState title="Acceso limitado" text="Tu rol no puede gestionar productos." />
    ) : (
    <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
      <SectionHeader
        title="Productos"
        caption={`${filteredProducts.length} filtrados de ${products.length} productos`}
        containerStyle={styles.sectionHeader}
        titleStyle={styles.sectionTitle}
        captionStyle={styles.sectionCaption}
        action={canCreateProducts ? (
          <Pressable style={styles.iconActionButton} onPress={() => openProductModal()}>
            <PackagePlus color="#ffffff" size={20} strokeWidth={2.5} />
          </Pressable>
        ) : null}
      />

      {canExportProducts ? (
        <ProductCsvPanel
          value={productCsvDraft}
          onChangeText={setProductCsvDraft}
          onExport={exportProductsCsv}
          onImport={importProductsCsv}
        />
      ) : null}

      <SearchBar
        placeholder="Buscar producto"
        value={productSearchTerm}
        containerStyle={styles.searchBox}
        inputStyle={styles.searchInput}
        onChangeText={setProductSearchTerm}
      />

      <OrderCommandPanel
        activeCount={dashboardStats.activeOrders}
        delayedCount={delayedOrders.length}
        filteredCount={filteredOrders.length}
        pendingCashTotal={cashCloseStats.pendingCashTotal}
        readyCount={statusCounts.ready}
        onShowActive={() => setOrderFilter('active')}
        onShowDelayed={() => setOrderFilter('delayed')}
        onShowReady={() => setOrderFilter('ready')}
      />

      <FilterChipRow<ProductFilter>
        contentContainerStyle={styles.filterRow}
        items={productFilterItems}
        selectedValue={productFilter}
        onSelect={setProductFilter}
      />

      <InventoryAlert products={lowStockProducts} riskProducts={stockRiskProducts} />

      <InventoryReconciliationPanel
        isRefreshing={isReconcilingInventory}
        lines={inventoryReconciliation.lines}
        remoteSnapshotCount={remoteProductSnapshots.length}
        summary={inventoryReconciliation.summary}
        onRefresh={refreshInventoryReconciliation}
      />

      <RestockPurchaseListPanel orders={orders} products={stockRiskProducts} />

      <FilterChipRow
        contentContainerStyle={styles.categoryFilterRow}
        items={categoryFilterItems}
        selectedValue={selectedCategoryId}
        onSelect={setSelectedCategoryId}
      />

      <ProductSortPanel selectedSort={productSort} onSelectSort={setProductSort} />

      {selectedProductIds.length > 0 ? (
        <View style={styles.bulkPanel}>
          <Text style={styles.bulkTitle}>{selectedProductIds.length} productos seleccionados</Text>
          <View style={styles.bulkActions}>
            {canEditProductVisibility ? (
              <>
                <Pressable style={styles.secondaryAction} onPress={() => applyBulkProductVisibility(true)}>
                  <Eye color="#0f172a" size={15} />
                  <Text style={styles.secondaryActionText}>Reactivar</Text>
                </Pressable>
                <Pressable style={styles.secondaryAction} onPress={() => applyBulkProductVisibility(false)}>
                  <EyeOff color="#0f172a" size={15} />
                  <Text style={styles.secondaryActionText}>Pausar venta</Text>
                </Pressable>
              </>
            ) : null}
            {canEditProductStock ? (
              <Pressable style={styles.secondaryAction} onPress={applyBulkRestock}>
                <PackagePlus color="#0f172a" size={15} />
                <Text style={styles.secondaryActionText}>Entrada +10</Text>
              </Pressable>
            ) : null}
          </View>
        </View>
      ) : null}

      <View style={styles.listStack}>
        {filteredProducts.length > 0 ? (
          paginatedProducts.items.map((product) => (
            <ProductAdminCard
              key={product.id}
              canDelete={canDeleteProducts}
              canEditStock={canEditProductStock}
              canToggleActive={canEditProductVisibility}
              categoryName={adminCategories.find((category) => category.id === product.categoryId)?.name ?? 'Sin categoria'}
              product={product}
              selected={selectedProductIds.includes(product.id)}
              onDecrease={() => adjustStock(product.id, -1)}
              onEdit={() => openProductModal(product)}
              onIncrease={() => adjustStock(product.id, 1)}
              onRemove={() => removeProduct(product.id)}
              onRestock={() => adjustStock(product.id, 10, 'Entrada rapida de mercaderia')}
              onOpenHistory={() => setSelectedProductHistoryId(product.id)}
              onToggleSelected={() => toggleProductSelection(product.id)}
              onToggleActive={() => toggleProductActive(product.id)}
            />
          ))
        ) : (
          <EmptyAdminState title="Sin productos" text="No hay productos que coincidan con la busqueda o filtro actual." />
        )}
      </View>
      <PaginationControls
        label="productos"
        page={paginatedProducts.currentPage}
        pageCount={paginatedProducts.pageCount}
        rangeEnd={paginatedProducts.endIndex}
        rangeStart={paginatedProducts.startIndex}
        totalCount={paginatedProducts.totalCount}
        onNext={() => setProductPage((current) => current + 1)}
        onPrevious={() => setProductPage((current) => current - 1)}
      />
    </ScrollView>
    )
  );
}
