import type { AdminOrder } from '../services/adminOrderService';
import type { AdminTeamMember } from '../services/adminTeamService';
import type { CashClosure } from '../services/cashCloseService';
import type { Product } from '../types/shop';
import type { CustomerLoyaltyActionReport } from './customerLoyaltyEngine';
import type { CustomerProfitabilityReport } from './customerProfitability';
import type { InventoryBatchExpiryReport } from './inventoryBatchExpiry';
import type { LossShrinkageReport } from './lossShrinkage';
import type { OperationalTasksReport } from './operationalTasks';
import type { PaymentReconciliationReport } from './paymentReconciliation';
import type { PendingDecisionCenterReport } from './pendingDecisionCenter';
import type { PickPackDispatchReport, PreparationQualityReport } from './orderPreparationQuality';
import type { PricingGuardReport } from './pricingMargin';
import type { ProductCategoryProfitabilityReport } from './productCategoryProfitability';
import type { ProjectedCashFlowReport } from './projectedCashFlow';
import type { PromotionExperimentReport } from './promotionExperimentation';
import type { PurchaseEntry } from './purchasePlanning';
import type { SalesCatalogHealthReport } from './salesCatalogHealth';
import type { StaffPlanningReport } from './staffPlanning';
import type { StockoutPredictionReport } from './stockoutPrediction';
import type { Supplier360Report } from './supplier360';
import type { SupplierPayableReport } from './supplierAccountsPayable';

export type OwnerAdvancedTone = 'green' | 'red' | 'yellow';

export type SmartDayCloseLine = {
  action: string;
  detail: string;
  id: string;
  label: string;
  tone: OwnerAdvancedTone;
  value: string;
};

export type SmartDayCloseReport = {
  generatedAt: string;
  lines: SmartDayCloseLine[];
  recommendation: string;
  shouldClose: boolean;
  summary: {
    alertCount: number;
    cashDifference: number;
    paymentIssueCount: number;
    purchaseReceivedCount: number;
    unresolvedOrderCount: number;
  };
  tone: OwnerAdvancedTone;
};

export type TomorrowAgendaItem = {
  actionLabel: string;
  detail: string;
  id: string;
  ownerArea: 'cash' | 'customers' | 'delivery' | 'products' | 'purchases' | 'team';
  responsible?: string;
  title: string;
  tone: OwnerAdvancedTone;
};

export type TomorrowAgendaReport = {
  generatedAt: string;
  items: TomorrowAgendaItem[];
  summary: {
    customerContactCount: number;
    earlyRouteCount: number;
    paymentConciliationCount: number;
    promotionProductCount: number;
    responsibleCount: number;
    urgentPurchaseCount: number;
  };
};

export type ProductTrafficLightStatus =
  | 'block_sale'
  | 'healthy'
  | 'liquidate'
  | 'raise_price'
  | 'reduce_purchase'
  | 'restock_now'
  | 'sell_fast';

export type ProductTrafficLightLine = {
  actionLabel: string;
  detail: string;
  productId: string;
  productName: string;
  score: number;
  status: ProductTrafficLightStatus;
  tone: OwnerAdvancedTone;
};

export type ProductTrafficLightReport = {
  generatedAt: string;
  lines: ProductTrafficLightLine[];
  summary: Record<ProductTrafficLightStatus, number> & {
    productCount: number;
  };
};

export type TrappedCashKind =
  | 'expiring_batch'
  | 'low_margin'
  | 'slow_stock'
  | 'supplier_debt'
  | 'supplier_price';

export type TrappedCashLine = {
  action: string;
  amount: number;
  detail: string;
  id: string;
  kind: TrappedCashKind;
  label: string;
  tone: OwnerAdvancedTone;
};

export type TrappedCashMapReport = {
  generatedAt: string;
  lines: TrappedCashLine[];
  summary: {
    expiringBatchAmount: number;
    lowMarginAmount: number;
    slowStockAmount: number;
    supplierAmount: number;
    totalTrappedCash: number;
  };
};

export type DeceptiveProductLine = {
  claimImpact: number;
  detail: string;
  issue: string;
  marginRate: number;
  productId: string;
  productName: string;
  stockCashTied: number;
  tone: OwnerAdvancedTone;
  unitsSold: number;
};

export type DeceptiveProductsReport = {
  generatedAt: string;
  lines: DeceptiveProductLine[];
  summary: {
    claimRiskCount: number;
    lowMarginCount: number;
    productCount: number;
    stockCashRiskAmount: number;
  };
};

export type PromotionResultControlLine = {
  actionLabel: string;
  claimCount: number;
  detail: string;
  id: string;
  label: string;
  marginRate: number;
  recommendation: string;
  repeatRecommended: boolean;
  stockoutCount: number;
  testOrderCount: number;
  tone: OwnerAdvancedTone;
};

export type PromotionResultControlReport = {
  generatedAt: string;
  lines: PromotionResultControlLine[];
  summary: {
    claimCount: number;
    repeatCount: number;
    stopCount: number;
    testOrderCount: number;
    watchCount: number;
  };
};

export type WeeklyCashPredictionReport = {
  generatedAt: string;
  firstRiskDate?: string;
  headline: string;
  lines: ProjectedCashFlowReport['lines'];
  summary: {
    canCoverWeek: boolean;
    committedCashAmount: number;
    endingCash: number;
    minimumCash: number;
    riskDayCount: number;
    safetyCashBuffer: number;
  };
  tone: OwnerAdvancedTone;
};

export type TeamActionRankingLine = {
  claimCount: number;
  deliveredCount: number;
  delayedCount: number;
  email: string;
  preparedCount: number;
  recoveryActionCount: number;
  role: AdminTeamMember['role'];
  score: number;
  tone: OwnerAdvancedTone;
};

export type TeamActionRankingReport = {
  generatedAt: string;
  lines: TeamActionRankingLine[];
  summary: {
    delayedCount: number;
    deliveredCount: number;
    preparedCount: number;
    teamCount: number;
    topPerformerEmail?: string;
  };
};

export type VipCustomerLine = {
  actionLabel: string;
  favoriteProducts: string[];
  futureValueEstimate: number;
  lastSignal: string;
  marginRate: number;
  name: string;
  phone: string;
  recommendation: string;
  revenue: number;
  tone: OwnerAdvancedTone;
};

export type VipCustomerPanelReport = {
  generatedAt: string;
  lines: VipCustomerLine[];
  summary: {
    atRiskVipCount: number;
    customerCount: number;
    futureValueEstimate: number;
    totalRevenue: number;
  };
};

export type SupplierEarlyWarningLine = {
  actionLabel: string;
  debtAmount: number;
  detail: string;
  expiringBatchAmount: number;
  priceTrend: string;
  supplierName: string;
  tone: OwnerAdvancedTone;
};

export type SupplierEarlyWarningReport = {
  generatedAt: string;
  lines: SupplierEarlyWarningLine[];
  summary: {
    debtAmount: number;
    expiringBatchAmount: number;
    priceUpCount: number;
    redRiskCount: number;
    supplierCount: number;
  };
};

const roundMoney = (value: number) => Math.round(value * 100) / 100;

const toDateKey = (date: Date) => date.toISOString().slice(0, 10);

const isSameDay = (value: string | undefined, now: Date) => {
  const timestamp = Date.parse(value ?? '');

  return !Number.isNaN(timestamp) && toDateKey(new Date(timestamp)) === toDateKey(now);
};

const isOpenOrder = (order: AdminOrder) => !['cancelled', 'delivered'].includes(order.status);

const getToneFromCount = (red: boolean, yellow: boolean): OwnerAdvancedTone =>
  red ? 'red' : yellow ? 'yellow' : 'green';

export const buildSmartDayCloseReport = ({
  cashCloseStats,
  cashClosurePreview,
  dashboardStats,
  lossShrinkageReport,
  now = new Date(),
  operationalTasksReport,
  orders,
  paymentReconciliationReport,
  pendingDecisionCenterReport,
  purchases,
}: {
  cashCloseStats: {
    netExpectedTotal: number;
    paidTotal: number;
    pendingCashTotal: number;
  };
  cashClosurePreview: CashClosure;
  dashboardStats: {
    ordersToday: number;
    salesToday: number;
  };
  lossShrinkageReport: LossShrinkageReport;
  now?: Date;
  operationalTasksReport: OperationalTasksReport;
  orders: AdminOrder[];
  paymentReconciliationReport: PaymentReconciliationReport;
  pendingDecisionCenterReport: PendingDecisionCenterReport;
  purchases: PurchaseEntry[];
}): SmartDayCloseReport => {
  const cashDifference = roundMoney(cashClosurePreview.difference);
  const paymentIssueCount = paymentReconciliationReport.issueCount + paymentReconciliationReport.needsReviewCount;
  const unresolvedOrderCount = orders.filter(isOpenOrder).length;
  const purchaseReceivedCount = purchases.filter((purchase) =>
    purchase.status === 'received' && isSameDay(purchase.receivedAt ?? purchase.createdAt, now),
  ).length;
  const alertCount = operationalTasksReport.summary.openCount + pendingDecisionCenterReport.summary.highRiskCount;
  const lines: SmartDayCloseLine[] = [
    {
      action: Math.abs(cashDifference) > 0 ? 'Recontar y documentar motivo' : 'Cerrar caja',
      detail: `${dashboardStats.ordersToday} pedido(s), cobrado S/ ${cashCloseStats.paidTotal.toFixed(2)}, pendiente efectivo S/ ${cashCloseStats.pendingCashTotal.toFixed(2)}.`,
      id: 'close-sales-cash',
      label: 'Ventas y caja',
      tone: Math.abs(cashDifference) >= 20 ? 'red' : Math.abs(cashDifference) > 0 ? 'yellow' : 'green',
      value: `S/ ${dashboardStats.salesToday.toFixed(2)}`,
    },
    {
      action: paymentIssueCount > 0 ? 'Conciliar antes de cerrar' : 'Sin bloqueo',
      detail: `${paymentReconciliationReport.issueCount} alerta(s), ${paymentReconciliationReport.needsReviewCount} pago(s) en revision.`,
      id: 'close-payments',
      label: 'Pagos dudosos',
      tone: paymentIssueCount >= 3 ? 'red' : paymentIssueCount > 0 ? 'yellow' : 'green',
      value: String(paymentIssueCount),
    },
    {
      action: unresolvedOrderCount > 0 ? 'Resolver o dejar responsable' : 'Pedidos cerrados',
      detail: `${unresolvedOrderCount} pedido(s) sin entregar o cancelar.`,
      id: 'close-orders',
      label: 'Sin entregar',
      tone: unresolvedOrderCount >= 5 ? 'red' : unresolvedOrderCount > 0 ? 'yellow' : 'green',
      value: String(unresolvedOrderCount),
    },
    {
      action: lossShrinkageReport.summary.totalLossAmount > 0 ? 'Registrar merma/causa' : 'Sin merma relevante',
      detail: `Perdida estimada S/ ${lossShrinkageReport.summary.totalLossAmount.toFixed(2)}.`,
      id: 'close-loss',
      label: 'Mermas',
      tone: lossShrinkageReport.summary.totalLossAmount >= 50 ? 'red' : lossShrinkageReport.summary.totalLossAmount > 0 ? 'yellow' : 'green',
      value: `S/ ${lossShrinkageReport.summary.totalLossAmount.toFixed(2)}`,
    },
    {
      action: purchaseReceivedCount > 0 ? 'Validar costo/lote' : 'Sin recepciones',
      detail: `${purchaseReceivedCount} compra(s) recibidas hoy.`,
      id: 'close-purchases',
      label: 'Compras recibidas',
      tone: purchaseReceivedCount > 0 ? 'yellow' : 'green',
      value: String(purchaseReceivedCount),
    },
    {
      action: alertCount > 0 ? 'Asignar antes de cerrar' : 'Cerrar sin pendientes',
      detail: `${operationalTasksReport.summary.openCount} tarea(s) y ${pendingDecisionCenterReport.summary.highRiskCount} decision(es) rojas.`,
      id: 'close-alerts',
      label: 'Alertas pendientes',
      tone: pendingDecisionCenterReport.summary.highRiskCount > 0 ? 'red' : alertCount > 0 ? 'yellow' : 'green',
      value: String(alertCount),
    },
  ];
  const hasRed = lines.some((line) => line.tone === 'red');
  const hasYellow = lines.some((line) => line.tone === 'yellow');
  const shouldClose = !hasRed && paymentIssueCount === 0 && Math.abs(cashDifference) < 0.01 && unresolvedOrderCount === 0;

  return {
    generatedAt: now.toISOString(),
    lines,
    recommendation: shouldClose
      ? 'Conviene cerrar: no hay bloqueos operativos abiertos.'
      : hasRed
        ? 'No cierres todavia: resuelve primero los puntos rojos.'
        : 'Puedes cerrar solo si dejas responsables y notas para los pendientes amarillos.',
    shouldClose,
    summary: {
      alertCount,
      cashDifference,
      paymentIssueCount,
      purchaseReceivedCount,
      unresolvedOrderCount,
    },
    tone: getToneFromCount(hasRed, hasYellow),
  };
};

export const buildTomorrowAgendaReport = ({
  customerLoyaltyActionReport,
  now = new Date(),
  operationalTasksReport,
  ownerReplenishmentReport,
  paymentReconciliationReport,
  pickPackDispatchReport,
  productTrafficLightReport,
  staffPlanningReport,
  stockoutPredictionReport,
}: {
  customerLoyaltyActionReport: CustomerLoyaltyActionReport;
  now?: Date;
  operationalTasksReport: OperationalTasksReport;
  ownerReplenishmentReport: { decisions: Array<{ cashCommitment: number; productName: string; status: string; suggestedQuantity: number }> };
  paymentReconciliationReport: PaymentReconciliationReport;
  pickPackDispatchReport: PickPackDispatchReport;
  productTrafficLightReport: ProductTrafficLightReport;
  staffPlanningReport: StaffPlanningReport;
  stockoutPredictionReport: StockoutPredictionReport;
}): TomorrowAgendaReport => {
  const items: TomorrowAgendaItem[] = [];
  const urgentPurchase = ownerReplenishmentReport.decisions.find((decision) => decision.status !== 'blocked') ??
    stockoutPredictionReport.lines[0];
  const customerAction = customerLoyaltyActionReport.actions[0];
  const promoteProducts = productTrafficLightReport.lines.filter((line) => line.status === 'sell_fast' || line.status === 'liquidate');
  const earlyRoutes = pickPackDispatchReport.queues.dispatch.slice(0, 3);
  const responsibleTask = operationalTasksReport.tasks.find((task) => task.assignedTo);
  const peakSlot = staffPlanningReport.slots.find((slot) => slot.timeRange === staffPlanningReport.summary.peakTimeRange) ?? staffPlanningReport.slots[0];

  if (urgentPurchase) {
    const productName = urgentPurchase.productName;
    const quantity = 'suggestedQuantity' in urgentPurchase ? urgentPurchase.suggestedQuantity : urgentPurchase.recommendedPurchaseQuantity;

    items.push({
      actionLabel: 'Preparar compra',
      detail: `${productName}: sugerido ${quantity} unidad(es).`,
      id: 'tomorrow-purchase',
      ownerArea: 'purchases',
      title: 'Compra urgente',
      tone: 'red',
    });
  }

  if (customerAction) {
    items.push({
      actionLabel: 'Contactar',
      detail: `${customerAction.name}: ${customerAction.detail}`,
      id: 'tomorrow-customer',
      ownerArea: 'customers',
      title: 'Cliente a contactar',
      tone: customerAction.priority >= 90 ? 'red' : 'yellow',
    });
  }

  if (promoteProducts.length > 0) {
    items.push({
      actionLabel: 'Armar promo',
      detail: promoteProducts.slice(0, 3).map((line) => line.productName).join(', '),
      id: 'tomorrow-promotion-products',
      ownerArea: 'products',
      title: 'Producto para promocionar',
      tone: promoteProducts.some((line) => line.status === 'liquidate') ? 'red' : 'yellow',
    });
  }

  if (paymentReconciliationReport.issueCount + paymentReconciliationReport.needsReviewCount > 0) {
    items.push({
      actionLabel: 'Conciliar',
      detail: `${paymentReconciliationReport.issueCount} alerta(s), ${paymentReconciliationReport.needsReviewCount} en revision.`,
      id: 'tomorrow-payments',
      ownerArea: 'cash',
      title: 'Pagos a conciliar',
      tone: paymentReconciliationReport.issues.some((issue) => issue.severity === 'high') ? 'red' : 'yellow',
    });
  }

  if (earlyRoutes.length > 0) {
    items.push({
      actionLabel: 'Ordenar ruta',
      detail: `${earlyRoutes.length} pedido(s) listos para ruta temprana.`,
      id: 'tomorrow-routes',
      ownerArea: 'delivery',
      responsible: earlyRoutes[0]?.responsible,
      title: 'Rutas tempranas',
      tone: earlyRoutes.some((line) => line.isOverdue) ? 'red' : 'yellow',
    });
  }

  if (responsibleTask || peakSlot) {
    items.push({
      actionLabel: 'Asignar equipo',
      detail: responsibleTask
        ? `${responsibleTask.assignedTo}: ${responsibleTask.title}`
        : `${peakSlot.timeRange}: ${peakSlot.expectedOrders} pedidos esperados.`,
      id: 'tomorrow-team',
      ownerArea: 'team',
      responsible: responsibleTask?.assignedTo,
      title: 'Tareas por responsable',
      tone: responsibleTask?.priority === 'critical' || peakSlot.risk === 'red' ? 'red' : 'yellow',
    });
  }

  return {
    generatedAt: now.toISOString(),
    items,
    summary: {
      customerContactCount: customerLoyaltyActionReport.summary.totalActions,
      earlyRouteCount: earlyRoutes.length,
      paymentConciliationCount: paymentReconciliationReport.issueCount + paymentReconciliationReport.needsReviewCount,
      promotionProductCount: promoteProducts.length,
      responsibleCount: new Set(operationalTasksReport.tasks.map((task) => task.assignedTo).filter(Boolean)).size,
      urgentPurchaseCount: ownerReplenishmentReport.decisions.filter((decision) => decision.status !== 'blocked').length,
    },
  };
};

export const buildProductTrafficLightReport = ({
  inventoryBatchExpiryReport,
  productCategoryProfitabilityReport,
  products,
  pricingGuardReport,
  salesCatalogHealthReport,
  stockoutPredictionReport,
}: {
  inventoryBatchExpiryReport: InventoryBatchExpiryReport;
  productCategoryProfitabilityReport: ProductCategoryProfitabilityReport;
  products: Product[];
  pricingGuardReport: PricingGuardReport;
  salesCatalogHealthReport: SalesCatalogHealthReport;
  stockoutPredictionReport: StockoutPredictionReport;
}): ProductTrafficLightReport => {
  const pricingByProduct = new Map(pricingGuardReport.lines.map((line) => [line.productId, line]));
  const stockoutByProduct = new Map(stockoutPredictionReport.lines.map((line) => [line.productId, line]));
  const blockedBatchProducts = new Set(inventoryBatchExpiryReport.batches.filter((batch) => batch.status === 'blocked').map((batch) => batch.productId));
  const sellFirstProducts = new Set(inventoryBatchExpiryReport.batches.filter((batch) => batch.status === 'sell_first').map((batch) => batch.productId));
  const slowCashProducts = new Set(salesCatalogHealthReport.lines.filter((line) => line.issueType === 'slow_cash_tied').map((line) => line.productId).filter(Boolean));
  const profitabilityByProduct = new Map(productCategoryProfitabilityReport.products.map((line) => [line.productId, line]));
  const lines = products.map<ProductTrafficLightLine>((product) => {
    const profitability = profitabilityByProduct.get(product.id);
    const pricing = pricingByProduct.get(product.id);
    const stockout = stockoutByProduct.get(product.id);
    let status: ProductTrafficLightStatus = 'healthy';
    let detail = 'Producto sano: mantener precio, stock y rotacion.';
    let actionLabel = 'Mantener';
    let score = 100;

    if (blockedBatchProducts.has(product.id)) {
      status = 'block_sale';
      detail = 'Tiene lote vencido o bloqueado; retirar de venta y registrar merma/devolucion.';
      actionLabel = 'Bloquear venta';
      score = 10;
    } else if (stockout?.risk === 'critical' || product.stock <= 0) {
      status = 'restock_now';
      detail = stockout?.detail ?? 'Stock agotado o por debajo del minimo.';
      actionLabel = 'Reponer urgente';
      score = 20;
    } else if (profitability?.recommendation === 'liquidate') {
      status = 'liquidate';
      detail = profitability.recommendationDetail;
      actionLabel = 'Liquidar';
      score = 25;
    } else if (pricing?.status === 'blocked' || profitability?.recommendation === 'raise_price') {
      status = 'raise_price';
      detail = pricing?.reasons[0] ?? profitability?.recommendationDetail ?? 'Margen bajo: revisar precio.';
      actionLabel = 'Subir precio';
      score = 45;
    } else if (sellFirstProducts.has(product.id) || slowCashProducts.has(product.id)) {
      status = 'sell_fast';
      detail = sellFirstProducts.has(product.id) ? 'Lote FEFO por vencer: vender primero.' : 'Caja inmovilizada por baja rotacion.';
      actionLabel = 'Vender rapido';
      score = 55;
    } else if (profitability?.purchaseCostTrend === 'up' && (profitability.stockCashTied ?? 0) >= 80) {
      status = 'reduce_purchase';
      detail = 'Costo de compra sube y ya hay caja en stock; reducir compra hasta rotar.';
      actionLabel = 'Bajar compra';
      score = 65;
    }

    const tone: OwnerAdvancedTone =
      status === 'block_sale' || status === 'restock_now' || status === 'liquidate'
        ? 'red'
        : status === 'healthy'
          ? 'green'
          : 'yellow';

    return {
      actionLabel,
      detail,
      productId: product.id,
      productName: product.name,
      score,
      status,
      tone,
    };
  }).sort((first, second) => first.score - second.score || first.productName.localeCompare(second.productName));
  const countStatus = (status: ProductTrafficLightStatus) => lines.filter((line) => line.status === status).length;

  return {
    generatedAt: new Date().toISOString(),
    lines,
    summary: {
      block_sale: countStatus('block_sale'),
      healthy: countStatus('healthy'),
      liquidate: countStatus('liquidate'),
      productCount: lines.length,
      raise_price: countStatus('raise_price'),
      reduce_purchase: countStatus('reduce_purchase'),
      restock_now: countStatus('restock_now'),
      sell_fast: countStatus('sell_fast'),
    },
  };
};

export const buildTrappedCashMapReport = ({
  inventoryBatchExpiryReport,
  productCategoryProfitabilityReport,
  pricingGuardReport,
  salesCatalogHealthReport,
  supplier360Report,
}: {
  inventoryBatchExpiryReport: InventoryBatchExpiryReport;
  productCategoryProfitabilityReport: ProductCategoryProfitabilityReport;
  pricingGuardReport: PricingGuardReport;
  salesCatalogHealthReport: SalesCatalogHealthReport;
  supplier360Report: Supplier360Report;
}): TrappedCashMapReport => {
  const lines: TrappedCashLine[] = [];

  productCategoryProfitabilityReport.products
    .filter((line) => line.stockCashTied > 0 && (line.unitsSold <= 0 || line.recommendation === 'liquidate'))
    .slice(0, 10)
    .forEach((line) => {
      lines.push({
        action: 'Liquidar o mover stock',
        amount: line.stockCashTied,
        detail: `${line.unitsSold} und. vendidas, margen ${Math.round(line.marginRate * 100)}%.`,
        id: `trapped-slow-${line.productId}`,
        kind: 'slow_stock',
        label: line.productName,
        tone: line.stockCashTied >= 100 ? 'red' : 'yellow',
      });
    });

  inventoryBatchExpiryReport.batches
    .filter((batch) => batch.status === 'blocked' || batch.status === 'sell_first')
    .slice(0, 10)
    .forEach((batch) => {
      lines.push({
        action: batch.status === 'blocked' ? 'Registrar merma/devolucion' : 'Vender primero',
        amount: batch.cashTied,
        detail: `${batch.batchCode}: vence ${batch.expirationDate}, quedan ${batch.remainingQuantity}.`,
        id: `trapped-batch-${batch.id}`,
        kind: 'expiring_batch',
        label: batch.productName,
        tone: batch.status === 'blocked' ? 'red' : 'yellow',
      });
    });

  pricingGuardReport.lines
    .filter((line) => line.status === 'blocked')
    .slice(0, 8)
    .forEach((line) => {
      lines.push({
        action: 'Corregir precio',
        amount: line.maximumSafeDiscountAmount,
        detail: line.reasons[0] ?? 'Margen bajo.',
        id: `trapped-margin-${line.productId}`,
        kind: 'low_margin',
        label: line.productName,
        tone: 'red',
      });
    });

  salesCatalogHealthReport.lines
    .filter((line) => line.issueType === 'slow_cash_tied')
    .slice(0, 8)
    .forEach((line) => {
      lines.push({
        action: 'Activar salida comercial',
        amount: line.cashTiedAmount,
        detail: line.salesSignal,
        id: `trapped-catalog-${line.productId ?? line.productName}`,
        kind: 'slow_stock',
        label: line.productName,
        tone: 'yellow',
      });
    });

  supplier360Report.suppliers
    .filter((supplier) => supplier.debtAmount > 0 || supplier.priceTrend === 'up')
    .slice(0, 8)
    .forEach((supplier) => {
      lines.push({
        action: supplier.priceTrend === 'up' ? 'Renegociar costo' : 'Ordenar pago',
        amount: supplier.debtAmount,
        detail: `${supplier.purchaseCount} compra(s), tendencia ${supplier.priceTrend}, deuda S/ ${supplier.debtAmount.toFixed(2)}.`,
        id: `trapped-supplier-${supplier.supplierName}`,
        kind: supplier.priceTrend === 'up' ? 'supplier_price' : 'supplier_debt',
        label: supplier.supplierName,
        tone: supplier.risk === 'red' ? 'red' : 'yellow',
      });
    });

  const sortedLines = lines.sort((first, second) => second.amount - first.amount || first.label.localeCompare(second.label));
  const sumKind = (kind: TrappedCashKind | TrappedCashKind[]) => {
    const kinds = Array.isArray(kind) ? kind : [kind];

    return roundMoney(sortedLines.filter((line) => kinds.includes(line.kind)).reduce((total, line) => total + line.amount, 0));
  };

  return {
    generatedAt: new Date().toISOString(),
    lines: sortedLines,
    summary: {
      expiringBatchAmount: sumKind('expiring_batch'),
      lowMarginAmount: sumKind('low_margin'),
      slowStockAmount: sumKind('slow_stock'),
      supplierAmount: sumKind(['supplier_debt', 'supplier_price']),
      totalTrappedCash: roundMoney(sortedLines.reduce((total, line) => total + line.amount, 0)),
    },
  };
};

export const buildDeceptiveProductsReport = ({
  inventoryBatchExpiryReport,
  productCategoryProfitabilityReport,
}: {
  inventoryBatchExpiryReport: InventoryBatchExpiryReport;
  productCategoryProfitabilityReport: ProductCategoryProfitabilityReport;
}): DeceptiveProductsReport => {
  const expiryRiskByProduct = new Set(inventoryBatchExpiryReport.batches.filter((batch) => batch.risk !== 'green').map((batch) => batch.productId));
  const lines = productCategoryProfitabilityReport.products
    .filter((line) =>
      line.unitsSold >= 2 &&
      (
        line.marginRate < 0.18 ||
        line.claimImpact > 0 ||
        line.shrinkageImpact > 0 ||
        expiryRiskByProduct.has(line.productId) ||
        line.stockCashTied > Math.max(80, line.revenue * 0.6)
      ),
    )
    .map<DeceptiveProductLine>((line) => {
      const issue =
        line.marginRate < 0.18
          ? 'Vende, pero deja poco margen real.'
          : line.claimImpact > 0
            ? 'Vende, pero trae reclamos o compensaciones.'
            : expiryRiskByProduct.has(line.productId)
              ? 'Vende, pero tiene vencimiento que puede comer margen.'
              : 'Vende, pero consume demasiada caja en stock.';

      return {
        claimImpact: line.claimImpact,
        detail: `${line.unitsSold} und. · margen ${Math.round(line.marginRate * 100)}% · caja ${line.stockCashTied.toFixed(2)}.`,
        issue,
        marginRate: line.marginRate,
        productId: line.productId,
        productName: line.productName,
        stockCashTied: line.stockCashTied,
        tone: line.marginRate < 0.12 || line.claimImpact >= line.revenue * 0.08 ? 'red' : 'yellow',
        unitsSold: line.unitsSold,
      };
    })
    .sort((first, second) => second.unitsSold - first.unitsSold || first.marginRate - second.marginRate);

  return {
    generatedAt: new Date().toISOString(),
    lines,
    summary: {
      claimRiskCount: lines.filter((line) => line.claimImpact > 0).length,
      lowMarginCount: lines.filter((line) => line.marginRate < 0.18).length,
      productCount: lines.length,
      stockCashRiskAmount: roundMoney(lines.reduce((total, line) => total + line.stockCashTied, 0)),
    },
  };
};

export const buildPromotionResultControlReport = ({
  promotionExperimentReport,
}: {
  promotionExperimentReport: PromotionExperimentReport;
}): PromotionResultControlReport => {
  const lines = promotionExperimentReport.lines.map<PromotionResultControlLine>((line) => ({
    actionLabel: line.status === 'scale' ? 'Repetir' : line.status === 'stop' ? 'Detener' : 'Observar',
    claimCount: line.claimCount,
    detail: `${line.testOrderCount} pedidos test, margen ${Math.round(line.testMarginRate * 100)}%, recompra ${Math.round(line.testRepurchaseRate * 100)}%.`,
    id: `promotion-result-${line.id}`,
    label: line.label,
    marginRate: line.testMarginRate,
    recommendation: line.recommendation,
    repeatRecommended: line.status === 'scale',
    stockoutCount: line.stockoutCount,
    testOrderCount: line.testOrderCount,
    tone: line.status === 'stop' ? 'red' : line.status === 'watch' ? 'yellow' : 'green',
  }));

  return {
    generatedAt: promotionExperimentReport.generatedAt,
    lines,
    summary: {
      claimCount: promotionExperimentReport.summary.claimCount,
      repeatCount: lines.filter((line) => line.repeatRecommended).length,
      stopCount: promotionExperimentReport.summary.stopCount,
      testOrderCount: promotionExperimentReport.summary.testOrderCount,
      watchCount: promotionExperimentReport.summary.watchCount,
    },
  };
};

export const buildWeeklyCashPredictionReport = ({
  projectedCashFlowReport,
}: {
  projectedCashFlowReport: ProjectedCashFlowReport;
}): WeeklyCashPredictionReport => {
  const riskLines = projectedCashFlowReport.lines.filter((line) => line.risk !== 'green');
  const canCoverWeek = riskLines.every((line) => line.risk !== 'red') &&
    projectedCashFlowReport.summary.minimumCash >= projectedCashFlowReport.summary.safetyCashBuffer;
  const tone: OwnerAdvancedTone = riskLines.some((line) => line.risk === 'red')
    ? 'red'
    : riskLines.length > 0
      ? 'yellow'
      : 'green';

  return {
    generatedAt: projectedCashFlowReport.generatedAt,
    firstRiskDate: riskLines[0]?.dateKey,
    headline: canCoverWeek
      ? 'La caja alcanza para la semana con el plan actual.'
      : riskLines.some((line) => line.risk === 'red')
        ? 'La caja puede quedar negativa si se ejecuta todo el plan.'
        : 'La caja alcanza, pero queda debajo del colchon de seguridad.',
    lines: projectedCashFlowReport.lines,
    summary: {
      canCoverWeek,
      committedCashAmount: projectedCashFlowReport.summary.committedCashAmount,
      endingCash: projectedCashFlowReport.summary.endingCash,
      minimumCash: projectedCashFlowReport.summary.minimumCash,
      riskDayCount: riskLines.length,
      safetyCashBuffer: projectedCashFlowReport.summary.safetyCashBuffer,
    },
    tone,
  };
};

export const buildTeamActionRankingReport = ({
  customerLoyaltyActionReport,
  orders,
  pickPackDispatchReport,
  preparationQualityReport,
  teamMembers,
}: {
  customerLoyaltyActionReport: CustomerLoyaltyActionReport;
  orders: AdminOrder[];
  pickPackDispatchReport: PickPackDispatchReport;
  preparationQualityReport: PreparationQualityReport;
  teamMembers: AdminTeamMember[];
}): TeamActionRankingReport => {
  const preparedByEmail = new Map(preparationQualityReport.byPreparer.map((line) => [line.key, line]));
  const deliveredByEmail = orders.reduce<Map<string, number>>((totals, order) => {
    if (order.status === 'delivered' && order.courierEmail) {
      totals.set(order.courierEmail, (totals.get(order.courierEmail) ?? 0) + 1);
    }

    return totals;
  }, new Map());
  const delayedByEmail = pickPackDispatchReport.lines.reduce<Map<string, number>>((totals, line) => {
    if (line.isOverdue && line.responsible.includes('@')) {
      totals.set(line.responsible, (totals.get(line.responsible) ?? 0) + 1);
    }

    return totals;
  }, new Map());
  const recoveryActionCount = customerLoyaltyActionReport.summary.highValueAtRisk + customerLoyaltyActionReport.summary.reorderActions;
  const lines = teamMembers.map<TeamActionRankingLine>((member) => {
    const preparation = preparedByEmail.get(member.email);
    const preparedCount = preparation?.preparedCount ?? 0;
    const claimCount = preparation?.errorCount ?? 0;
    const deliveredCount = deliveredByEmail.get(member.email) ?? 0;
    const delayedCount = delayedByEmail.get(member.email) ?? 0;
    const memberRecoveryActionCount = member.role === 'seller' || member.role === 'owner' ? recoveryActionCount : 0;
    const score = Math.max(0, Math.round(
      preparedCount * 4 +
      deliveredCount * 5 +
      memberRecoveryActionCount * 2 -
      claimCount * 8 -
      delayedCount * 6,
    ));

    return {
      claimCount,
      delayedCount,
      deliveredCount,
      email: member.email,
      preparedCount,
      recoveryActionCount: memberRecoveryActionCount,
      role: member.role,
      score,
      tone: claimCount + delayedCount >= 3 ? 'red' : claimCount + delayedCount > 0 ? 'yellow' : 'green',
    };
  }).sort((first, second) => second.score - first.score || first.email.localeCompare(second.email));

  return {
    generatedAt: new Date().toISOString(),
    lines,
    summary: {
      delayedCount: lines.reduce((total, line) => total + line.delayedCount, 0),
      deliveredCount: lines.reduce((total, line) => total + line.deliveredCount, 0),
      preparedCount: lines.reduce((total, line) => total + line.preparedCount, 0),
      teamCount: lines.length,
      topPerformerEmail: lines[0]?.email,
    },
  };
};

export const buildVipCustomerPanelReport = ({
  customerLoyaltyActionReport,
  customerProfitabilityReport,
}: {
  customerLoyaltyActionReport: CustomerLoyaltyActionReport;
  customerProfitabilityReport: CustomerProfitabilityReport;
}): VipCustomerPanelReport => {
  const loyaltyByPhone = new Map(customerLoyaltyActionReport.actions.map((action) => [action.phone, action]));
  const lines = customerProfitabilityReport.customers
    .filter((customer) => customer.futureValueEstimate >= 50 || customer.realMargin >= 40 || customer.segment === 'alto_valor')
    .slice(0, 12)
    .map<VipCustomerLine>((customer) => {
      const loyalty = loyaltyByPhone.get(customer.phone);

      return {
        actionLabel: loyalty ? 'Enviar mensaje' : 'Cuidar margen',
        favoriteProducts: customer.favoriteProducts,
        futureValueEstimate: customer.futureValueEstimate,
        lastSignal: loyalty?.title ?? customer.frequencyLabel,
        marginRate: customer.realMarginRate,
        name: customer.name,
        phone: customer.phone,
        recommendation: loyalty?.detail ?? customer.recommendation,
        revenue: customer.revenue,
        tone: customer.risk === 'red' ? 'red' : customer.futureValueEstimate >= 100 ? 'green' : 'yellow',
      };
    });

  return {
    generatedAt: new Date().toISOString(),
    lines,
    summary: {
      atRiskVipCount: lines.filter((line) => line.tone === 'red' || /recuperar|inactiv/i.test(line.lastSignal)).length,
      customerCount: lines.length,
      futureValueEstimate: roundMoney(lines.reduce((total, line) => total + line.futureValueEstimate, 0)),
      totalRevenue: roundMoney(lines.reduce((total, line) => total + line.revenue, 0)),
    },
  };
};

export const buildSupplierEarlyWarningReport = ({
  inventoryBatchExpiryReport,
  supplier360Report,
  supplierPayableReport,
}: {
  inventoryBatchExpiryReport: InventoryBatchExpiryReport;
  supplier360Report: Supplier360Report;
  supplierPayableReport: SupplierPayableReport;
}): SupplierEarlyWarningReport => {
  const expiringBySupplier = inventoryBatchExpiryReport.batches
    .filter((batch) => batch.risk !== 'green')
    .reduce<Map<string, number>>((totals, batch) => {
      totals.set(batch.supplierName, (totals.get(batch.supplierName) ?? 0) + batch.cashTied);
      return totals;
    }, new Map());
  const payablesBySupplier = supplierPayableReport.suppliers.reduce<Map<string, number>>((totals, supplier) => {
    totals.set(supplier.supplierName, supplier.pendingAmount);
    return totals;
  }, new Map());
  const lines = supplier360Report.suppliers
    .filter((supplier) =>
      supplier.risk !== 'green' ||
      supplier.priceTrend === 'up' ||
      (payablesBySupplier.get(supplier.supplierName) ?? 0) > 0 ||
      (expiringBySupplier.get(supplier.supplierName) ?? 0) > 0,
    )
    .map<SupplierEarlyWarningLine>((supplier) => {
      const debtAmount = Math.max(supplier.debtAmount, payablesBySupplier.get(supplier.supplierName) ?? 0);
      const expiringBatchAmount = roundMoney(expiringBySupplier.get(supplier.supplierName) ?? 0);
      const tone: OwnerAdvancedTone = supplier.risk === 'red' || expiringBatchAmount >= 80 ? 'red' : 'yellow';

      return {
        actionLabel: supplier.priceTrend === 'up'
          ? 'Negociar'
          : debtAmount > 0
            ? 'Ordenar pago'
            : 'Revisar lotes',
        debtAmount,
        detail: `${supplier.productCount} producto(s), cumplimiento ${Math.round(supplier.deliveryComplianceRate * 100)}%, lead ${supplier.averageLeadTimeDays}d.`,
        expiringBatchAmount,
        priceTrend: supplier.priceTrend,
        supplierName: supplier.supplierName,
        tone,
      };
    })
    .sort((first, second) =>
      (first.tone === 'red' ? 0 : 1) - (second.tone === 'red' ? 0 : 1) ||
      second.debtAmount + second.expiringBatchAmount - (first.debtAmount + first.expiringBatchAmount) ||
      first.supplierName.localeCompare(second.supplierName),
    );

  return {
    generatedAt: new Date().toISOString(),
    lines,
    summary: {
      debtAmount: roundMoney(lines.reduce((total, line) => total + line.debtAmount, 0)),
      expiringBatchAmount: roundMoney(lines.reduce((total, line) => total + line.expiringBatchAmount, 0)),
      priceUpCount: lines.filter((line) => line.priceTrend === 'up').length,
      redRiskCount: lines.filter((line) => line.tone === 'red').length,
      supplierCount: lines.length,
    },
  };
};
