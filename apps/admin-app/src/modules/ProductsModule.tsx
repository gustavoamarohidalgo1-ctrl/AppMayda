import type { Dispatch, SetStateAction } from 'react';
import { Alert, FlatList, Pressable, Text, View } from 'react-native';
import { AlertTriangle, Boxes, CircleDollarSign, ClipboardList, Eye, EyeOff, PackagePlus, TrendingDown, TrendingUp } from 'lucide-react-native';

import { AdminMetricGrid } from '@appmayda/shared/admin';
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
import type { AdvancedInventoryReport, CatalogQualityReport, CompetitivePricingReport, InventoryBatchExpiryReport, InventoryBatchLine, InventoryReconciliationLine, InventoryReconciliationSummary, OptimalAssortmentReport, PricingGuardReport, ProductCategoryProfitabilityReport, RemoteProductSnapshot, SalesCatalogHealthReport } from '@appmayda/shared/admin';
import type { PaginationResult } from '@appmayda/shared/admin';
import { formatCurrency } from '@appmayda/shared/admin';
import { EmptyAdminState } from '../components/common/AdminCommon';
import { InventoryAlert, InventoryReconciliationPanel, RestockPurchaseListPanel } from '../components/inventory';
import { OrderCommandPanel } from '../components/orders';
import { ProductAdminCard, ProductCsvPanel, ProductSortPanel } from '../components/products';
import { styles } from '../styles/adminStyles';

type StatusCounts = Record<OrderStatus, number>;
type CashCloseStats = { pendingCashTotal: number };

export type ProductsModuleProps = {
  adjustStock: (productId: string, delta: number, reason?: string) => void;
  advancedInventoryReport: AdvancedInventoryReport;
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
  catalogQualityReport: CatalogQualityReport;
  competitivePricingReport: CompetitivePricingReport;
  optimalAssortmentReport: OptimalAssortmentReport;
  productCategoryProfitabilityReport: ProductCategoryProfitabilityReport;
  salesCatalogHealthReport: SalesCatalogHealthReport;
  categoryFilterItems: Array<FilterChipRowItem<string>>;
  dashboardStats: DashboardStats;
  delayedOrders: unknown[];
  exportProductsCsv: () => void;
  filteredOrders: unknown[];
  filteredProducts: Product[];
  importProductsCsv: () => void;
  inventoryBatchExpiryReport: InventoryBatchExpiryReport;
  inventoryReconciliation: {
    lines: InventoryReconciliationLine[];
    summary: InventoryReconciliationSummary;
  };
  isReconcilingInventory: boolean;
  lowStockProducts: Product[];
  openProductModal: (product?: Product) => void;
  orders: AdminOrder[];
  paginatedProducts: PaginationResult<Product>;
  pricingGuardReport: PricingGuardReport;
  productCsvDraft: string;
  productFilter: ProductFilter;
  productFilterItems: Array<FilterChipRowItem<ProductFilter>>;
  products: Product[];
  productSearchTerm: string;
  productSort: ProductSort;
  refreshInventoryReconciliation: () => void;
  remoteProductSnapshots: RemoteProductSnapshot[];
  removeProduct: (productId: string) => void;
  restoreProduct: (productId: string) => void;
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

function AdminListSeparator() {
  return <View style={styles.adminListSeparator} />;
}

function AdvancedInventoryPanel({ report }: { report: AdvancedInventoryReport }) {
  const reservedLines = report.lines.filter((line) => line.reservedStock > 0).slice(0, 4);
  const slowRotationLines = report.lines.filter((line) => line.slowRotationRisk).slice(0, 4);
  const stockoutLines = report.lines.filter((line) => line.stockoutRisk !== 'healthy').slice(0, 4);
  const recentKardex = report.kardex.slice(0, 6);

  return (
    <View style={styles.analyticsPanel}>
      <View style={styles.analyticsHeader}>
        <View>
          <Text style={styles.controlKicker}>Inventario avanzado</Text>
          <Text style={styles.controlTitle}>Kardex y disponibilidad</Text>
        </View>
        <Boxes color="#0f172a" size={22} strokeWidth={2.5} />
      </View>

      <AdminMetricGrid
        items={[
          { icon: <Boxes color="#0f766e" size={20} />, label: 'Fisico', value: String(report.summary.physicalStock) },
          { icon: <ClipboardList color="#2563eb" size={20} />, label: 'Reservado', value: String(report.summary.reservedStock) },
          { icon: <PackagePlus color="#0f766e" size={20} />, label: 'Disponible', value: String(report.summary.availableStock) },
          { icon: <AlertTriangle color="#b42318" size={20} />, label: 'Riesgo', value: String(report.summary.stockAtRiskCount) },
          { icon: <AlertTriangle color="#b42318" size={20} />, label: 'Quiebre', value: String(report.summary.criticalStockoutCount) },
          { icon: <PackagePlus color="#0f766e" size={20} />, label: 'Compra', value: String(report.summary.recommendedPurchaseQuantity) },
          { icon: <ClipboardList color="#2563eb" size={20} />, label: 'Proveedor', value: String(report.summary.supplierSuggestionCount) },
          { icon: <AlertTriangle color="#b45309" size={20} />, label: 'Lento', value: String(report.summary.slowRotationCount) },
          {
            icon: <AlertTriangle color="#7c3aed" size={20} />,
            label: 'Merma',
            value: String(report.summary.wasteQuantity + report.summary.lossQuantity + report.summary.expirationQuantity),
          },
        ]}
      />

      {stockoutLines.length > 0 ? (
        <View style={styles.diagnosticsList} testID="admin-advanced-inventory-stockout">
          {stockoutLines.map((line) => (
            <View key={`stockout-${line.productId}`} style={styles.reportLine}>
              <View style={styles.reportCopy}>
                <Text numberOfLines={1} style={styles.reportName}>{line.productName}</Text>
                <Text style={styles.reportMeta}>
                  quiebre {line.predictedStockoutDays === null ? 'sin prediccion' : `${line.predictedStockoutDays} dias`} · sugerido +{line.recommendedPurchaseQuantity}
                </Text>
                <Text style={styles.reportMeta}>
                  proveedor {line.recommendedSupplierName ?? 'por definir'} · rotacion {Math.round(line.turnoverRate * 100)}%
                </Text>
              </View>
              <Text style={line.stockoutRisk === 'critical' ? styles.reportWarning : styles.reportProfit}>
                {line.stockoutRisk}
              </Text>
            </View>
          ))}
        </View>
      ) : null}

      {reservedLines.length > 0 ? (
        <View style={styles.diagnosticsList}>
          {reservedLines.map((line) => (
            <View key={`reserved-${line.productId}`} style={styles.reportLine}>
              <View style={styles.reportCopy}>
                <Text numberOfLines={1} style={styles.reportName}>{line.productName}</Text>
                <Text style={styles.reportMeta}>
                  reservado {line.reservedStock} · disponible {line.availableStock} · fisico {line.physicalStock}
                </Text>
              </View>
              <Text style={line.availableStock <= line.minStock ? styles.reportWarning : styles.reportProfit}>
                min. {line.minStock}
              </Text>
            </View>
          ))}
        </View>
      ) : null}

      {slowRotationLines.length > 0 ? (
        <View style={styles.alertRunbook}>
          {slowRotationLines.map((line) => (
            <Text key={`slow-${line.productId}`} style={styles.alertRunbookStep}>
              {line.productName}: {line.daysWithoutSale ?? 0} dias sin venta · stock {line.physicalStock}
            </Text>
          ))}
        </View>
      ) : null}

      {recentKardex.length > 0 ? (
        <View style={styles.diagnosticsList}>
          {recentKardex.map((line) => (
            <View key={line.id} style={styles.diagnosticsLine}>
              <View style={styles.diagnosticsCopy}>
                <Text numberOfLines={1} style={styles.diagnosticsEntity}>{line.productName}</Text>
                <Text style={styles.diagnosticsError}>{line.category} · {line.reason}</Text>
              </View>
              <Text style={line.quantity < 0 ? styles.reportWarning : styles.reportProfit}>
                {line.quantity > 0 ? `+${line.quantity}` : line.quantity}
              </Text>
            </View>
          ))}
        </View>
      ) : (
        <Text style={styles.emptyInlineText}>Sin movimientos recientes de kardex.</Text>
      )}
    </View>
  );
}

function PricingGuardPanel({ report }: { report: PricingGuardReport }) {
  const riskyLines = report.lines.filter((line) => line.status !== 'healthy').slice(0, 5);
  const formatPercent = (value: number) => `${Math.round(value * 100)}%`;
  const trendLabel: Record<(typeof report.lines)[number]['costTrend'], string> = {
    down: 'proveedor baja',
    flat: 'proveedor estable',
    missing: 'sin historial',
    up: 'proveedor sube',
  };

  return (
    <View style={styles.analyticsPanel}>
      <View style={styles.analyticsHeader}>
        <View>
          <Text style={styles.controlKicker}>Precios y margen</Text>
          <Text style={styles.controlTitle}>Motor de proteccion</Text>
        </View>
        <CircleDollarSign color="#0f172a" size={22} strokeWidth={2.5} />
      </View>

      <AdminMetricGrid
        items={[
          {
            icon: <CircleDollarSign color="#0f766e" size={20} />,
            label: 'Margen prom.',
            value: formatPercent(report.summary.averageMarginRate),
          },
          {
            icon: <AlertTriangle color={report.summary.blockedCount > 0 ? '#b42318' : '#0f766e'} size={20} />,
            label: 'Bloqueados',
            value: String(report.summary.blockedCount),
          },
          {
            icon: <AlertTriangle color="#b45309" size={20} />,
            label: 'Revision',
            value: String(report.summary.reviewCount),
          },
          {
            icon: <ClipboardList color="#2563eb" size={20} />,
            label: 'Sin costo',
            value: String(report.summary.missingCostCount),
          },
          {
            icon: <AlertTriangle color="#b42318" size={20} />,
            label: 'Perdida',
            value: String(report.summary.sellAtLossRiskCount),
          },
          {
            icon: <TrendingUp color="#7c3aed" size={20} />,
            label: 'Costo sube',
            value: String(report.summary.supplierCostUpCount),
          },
        ]}
      />

      {riskyLines.length > 0 ? (
        <View style={styles.diagnosticsList}>
          {riskyLines.map((line) => (
            <View key={`pricing-${line.productId}`} style={styles.reportLine}>
              <View style={styles.reportCopy}>
                <Text numberOfLines={1} style={styles.reportName}>{line.productName}</Text>
                <Text style={styles.reportMeta}>
                  precio {formatCurrency(line.unitPrice)} · costo {line.cost === undefined ? 'sin costo' : formatCurrency(line.cost)}
                </Text>
                <Text style={styles.reportMeta}>
                  {line.reasons[0] ?? 'Revisar margen'} · sugerido {formatCurrency(line.suggestedPrice)}
                </Text>
                <Text style={styles.reportMeta}>
                  {trendLabel[line.costTrend]}{line.historicalCost !== undefined ? ` · hist. ${formatCurrency(line.historicalCost)}` : ''}{line.lastSupplierName ? ` · ${line.lastSupplierName}` : ''} · desc. max {formatCurrency(line.maximumSafeDiscountAmount)}
                </Text>
              </View>
              <Text style={line.status === 'blocked' ? styles.reportWarning : styles.reportProfit}>
                {line.marginRate === null ? 's/c' : formatPercent(line.marginRate)}
              </Text>
            </View>
          ))}
        </View>
      ) : (
        <Text style={styles.emptyInlineText}>Todos los productos con costo tienen margen saludable.</Text>
      )}
    </View>
  );
}

function CompetitivePricingPanel({ report }: { report: CompetitivePricingReport }) {
  const actionLabel: Record<(typeof report.lines)[number]['action'], string> = {
    build_combo: 'combo',
    hold: 'mantener',
    lower: 'bajar',
    pause_promo: 'pausar',
    raise: 'subir',
  };
  const sourceLabel: Record<(typeof report.lines)[number]['observationSource'], string> = {
    manual: 'competencia',
    missing: 'sin dato',
    reference_price: 'referencia',
  };
  const formatPercent = (value: number | null) => (value === null ? 's/c' : `${Math.round(value * 100)}%`);

  return (
    <View style={styles.analyticsPanel} testID="admin-competitive-pricing-engine">
      <View style={styles.analyticsHeader}>
        <View>
          <Text style={styles.controlKicker}>Precios con competencia</Text>
          <Text style={styles.controlTitle}>Margen, stock y rotacion</Text>
        </View>
        <TrendingUp color="#0f172a" size={22} strokeWidth={2.5} />
      </View>

      <AdminMetricGrid
        items={[
          { icon: <TrendingDown color="#2563eb" size={20} />, label: 'Bajar', value: String(report.summary.lowerCount) },
          { icon: <TrendingUp color="#0f766e" size={20} />, label: 'Subir', value: String(report.summary.raiseCount) },
          { icon: <PackagePlus color="#7c3aed" size={20} />, label: 'Combo', value: String(report.summary.buildComboCount) },
          { icon: <AlertTriangle color="#b42318" size={20} />, label: 'Pausar', value: String(report.summary.pausePromoCount) },
          { icon: <ClipboardList color="#64748b" size={20} />, label: 'Sin dato', value: String(report.summary.missingObservationCount) },
          { icon: <CircleDollarSign color="#b45309" size={20} />, label: 'Brecha', value: formatPercent(report.summary.averagePriceGapRate) },
        ]}
      />

      {report.lines.length > 0 ? (
        <View style={styles.diagnosticsList}>
          {report.lines.slice(0, 6).map((line) => (
            <View key={`competitive-${line.productId}`} style={styles.reportLine}>
              <View style={styles.reportCopy}>
                <Text numberOfLines={1} style={styles.reportName}>{line.productName}</Text>
                <Text style={styles.reportMeta}>
                  precio {formatCurrency(line.price)} · comp. {line.competitorLowestPrice === null ? 's/d' : formatCurrency(line.competitorLowestPrice)} · {sourceLabel[line.observationSource]}
                </Text>
                <Text style={styles.reportMeta}>
                  margen {formatPercent(line.marginRate)} · brecha {formatPercent(line.priceGapRate)} · stock {line.stock} · rot. {line.rotation}
                </Text>
                <Text style={styles.reportMeta}>
                  {line.detail} · sugerido {formatCurrency(line.suggestedPrice)}
                </Text>
              </View>
              <Text style={line.risk === 'high' ? styles.reportWarning : styles.reportProfit}>
                {actionLabel[line.action]}
              </Text>
            </View>
          ))}
        </View>
      ) : (
        <Text style={styles.emptyInlineText}>No hay productos activos para comparar precios de competencia.</Text>
      )}
    </View>
  );
}

function CatalogQualityPanel({ report }: { report: CatalogQualityReport }) {
  const issueLines = report.lines.slice(0, 6);

  return (
    <View style={styles.analyticsPanel}>
      <View style={styles.analyticsHeader}>
        <View>
          <Text style={styles.controlKicker}>Catalogo maestro</Text>
          <Text style={styles.controlTitle}>Calidad de datos</Text>
        </View>
        <ClipboardList color={report.summary.highSeverityCount > 0 ? '#b42318' : '#0f766e'} size={22} strokeWidth={2.5} />
      </View>

      <AdminMetricGrid
        items={[
          { icon: <AlertTriangle color="#b42318" size={20} />, label: 'Altas', value: String(report.summary.highSeverityCount) },
          { icon: <ClipboardList color="#2563eb" size={20} />, label: 'Duplicados', value: String(report.summary.duplicateCount) },
          { icon: <CircleDollarSign color="#b45309" size={20} />, label: 'Sin costo', value: String(report.summary.missingCostCount) },
          { icon: <PackagePlus color="#7c3aed" size={20} />, label: 'Sin prov.', value: String(report.summary.supplierMissingCount) },
          { icon: <EyeOff color="#b42318" size={20} />, label: 'Imagen', value: String(report.summary.brokenImageCount) },
          { icon: <TrendingUp color="#64748b" size={20} />, label: 'Sin rot.', value: String(report.summary.noRotationCount) },
        ]}
      />

      {issueLines.length > 0 ? (
        <View style={styles.diagnosticsList} testID="admin-catalog-quality-center">
          {issueLines.map((line) => (
            <View key={`catalog-quality-${line.productId}-${line.issueType}`} style={styles.reportLine}>
              <View style={styles.reportCopy}>
                <Text numberOfLines={1} style={styles.reportName}>{line.productName}</Text>
                <Text style={styles.reportMeta}>{line.detail}</Text>
                <Text style={styles.reportMeta}>{line.recommendation}</Text>
              </View>
              <Text style={line.severity === 'high' ? styles.reportWarning : styles.reportRevenue}>
                {line.issueType.replace(/_/g, ' ')}
              </Text>
            </View>
          ))}
        </View>
      ) : (
        <Text style={styles.emptyInlineText}>Catalogo sin alertas de calidad de datos.</Text>
      )}
    </View>
  );
}

function SalesCatalogHealthPanel({ report }: { report: SalesCatalogHealthReport }) {
  const issueLabel: Record<(typeof report.lines)[number]['issueType'], string> = {
    active_no_stock: 'sin stock',
    category_not_converting: 'categoria',
    combo_unavailable: 'combo',
    hidden_high_demand: 'oculto',
    high_margin_bad_presentation: 'foto/texto',
    promo_without_stock: 'promo',
    slow_cash_tied: 'caja lenta',
  };

  return (
    <View style={styles.analyticsPanel} testID="admin-sales-catalog-health">
      <View style={styles.analyticsHeader}>
        <View>
          <Text style={styles.controlKicker}>Salud comercial</Text>
          <Text style={styles.controlTitle}>Vendibilidad del catalogo</Text>
        </View>
        <TrendingUp color={report.summary.blockedSellabilityCount > 0 ? '#b42318' : '#0f766e'} size={22} strokeWidth={2.5} />
      </View>

      <AdminMetricGrid
        items={[
          { icon: <TrendingUp color="#0f766e" size={20} />, label: 'Score', value: String(report.summary.sellableScore) },
          { icon: <AlertTriangle color="#b42318" size={20} />, label: 'Bloq.', value: String(report.summary.blockedSellabilityCount) },
          { icon: <PackagePlus color="#2563eb" size={20} />, label: 'Sin stock', value: String(report.summary.noStockCount) },
          { icon: <EyeOff color="#7c3aed" size={20} />, label: 'Ocultos', value: String(report.summary.hiddenDemandCount) },
          { icon: <CircleDollarSign color="#b45309" size={20} />, label: 'Caja', value: formatCurrency(report.summary.cashTiedAmount) },
          { icon: <ClipboardList color="#64748b" size={20} />, label: 'Combos', value: String(report.summary.comboRiskCount) },
        ]}
      />

      {report.lines.length > 0 ? (
        <View style={styles.diagnosticsList}>
          {report.lines.slice(0, 7).map((line) => (
            <View key={`${line.issueType}-${line.productId ?? line.productName}`} style={styles.reportLine}>
              <View style={styles.reportCopy}>
                <Text numberOfLines={1} style={styles.reportName}>{line.productName}</Text>
                <Text style={styles.reportMeta}>{line.salesSignal}</Text>
                <Text style={styles.reportMeta}>{line.recommendation}</Text>
              </View>
              <Text style={line.severity === 'high' ? styles.reportWarning : styles.reportProfit}>
                {issueLabel[line.issueType]}
              </Text>
            </View>
          ))}
        </View>
      ) : (
        <Text style={styles.emptyInlineText}>Catalogo vendible: stock, margen, presentacion y promociones sin alertas comerciales.</Text>
      )}
    </View>
  );
}

function InventoryBatchExpiryPanel({
  canEditStock,
  canEditVisibility,
  onBlockSale,
  onMarkFastPromotion,
  onRegisterWaste,
  onReturnToSupplier,
  report,
}: {
  canEditStock: boolean;
  canEditVisibility: boolean;
  onBlockSale: (batch: InventoryBatchLine) => void;
  onMarkFastPromotion: (batch: InventoryBatchLine) => void;
  onRegisterWaste: (batch: InventoryBatchLine) => void;
  onReturnToSupplier: (batch: InventoryBatchLine) => void;
  report: InventoryBatchExpiryReport;
}) {
  const riskyBatches = report.batches
    .filter((batch) => batch.risk !== 'green')
    .slice(0, 6);
  const visibleBatches = riskyBatches.length > 0 ? riskyBatches : report.batches.slice(0, 6);

  return (
    <View style={styles.analyticsPanel} testID="admin-inventory-batch-expiry">
      <View style={styles.analyticsHeader}>
        <View>
          <Text style={styles.controlKicker}>Lotes y vencimientos</Text>
          <Text style={styles.controlTitle}>FEFO, bloqueo y caja en riesgo</Text>
        </View>
        <Boxes color={report.summary.expiredBlockedCount > 0 ? '#b42318' : '#0f766e'} size={22} strokeWidth={2.5} />
      </View>

      <AdminMetricGrid
        items={[
          { icon: <Boxes color="#2563eb" size={20} />, label: 'Lotes', value: String(report.summary.batchCount) },
          { icon: <AlertTriangle color="#b45309" size={20} />, label: 'Vencen', value: String(report.summary.expiringSoonCount) },
          { icon: <AlertTriangle color="#b42318" size={20} />, label: 'Bloq.', value: String(report.summary.expiredBlockedCount) },
          { icon: <ClipboardList color="#0f766e" size={20} />, label: 'FEFO', value: String(report.summary.fefoSellFirstCount) },
          { icon: <CircleDollarSign color="#7c3aed" size={20} />, label: 'Caja', value: formatCurrency(report.summary.cashAtRisk) },
          { icon: <PackagePlus color="#0f172a" size={20} />, label: 'Prov.', value: String(report.summary.supplierCount) },
        ]}
      />

      {visibleBatches.length > 0 ? (
        <View style={styles.diagnosticsList}>
          {visibleBatches.map((batch) => (
            <View key={batch.id} style={styles.reportLine}>
              <View style={styles.reportCopy}>
                <Text numberOfLines={1} style={styles.reportName}>
                  #{batch.fefoPriority} · {batch.productName}
                </Text>
                <Text style={styles.reportMeta}>
                  lote {batch.batchCode} · vence {batch.expirationDate} · quedan {batch.remainingQuantity}
                </Text>
                <Text style={styles.reportMeta}>
                  {batch.supplierName} · caja {formatCurrency(batch.cashTied)} · {batch.recommendation}
                </Text>
              </View>
              <View style={styles.reportAmounts}>
                <Text style={batch.risk === 'red' ? styles.reportWarning : styles.reportRevenue}>
                  {batch.status}
                </Text>
                <View style={styles.bulkActions}>
                  {canEditVisibility ? (
                    <Pressable style={styles.secondaryAction} onPress={() => onBlockSale(batch)}>
                      <EyeOff color="#0f172a" size={14} />
                      <Text style={styles.secondaryActionText}>Bloquear</Text>
                    </Pressable>
                  ) : null}
                  <Pressable style={styles.secondaryAction} onPress={() => onMarkFastPromotion(batch)}>
                    <TrendingUp color="#0f172a" size={14} />
                    <Text style={styles.secondaryActionText}>Promocion</Text>
                  </Pressable>
                  {canEditStock ? (
                    <>
                      <Pressable style={styles.secondaryAction} onPress={() => onRegisterWaste(batch)}>
                        <AlertTriangle color="#0f172a" size={14} />
                        <Text style={styles.secondaryActionText}>Merma</Text>
                      </Pressable>
                      <Pressable style={styles.secondaryAction} onPress={() => onReturnToSupplier(batch)}>
                        <PackagePlus color="#0f172a" size={14} />
                        <Text style={styles.secondaryActionText}>Devolver</Text>
                      </Pressable>
                    </>
                  ) : null}
                </View>
              </View>
            </View>
          ))}
        </View>
      ) : (
        <Text style={styles.emptyInlineText}>Sin lotes activos para controlar vencimientos.</Text>
      )}
    </View>
  );
}

function ProductCategoryProfitabilityPanel({ report }: { report: ProductCategoryProfitabilityReport }) {
  const actionLabel: Record<(typeof report.products)[number]['recommendation'], string> = {
    liquidate: 'liquidar',
    pause: 'pausar',
    push: 'empujar',
    raise_price: 'subir',
    watch: 'mirar',
  };
  const formatPercent = (value: number) => `${Math.round(value * 100)}%`;

  return (
    <View style={styles.analyticsPanel} testID="admin-product-category-profitability">
      <View style={styles.analyticsHeader}>
        <View>
          <Text style={styles.controlKicker}>Rentabilidad producto/categoria</Text>
          <Text style={styles.controlTitle}>Margen real y caja inmovilizada</Text>
        </View>
        <CircleDollarSign color={report.summary.lossProductCount > 0 ? '#b42318' : '#0f766e'} size={22} strokeWidth={2.5} />
      </View>

      <AdminMetricGrid
        items={[
          { icon: <CircleDollarSign color="#0f766e" size={20} />, label: 'Utilidad', value: formatCurrency(report.summary.totalNetProfit) },
          { icon: <TrendingUp color="#2563eb" size={20} />, label: 'Margen', value: formatPercent(report.summary.averageMarginRate) },
          { icon: <PackagePlus color="#b45309" size={20} />, label: 'Caja stock', value: formatCurrency(report.summary.stockCashTiedAmount) },
          { icon: <TrendingUp color="#0f766e" size={20} />, label: 'Empujar', value: String(report.summary.pushCount) },
          { icon: <TrendingUp color="#7c3aed" size={20} />, label: 'Subir', value: String(report.summary.raisePriceCount) },
          { icon: <AlertTriangle color="#b42318" size={20} />, label: 'Pausar', value: String(report.summary.pauseCount + report.summary.liquidateCount) },
        ]}
      />

      {report.products.length > 0 ? (
        <View style={styles.diagnosticsList}>
          {report.products.slice(0, 7).map((line) => (
            <View key={`product-profitability-${line.productId}`} style={styles.reportLine}>
              <View style={styles.reportCopy}>
                <Text numberOfLines={1} style={styles.reportName}>{line.productName}</Text>
                <Text style={styles.reportMeta}>
                  {line.categoryName} · venta {formatCurrency(line.revenue)} · costo {formatCurrency(line.productCost)} · margen {formatPercent(line.marginRate)}
                </Text>
                <Text style={styles.reportMeta}>
                  desc. {formatCurrency(line.discountImpact)} · merma {formatCurrency(line.shrinkageImpact)} · postventa {formatCurrency(line.claimImpact)}
                </Text>
                <Text style={styles.reportMeta}>{line.recommendationDetail}</Text>
              </View>
              <View style={styles.reportAmounts}>
                <Text style={line.risk === 'red' ? styles.reportWarning : styles.reportRevenue}>
                  {actionLabel[line.recommendation]}
                </Text>
                <Text style={line.netProfit < 0 ? styles.reportWarning : styles.reportProfit}>
                  {formatCurrency(line.netProfit)}
                </Text>
              </View>
            </View>
          ))}
        </View>
      ) : (
        <Text style={styles.emptyInlineText}>Aun no hay productos para calcular rentabilidad.</Text>
      )}

      {report.categories.length > 0 ? (
        <View style={styles.alertRunbook}>
          {report.categories.slice(0, 4).map((category) => (
            <Text key={`category-profitability-${category.categoryId}`} style={styles.alertRunbookStep}>
              {category.categoryName}: utilidad {formatCurrency(category.netProfit)} · margen {formatPercent(category.marginRate)} · stock {formatCurrency(category.stockCashTied)}
            </Text>
          ))}
        </View>
      ) : null}
    </View>
  );
}

function OptimalAssortmentPanel({ report }: { report: OptimalAssortmentReport }) {
  const actionLabel: Record<(typeof report.lines)[number]['action'], string> = {
    exit: 'salir',
    grow: 'crecer',
    maintain: 'mantener',
    substitute: 'sustituir',
  };

  return (
    <View style={styles.analyticsPanel} testID="admin-optimal-assortment-engine">
      <View style={styles.analyticsHeader}>
        <View>
          <Text style={styles.controlKicker}>Surtido optimo</Text>
          <Text style={styles.controlTitle}>Mantener, crecer, sustituir o salir</Text>
        </View>
        <Boxes color={report.summary.exitCount > 0 ? '#b42318' : '#0f766e'} size={22} strokeWidth={2.5} />
      </View>

      <AdminMetricGrid
        items={[
          { icon: <TrendingUp color="#0f766e" size={20} />, label: 'Score', value: String(report.summary.averageScore) },
          { icon: <TrendingUp color="#0f766e" size={20} />, label: 'Crecer', value: String(report.summary.growCount) },
          { icon: <PackagePlus color="#2563eb" size={20} />, label: 'Mantener', value: String(report.summary.maintainCount) },
          { icon: <ClipboardList color="#7c3aed" size={20} />, label: 'Sustituir', value: String(report.summary.substituteCount) },
          { icon: <AlertTriangle color="#b42318" size={20} />, label: 'Salir', value: String(report.summary.exitCount) },
          { icon: <Boxes color="#64748b" size={20} />, label: 'Productos', value: String(report.summary.productCount) },
        ]}
      />

      {report.lines.length > 0 ? (
        <View style={styles.diagnosticsList}>
          {report.lines.slice(0, 7).map((line) => (
            <View key={`assortment-${line.productId}`} style={styles.reportLine}>
              <View style={styles.reportCopy}>
                <Text numberOfLines={1} style={styles.reportName}>{line.productName}</Text>
                <Text style={styles.reportMeta}>
                  {line.categoryName} · score {line.score} · demanda {line.demandSignal} · vendidos {line.unitsSold}
                </Text>
                <Text style={styles.reportMeta}>
                  caja {formatCurrency(line.stockCashTied)} · proveedor {line.supplierRisk} · reclamos {formatCurrency(line.claimImpact)}
                </Text>
                <Text style={styles.reportMeta}>{line.actionDetail}</Text>
              </View>
              <Text style={line.action === 'exit' ? styles.reportWarning : styles.reportRevenue}>
                {actionLabel[line.action]}
              </Text>
            </View>
          ))}
        </View>
      ) : (
        <Text style={styles.emptyInlineText}>Aun no hay productos suficientes para optimizar surtido.</Text>
      )}
    </View>
  );
}

export function ProductsModule(props: ProductsModuleProps) {
  const {
    adjustStock,
    advancedInventoryReport,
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
    catalogQualityReport,
    competitivePricingReport,
    optimalAssortmentReport,
    categoryFilterItems,
    dashboardStats,
    delayedOrders,
    exportProductsCsv,
    filteredOrders,
    filteredProducts,
    importProductsCsv,
    inventoryBatchExpiryReport,
    inventoryReconciliation,
    isReconcilingInventory,
    lowStockProducts,
    openProductModal,
    orders,
    paginatedProducts,
    pricingGuardReport,
    productCategoryProfitabilityReport,
    productCsvDraft,
    productFilter,
    productFilterItems,
    products,
    productSearchTerm,
    productSort,
    refreshInventoryReconciliation,
    remoteProductSnapshots,
    removeProduct,
    restoreProduct,
    salesCatalogHealthReport,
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
  const getBatchProduct = (batch: InventoryBatchLine) => products.find((product) => product.id === batch.productId);
  const blockBatchSale = (batch: InventoryBatchLine) => {
    const product = getBatchProduct(batch);

    if (!product) {
      Alert.alert('Producto no encontrado', 'No se pudo ubicar el producto de este lote.');
      return;
    }

    if (!product.active) {
      Alert.alert('Venta ya bloqueada', `${product.name} ya esta pausado en catalogo.`);
      return;
    }

    Alert.alert(
      'Bloquear venta',
      `Se pausara ${product.name} por el lote ${batch.batchCode}.`,
      [
        { style: 'cancel', text: 'Cancelar' },
        { onPress: () => toggleProductActive(product.id), style: 'destructive', text: 'Bloquear' },
      ],
    );
  };
  const markBatchFastPromotion = (batch: InventoryBatchLine) => {
    const product = getBatchProduct(batch);

    setProductSearchTerm(batch.productName);
    setProductFilter('all');

    if (product) {
      openProductModal(product);
      return;
    }

    Alert.alert('Promocion rapida', 'El producto quedo filtrado para revisar precio, visibilidad o promocion.');
  };
  const registerBatchWaste = (batch: InventoryBatchLine) => {
    Alert.alert(
      'Registrar merma',
      `Se descontaran ${batch.remainingQuantity} unidad(es) de ${batch.productName} por vencimiento.`,
      [
        { style: 'cancel', text: 'Cancelar' },
        {
          onPress: () => adjustStock(batch.productId, -batch.remainingQuantity, `Merma por vencimiento lote ${batch.batchCode}`),
          style: 'destructive',
          text: 'Registrar',
        },
      ],
    );
  };
  const returnBatchToSupplier = (batch: InventoryBatchLine) => {
    Alert.alert(
      'Devolver a proveedor',
      `Se descontaran ${batch.remainingQuantity} unidad(es) de ${batch.productName} y quedara registrado como devolucion a ${batch.supplierName}.`,
      [
        { style: 'cancel', text: 'Cancelar' },
        {
          onPress: () => adjustStock(batch.productId, -batch.remainingQuantity, `Devolucion a proveedor ${batch.supplierName} lote ${batch.batchCode}`),
          style: 'destructive',
          text: 'Devolver',
        },
      ],
    );
  };

  if (!canManageCatalog) {
    return <EmptyAdminState title="Acceso limitado" text="Tu rol no puede gestionar productos." />;
  }

  return (
    <FlatList
      contentContainerStyle={styles.scrollContent}
      data={filteredProducts.length > 0 ? paginatedProducts.items : []}
      initialNumToRender={8}
      ItemSeparatorComponent={AdminListSeparator}
      keyExtractor={(product) => product.id}
      ListEmptyComponent={(
        <EmptyAdminState title="Sin productos" text="No hay productos que coincidan con la busqueda o filtro actual." />
      )}
      ListFooterComponent={(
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
      )}
      ListHeaderComponent={(
        <>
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

          <AdvancedInventoryPanel report={advancedInventoryReport} />

          <InventoryBatchExpiryPanel
            canEditStock={canEditProductStock}
            canEditVisibility={canEditProductVisibility}
            report={inventoryBatchExpiryReport}
            onBlockSale={blockBatchSale}
            onMarkFastPromotion={markBatchFastPromotion}
            onRegisterWaste={registerBatchWaste}
            onReturnToSupplier={returnBatchToSupplier}
          />

          <PricingGuardPanel report={pricingGuardReport} />

          <CompetitivePricingPanel report={competitivePricingReport} />

          <CatalogQualityPanel report={catalogQualityReport} />

          <SalesCatalogHealthPanel report={salesCatalogHealthReport} />

          <ProductCategoryProfitabilityPanel report={productCategoryProfitabilityReport} />

          <OptimalAssortmentPanel report={optimalAssortmentReport} />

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
        </>
      )}
      maxToRenderPerBatch={8}
      renderItem={({ item: product }) => (
        <ProductAdminCard
          canDelete={canDeleteProducts}
          canEditStock={canEditProductStock}
          canToggleActive={canEditProductVisibility}
          categoryName={adminCategories.find((category) => category.id === product.categoryId)?.name ?? 'Sin categoria'}
          product={product}
          selected={selectedProductIds.includes(product.id)}
          onDecrease={() => adjustStock(product.id, -1, 'Conteo fisico: ajuste negativo')}
          onEdit={() => openProductModal(product)}
          onIncrease={() => adjustStock(product.id, 1, 'Conteo fisico: ajuste positivo')}
          onRemove={() => removeProduct(product.id)}
          onRestore={() => restoreProduct(product.id)}
          onRestock={() => adjustStock(product.id, 10, 'Entrada rapida de mercaderia')}
          onOpenHistory={() => setSelectedProductHistoryId(product.id)}
          onToggleSelected={() => toggleProductSelection(product.id)}
          onToggleActive={() => toggleProductActive(product.id)}
        />
      )}
      showsVerticalScrollIndicator={false}
      updateCellsBatchingPeriod={40}
      windowSize={7}
    />
  );
}
