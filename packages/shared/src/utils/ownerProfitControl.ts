import type { AdminOrder } from '../services/adminOrderService';
import type { AuditEvent } from '../services/auditService';
import type { CashClosure } from '../services/cashCloseService';
import type { StockMovement } from '../services/inventoryService';
import type { Product } from '../types/shop';
import type { CustomerLoyaltyActionReport } from './customerLoyaltyEngine';
import type { CustomerProfitabilityReport } from './customerProfitability';
import type { InventoryBatchExpiryReport } from './inventoryBatchExpiry';
import type { LossShrinkageReport } from './lossShrinkage';
import type { AdvancedOrderQualityReport } from './orderQualityControl';
import type { OrderClaim } from './orderClaims';
import type { OperationalEventLedgerReport } from './operationalEventLedger';
import type { OperationalSlaFlow, OperationalSlaReport } from './operationalSla';
import type { PendingDecisionCenterReport } from './pendingDecisionCenter';
import type { PricingGuardReport } from './pricingMargin';
import type { ProductCategoryProfitabilityReport } from './productCategoryProfitability';
import type { ProjectedCashFlowReport } from './projectedCashFlow';
import type { PurchaseEntry } from './purchasePlanning';
import type { StockoutPredictionReport } from './stockoutPrediction';
import type { Supplier360Report } from './supplier360';

export type OwnerProfitControlTone = 'green' | 'red' | 'yellow';

export type HiddenLossKind =
  | 'cash_difference'
  | 'cost_without_price_update'
  | 'excessive_discount'
  | 'free_product'
  | 'repeated_shrinkage';

export type HiddenLossLine = {
  action: string;
  amount: number;
  detail: string;
  frequency: number;
  id: string;
  kind: HiddenLossKind;
  responsible: string;
  title: string;
  tone: OwnerProfitControlTone;
};

export type HiddenLossCenterReport = {
  generatedAt: string;
  headline: string;
  lines: HiddenLossLine[];
  summary: {
    cashDifferenceAmount: number;
    costUpdateAmount: number;
    discountLeakAmount: number;
    freeProductAmount: number;
    lineCount: number;
    repeatedShrinkageAmount: number;
    totalAmount: number;
  };
};

export type SmartPricingControlLine = {
  actionLabel: string;
  costTrend: string;
  currentPrice: number;
  detail: string;
  marginRate: number | null;
  productId: string;
  productName: string;
  reason: string;
  suggestedPrice: number;
  supplierName?: string;
  tone: OwnerProfitControlTone;
};

export type SmartPricingControlReport = {
  generatedAt: string;
  lines: SmartPricingControlLine[];
  summary: {
    averageSuggestedIncrease: number;
    marginRiskCount: number;
    missingCostCount: number;
    productCount: number;
    raiseNowCount: number;
    reviewCount: number;
    supplierCostUpCount: number;
  };
};

export type ProductMarginHistoryCause = 'cost_down' | 'cost_up' | 'missing_history' | 'price_or_mix' | 'stable';

export type ProductMarginHistoryLine = {
  cause: ProductMarginHistoryCause;
  currentMarginRate: number;
  detail: string;
  latestCost?: number;
  marginChange: number;
  previousCost?: number;
  previousMarginRate?: number;
  productId: string;
  productName: string;
  tone: OwnerProfitControlTone;
};

export type ProductMarginHistoryReport = {
  generatedAt: string;
  lines: ProductMarginHistoryLine[];
  summary: {
    averageMarginChange: number;
    costUpCount: number;
    marginDownCount: number;
    missingHistoryCount: number;
    productCount: number;
  };
};

export type RiskyOrderLine = {
  action: string;
  customerName: string;
  detail: string;
  orderId: string;
  riskScore: number;
  signals: string[];
  tone: OwnerProfitControlTone;
  total: number;
};

export type RiskyOrderDetectorReport = {
  generatedAt: string;
  lines: RiskyOrderLine[];
  summary: {
    claimRiskCount: number;
    highRiskCount: number;
    orderCount: number;
    paymentRiskCount: number;
    stockRiskCount: number;
  };
};

export type RecurringClaimPatternType = 'customer' | 'courier' | 'preparer' | 'product' | 'reason';

export type RecurringClaimPatternLine = {
  action: string;
  costImpact: number;
  count: number;
  detail: string;
  id: string;
  label: string;
  patternType: RecurringClaimPatternType;
  tone: OwnerProfitControlTone;
};

export type RecurringClaimsReport = {
  generatedAt: string;
  lines: RecurringClaimPatternLine[];
  summary: {
    customerPatternCount: number;
    patternCount: number;
    productPatternCount: number;
    responsiblePatternCount: number;
    totalCostImpact: number;
  };
};

export type SensitiveChangeType =
  | 'discount_change'
  | 'order_cancellation'
  | 'payment_status_change'
  | 'price_change'
  | 'role_change'
  | 'stock_change';

export type SensitiveChangeAuditLine = {
  action: string;
  actorEmail: string;
  changeType: SensitiveChangeType;
  createdAt: string;
  detail: string;
  entityId: string;
  id: string;
  recommendation: string;
  tone: OwnerProfitControlTone;
};

export type SensitiveChangeAuditReport = {
  generatedAt: string;
  lines: SensitiveChangeAuditLine[];
  summary: {
    highRiskCount: number;
    paymentOrderCount: number;
    priceStockCount: number;
    roleCount: number;
    sensitiveCount: number;
  };
};

export type DangerousDiscountLine = {
  action: string;
  customerName: string;
  discount: number;
  estimatedProfit: number;
  marginRateAfterDiscount: number;
  orderId: string;
  seller: string;
  subtotal: number;
  tone: OwnerProfitControlTone;
};

export type DangerousDiscountControlReport = {
  generatedAt: string;
  lines: DangerousDiscountLine[];
  summary: {
    averageDiscountRate: number;
    blockedCount: number;
    estimatedMarginLeak: number;
    riskyOrderCount: number;
    totalDiscount: number;
  };
};

export type LikelyReorderCustomerLine = {
  actionLabel: string;
  estimatedValue: number;
  lastSignal: string;
  name: string;
  phone: string;
  priority: number;
  suggestedProducts: string[];
  tone: OwnerProfitControlTone;
};

export type LikelyReorderCustomerReport = {
  generatedAt: string;
  lines: LikelyReorderCustomerLine[];
  summary: {
    couponCount: number;
    customerCount: number;
    futureValueAmount: number;
    highPriorityCount: number;
  };
};

export type ProfitableComboSuggestionLine = {
  actionLabel: string;
  estimatedMarginRate: number;
  estimatedPrice: number;
  id: string;
  label: string;
  productIds: string[];
  productNames: string[];
  protectedDiscountRate: number;
  reason: string;
  tone: OwnerProfitControlTone;
};

export type ProfitableComboSuggestionReport = {
  generatedAt: string;
  lines: ProfitableComboSuggestionLine[];
  summary: {
    averageMarginRate: number;
    cashReleaseAmount: number;
    comboCount: number;
    expiryComboCount: number;
  };
};

export type SupplierProductComparatorLine = {
  bestSupplierName: string;
  bestUnitCost: number;
  complianceRate: number;
  currentSupplierName: string;
  currentUnitCost: number;
  productId: string;
  productName: string;
  recommendation: string;
  savingAmount: number;
  tone: OwnerProfitControlTone;
};

export type SupplierProductComparatorReport = {
  generatedAt: string;
  lines: SupplierProductComparatorLine[];
  summary: {
    betterSupplierCount: number;
    potentialSavings: number;
    productCount: number;
    riskSupplierCount: number;
  };
};

export type DecisionCashProjectionLine = {
  canApprove: boolean;
  cashAfterDecision: number;
  decisionType: string;
  impactAmount: number;
  recommendation: string;
  id: string;
  title: string;
  tone: OwnerProfitControlTone;
};

export type DecisionCashProjectionReport = {
  generatedAt: string;
  lines: DecisionCashProjectionLine[];
  summary: {
    blockedCount: number;
    committedImpactAmount: number;
    decisionCount: number;
    minimumCashAfterDecisions: number;
    reviewCount: number;
  };
};

export type DormantProductAction = 'liquidate' | 'promote' | 'return_supplier' | 'stop_buying';

export type DormantProductLine = {
  actionLabel: string;
  daysWithoutMovement?: number;
  productId: string;
  productName: string;
  reason: string;
  stock: number;
  stockCashTied: number;
  suggestedAction: DormantProductAction;
  tone: OwnerProfitControlTone;
};

export type DormantProductsReport = {
  generatedAt: string;
  lines: DormantProductLine[];
  summary: {
    cashTiedAmount: number;
    liquidateCount: number;
    productCount: number;
    returnCount: number;
    stopBuyCount: number;
  };
};

export type OperationalComplianceMonitorLine = {
  breachedCount: number;
  completedSignalCount: number;
  dueSoonCount: number;
  flow: OperationalSlaFlow;
  label: string;
  recommendation: string;
  tone: OwnerProfitControlTone;
};

export type OperationalComplianceMonitorReport = {
  generatedAt: string;
  lines: OperationalComplianceMonitorLine[];
  summary: {
    breachedCount: number;
    dueSoonCount: number;
    estimatedPenalty: number;
    flowCount: number;
  };
};

export type DependencyRiskKind = 'customer' | 'product' | 'supplier';

export type DependencyRiskLine = {
  action: string;
  amount: number;
  detail: string;
  kind: DependencyRiskKind;
  label: string;
  shareRate: number;
  tone: OwnerProfitControlTone;
};

export type DependencyRiskReport = {
  generatedAt: string;
  lines: DependencyRiskLine[];
  summary: {
    riskCount: number;
    topCustomerShare: number;
    topProductShare: number;
    topSupplierShare: number;
  };
};

export type OwnerWeeklySummaryArea = 'cash' | 'customers' | 'operations' | 'products' | 'suppliers';

export type OwnerWeeklySummaryLine = {
  actionLabel: string;
  area: OwnerWeeklySummaryArea;
  detail: string;
  id: string;
  title: string;
  tone: OwnerProfitControlTone;
};

export type OwnerWeeklySummaryReport = {
  generatedAt: string;
  headline: string;
  lines: OwnerWeeklySummaryLine[];
  summary: {
    claimPatternCount: number;
    decisionCount: number;
    lossAmount: number;
    netProfit: number;
    riskyOrderCount: number;
  };
};

const roundMoney = (value: number) => Math.round(value * 100) / 100;
const roundRate = (value: number) => Math.round(value * 1000) / 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

const parseTime = (value?: string) => {
  const parsed = Date.parse(value ?? '');

  return Number.isNaN(parsed) ? 0 : parsed;
};

const getOrderSubtotal = (order: AdminOrder) =>
  Math.max(0, order.subtotal ?? order.items.reduce((total, item) => total + Math.max(0, item.price) * Math.max(0, item.quantity), 0));

const getOrderDiscount = (order: AdminOrder) =>
  Math.max(0, order.discount ?? getOrderSubtotal(order) + Math.max(0, order.deliveryFee ?? 0) - Math.max(0, order.total));

const getProductCost = (productsById: Map<string, Product>, productId: string, fallbackPrice: number) => {
  const product = productsById.get(productId);

  return product?.cost ?? Math.max(0, fallbackPrice * 0.65);
};

const normalizePhone = (value: string) => value.replace(/\D/g, '') || value;

const addHiddenLossLine = (
  lines: HiddenLossLine[],
  line: Omit<HiddenLossLine, 'amount'> & { amount: number },
) => {
  if (line.amount <= 0) {
    return;
  }

  lines.push({
    ...line,
    amount: roundMoney(line.amount),
  });
};

const getToneFromAmount = (amount: number, redAt: number, yellowAt: number): OwnerProfitControlTone =>
  amount >= redAt ? 'red' : amount >= yellowAt ? 'yellow' : 'green';

export const buildHiddenLossCenterReport = ({
  cashClosurePreview,
  lossShrinkageReport,
  orders,
  pricingGuardReport,
  products,
  stockMovements,
  now = new Date(),
}: {
  cashClosurePreview: CashClosure;
  lossShrinkageReport: LossShrinkageReport;
  now?: Date;
  orders: AdminOrder[];
  pricingGuardReport: PricingGuardReport;
  products: Product[];
  stockMovements: StockMovement[];
}): HiddenLossCenterReport => {
  const productsById = new Map(products.map((product) => [product.id, product]));
  const lines: HiddenLossLine[] = [];
  const cashDifferenceAmount = Math.abs(cashClosurePreview.difference);

  addHiddenLossLine(lines, {
    action: 'Recontar y exigir motivo antes del cierre.',
    amount: cashDifferenceAmount,
    detail: `Caja ${cashClosurePreview.businessDate}: diferencia ${roundMoney(cashClosurePreview.difference)}.`,
    frequency: cashDifferenceAmount > 0 ? 1 : 0,
    id: `hidden-cash-${cashClosurePreview.businessDate}`,
    kind: 'cash_difference',
    responsible: cashClosurePreview.closedBy ?? 'Caja',
    title: 'Diferencia de caja',
    tone: getToneFromAmount(cashDifferenceAmount, 50, 10),
  });

  orders
    .filter((order) => order.status !== 'cancelled')
    .forEach((order) => {
      const subtotal = getOrderSubtotal(order);
      const discount = getOrderDiscount(order);
      const allowedDiscount = subtotal * 0.12;

      addHiddenLossLine(lines, {
        action: 'Pedir aprobacion y revisar margen del pedido.',
        amount: Math.max(0, discount - allowedDiscount),
        detail: `${order.customerName}: descuento ${roundMoney(discount)} sobre subtotal ${roundMoney(subtotal)}.`,
        frequency: 1,
        id: `hidden-discount-${order.id}`,
        kind: 'excessive_discount',
        responsible: 'Ventas',
        title: `Descuento mal aplicado ${order.id}`,
        tone: discount > subtotal * 0.25 ? 'red' : 'yellow',
      });

      order.items
        .filter((item) => item.quantity > 0 && item.price <= 0)
        .forEach((item) => {
          const productCost = getProductCost(productsById, item.productId, item.price);

          addHiddenLossLine(lines, {
            action: 'Registrar obsequio autorizado o corregir precio.',
            amount: productCost * item.quantity,
            detail: `${item.productName} x${item.quantity} salio con precio cero.`,
            frequency: item.quantity,
            id: `hidden-free-${order.id}-${item.productId}`,
            kind: 'free_product',
            responsible: 'Ventas',
            title: `Producto regalado ${order.id}`,
            tone: item.quantity >= 3 ? 'red' : 'yellow',
          });
        });
    });

  const shrinkageByProduct = stockMovements
    .filter((movement) =>
      movement.quantity < 0 &&
      (movement.type === 'adjustment' || /merma|venc|perd|robo|dano|daño|waste|loss/i.test(movement.reason)),
    )
    .reduce<Map<string, { amount: number; count: number; productName: string }>>((groups, movement) => {
      const productCost = getProductCost(productsById, movement.productId, productsById.get(movement.productId)?.price ?? 0);
      const current = groups.get(movement.productId) ?? { amount: 0, count: 0, productName: movement.productName };

      groups.set(movement.productId, {
        amount: current.amount + Math.abs(movement.quantity) * productCost,
        count: current.count + 1,
        productName: movement.productName,
      });
      return groups;
    }, new Map());

  [...shrinkageByProduct.entries()]
    .filter(([, group]) => group.count >= 2 || group.amount >= 20)
    .forEach(([productId, group]) => {
      addHiddenLossLine(lines, {
        action: 'Cerrar causa raiz: vencimiento, manipulacion o inventario.',
        amount: group.amount,
        detail: `${group.count} ajuste(s) negativos registrados.`,
        frequency: group.count,
        id: `hidden-shrinkage-${productId}`,
        kind: 'repeated_shrinkage',
        responsible: 'Inventario',
        title: group.productName,
        tone: getToneFromAmount(group.amount, 80, 20),
      });
    });

  pricingGuardReport.lines
    .filter((line) => line.costTrend === 'up' && line.suggestedPrice > line.unitPrice)
    .forEach((line) => {
      const product = productsById.get(line.productId);
      const exposedUnits = Math.max(1, product?.soldCount ?? product?.stock ?? 1);
      const amount = (line.suggestedPrice - line.unitPrice) * exposedUnits;

      addHiddenLossLine(lines, {
        action: 'Actualizar precio o renegociar costo antes de vender mas.',
        amount,
        detail: `${line.productName}: costo subio ${roundMoney(line.supplierTrendAmount)}, sugerido ${roundMoney(line.suggestedPrice)}.`,
        frequency: exposedUnits,
        id: `hidden-cost-${line.productId}`,
        kind: 'cost_without_price_update',
        responsible: line.lastSupplierName ?? 'Compras',
        title: 'Costo subio sin precio actualizado',
        tone: line.status === 'blocked' ? 'red' : 'yellow',
      });
    });

  lossShrinkageReport.lines
    .filter((line) => line.amount > 0 && line.amount <= 25)
    .slice(0, 6)
    .forEach((line) => {
      addHiddenLossLine(lines, {
        action: line.action,
        amount: line.amount,
        detail: line.evidence,
        frequency: 1,
        id: `hidden-loss-${line.id}`,
        kind: line.lossType === 'excessive_discount' ? 'excessive_discount' : 'repeated_shrinkage',
        responsible: line.responsible,
        title: line.title,
        tone: 'yellow',
      });
    });

  const sortedLines = lines
    .sort((first, second) => second.amount - first.amount || first.title.localeCompare(second.title))
    .slice(0, 30);
  const sumKind = (kind: HiddenLossKind) =>
    roundMoney(sortedLines.filter((line) => line.kind === kind).reduce((total, line) => total + line.amount, 0));
  const totalAmount = roundMoney(sortedLines.reduce((total, line) => total + line.amount, 0));

  return {
    generatedAt: now.toISOString(),
    headline: totalAmount > 0
      ? `Hay ${roundMoney(totalAmount)} en fugas chicas acumuladas.`
      : 'No se detectan perdidas ocultas relevantes.',
    lines: sortedLines,
    summary: {
      cashDifferenceAmount: sumKind('cash_difference'),
      costUpdateAmount: sumKind('cost_without_price_update'),
      discountLeakAmount: sumKind('excessive_discount'),
      freeProductAmount: sumKind('free_product'),
      lineCount: sortedLines.length,
      repeatedShrinkageAmount: sumKind('repeated_shrinkage'),
      totalAmount,
    },
  };
};

export const buildSmartPricingControlReport = ({
  pricingGuardReport,
  productCategoryProfitabilityReport,
  now = new Date(),
}: {
  now?: Date;
  pricingGuardReport: PricingGuardReport;
  productCategoryProfitabilityReport: ProductCategoryProfitabilityReport;
}): SmartPricingControlReport => {
  const profitabilityByProduct = new Map(productCategoryProfitabilityReport.products.map((line) => [line.productId, line]));
  const lines = pricingGuardReport.lines
    .filter((line) =>
      line.status !== 'healthy' ||
      line.costTrend === 'up' ||
      (profitabilityByProduct.get(line.productId)?.recommendation === 'raise_price'),
    )
    .map<SmartPricingControlLine>((line) => {
      const profitability = profitabilityByProduct.get(line.productId);
      const marginRate = line.marginRate ?? profitability?.marginRate ?? null;
      const reason = line.reasons[0] ??
        profitability?.recommendationDetail ??
        (line.costTrend === 'up' ? 'Proveedor subio costo y puede comer margen.' : 'Revisar precio para proteger margen.');
      const tone: OwnerProfitControlTone =
        line.status === 'blocked' || (marginRate ?? 1) < 0.12
          ? 'red'
          : line.status === 'review' || line.costTrend === 'up'
            ? 'yellow'
            : 'green';

      return {
        actionLabel: tone === 'red' ? 'Subir hoy' : 'Revisar precio',
        costTrend: line.costTrend,
        currentPrice: line.unitPrice,
        detail: `Actual ${roundMoney(line.unitPrice)} · sugerido ${roundMoney(line.suggestedPrice)} · margen ${marginRate === null ? 'N/D' : `${Math.round(marginRate * 100)}%`}.`,
        marginRate,
        productId: line.productId,
        productName: line.productName,
        reason,
        suggestedPrice: line.suggestedPrice,
        supplierName: line.lastSupplierName,
        tone,
      };
    })
    .sort((first, second) =>
      (first.tone === 'red' ? 0 : first.tone === 'yellow' ? 1 : 2) -
        (second.tone === 'red' ? 0 : second.tone === 'yellow' ? 1 : 2) ||
      (first.marginRate ?? -1) - (second.marginRate ?? -1),
    );
  const increases = lines.map((line) => Math.max(0, line.suggestedPrice - line.currentPrice));

  return {
    generatedAt: now.toISOString(),
    lines,
    summary: {
      averageSuggestedIncrease: increases.length > 0 ? roundMoney(increases.reduce((total, value) => total + value, 0) / increases.length) : 0,
      marginRiskCount: lines.filter((line) => (line.marginRate ?? 1) < pricingGuardReport.summary.minMarginRate).length,
      missingCostCount: pricingGuardReport.summary.missingCostCount,
      productCount: lines.length,
      raiseNowCount: lines.filter((line) => line.tone === 'red').length,
      reviewCount: lines.filter((line) => line.tone === 'yellow').length,
      supplierCostUpCount: lines.filter((line) => line.costTrend === 'up').length,
    },
  };
};

export const buildProductMarginHistoryReport = ({
  now = new Date(),
  productCategoryProfitabilityReport,
  products,
  purchases,
}: {
  now?: Date;
  productCategoryProfitabilityReport: ProductCategoryProfitabilityReport;
  products: Product[];
  purchases: PurchaseEntry[];
}): ProductMarginHistoryReport => {
  const profitabilityByProduct = new Map(productCategoryProfitabilityReport.products.map((line) => [line.productId, line]));
  const purchasesByProduct = purchases.reduce<Map<string, PurchaseEntry[]>>((groups, purchase) => {
    if (purchase.status !== 'received' || purchase.unitCost <= 0) {
      return groups;
    }

    groups.set(purchase.productId, [...(groups.get(purchase.productId) ?? []), purchase]);
    return groups;
  }, new Map());
  const lines = products.map<ProductMarginHistoryLine>((product) => {
    const productPurchases = [...(purchasesByProduct.get(product.id) ?? [])]
      .sort((first, second) => parseTime(second.receivedAt ?? second.createdAt) - parseTime(first.receivedAt ?? first.createdAt));
    const latest = productPurchases[0];
    const previous = productPurchases[1];
    const latestCost = product.cost ?? latest?.unitCost;
    const previousCost = previous?.unitCost ?? latest?.previousUnitCost;
    const currentMarginRate = product.price > 0 && latestCost !== undefined ? (product.price - latestCost) / product.price : 0;
    const previousMarginRate = product.price > 0 && previousCost !== undefined ? (product.price - previousCost) / product.price : undefined;
    const marginChange = previousMarginRate === undefined ? 0 : currentMarginRate - previousMarginRate;
    const profitability = profitabilityByProduct.get(product.id);
    const cause: ProductMarginHistoryCause =
      previousCost === undefined || latestCost === undefined
        ? 'missing_history'
        : latestCost > previousCost + 0.01
          ? 'cost_up'
          : latestCost < previousCost - 0.01
            ? 'cost_down'
            : Math.abs(marginChange) >= 0.02
              ? 'price_or_mix'
              : 'stable';

    return {
      cause,
      currentMarginRate: roundRate(currentMarginRate),
      detail: previousMarginRate === undefined
        ? `${product.name}: falta historial suficiente; margen actual ${Math.round(currentMarginRate * 100)}%.`
        : `${product.name}: antes ${Math.round(previousMarginRate * 100)}%, ahora ${Math.round(currentMarginRate * 100)}%. ${profitability?.recommendationDetail ?? ''}`.trim(),
      latestCost,
      marginChange: roundRate(marginChange),
      previousCost,
      previousMarginRate: previousMarginRate === undefined ? undefined : roundRate(previousMarginRate),
      productId: product.id,
      productName: product.name,
      tone: marginChange <= -0.08 || currentMarginRate < 0.12 ? 'red' : marginChange < -0.02 || cause === 'missing_history' ? 'yellow' : 'green',
    };
  }).sort((first, second) => first.marginChange - second.marginChange || first.productName.localeCompare(second.productName));

  return {
    generatedAt: now.toISOString(),
    lines,
    summary: {
      averageMarginChange: lines.length > 0 ? roundRate(lines.reduce((total, line) => total + line.marginChange, 0) / lines.length) : 0,
      costUpCount: lines.filter((line) => line.cause === 'cost_up').length,
      marginDownCount: lines.filter((line) => line.marginChange < -0.02).length,
      missingHistoryCount: lines.filter((line) => line.cause === 'missing_history').length,
      productCount: lines.length,
    },
  };
};

export const buildRiskyOrderDetectorReport = ({
  claims,
  now = new Date(),
  orders,
  paymentReconciliationReport,
  products,
  stockoutPredictionReport,
}: {
  claims: OrderClaim[];
  now?: Date;
  orders: AdminOrder[];
  paymentReconciliationReport: { issues: Array<{ orderId: string; severity: string }> };
  products: Product[];
  stockoutPredictionReport: StockoutPredictionReport;
}): RiskyOrderDetectorReport => {
  const productsById = new Map(products.map((product) => [product.id, product]));
  const claimPhones = new Set(claims.filter((claim) => claim.status !== 'rejected').map((claim) => normalizePhone(claim.customerPhone)));
  const paymentIssuesByOrder = new Map(paymentReconciliationReport.issues.map((issue) => [issue.orderId, issue]));
  const stockoutProducts = new Set(stockoutPredictionReport.lines.map((line) => line.productId));
  const openOrders = orders.filter((order) => !['cancelled', 'delivered'].includes(order.status));
  const averageTotal = openOrders.length > 0 ? openOrders.reduce((total, order) => total + order.total, 0) / openOrders.length : 0;
  const lines = openOrders.map<RiskyOrderLine>((order) => {
    const signals: string[] = [];
    let riskScore = 0;

    if (claimPhones.has(normalizePhone(order.customerPhone))) {
      signals.push('cliente con reclamo previo');
      riskScore += 25;
    }

    const paymentIssue = paymentIssuesByOrder.get(order.id);
    if (paymentIssue) {
      signals.push(`pago ${paymentIssue.severity}`);
      riskScore += paymentIssue.severity === 'high' ? 30 : 18;
    }

    const stockRiskItems = order.items.filter((item) => {
      const product = productsById.get(item.productId);
      return stockoutProducts.has(item.productId) || (product?.stock ?? item.quantity) < item.quantity;
    });

    if (stockRiskItems.length > 0) {
      signals.push('producto sin stock suficiente');
      riskScore += 22;
    }

    if (order.deliveryMethod === 'delivery' && /lej|riesgo|extern|zona/i.test(`${order.deliveryZoneId ?? ''} ${order.customerAddress}`)) {
      signals.push('zona o direccion complicada');
      riskScore += 10;
    }

    if (order.total >= Math.max(180, averageTotal * 1.5) && order.status === 'pending') {
      signals.push('pedido grande sin confirmar');
      riskScore += 18;
    }

    const ageMinutes = Math.max(0, Math.floor((now.getTime() - parseTime(order.createdAt)) / 60000));
    if (order.status === 'pending' && ageMinutes >= 60) {
      signals.push('pendiente hace mas de 60 min');
      riskScore += 15;
    }

    return {
      action: riskScore >= 60 ? 'Confirmar pago, stock y cliente antes de preparar.' : 'Dar seguimiento antes de despacho.',
      customerName: order.customerName,
      detail: signals.length > 0 ? signals.join(', ') : 'Sin senales fuertes; monitorear normalmente.',
      orderId: order.id,
      riskScore,
      signals,
      tone: riskScore >= 60 ? 'red' : riskScore >= 25 ? 'yellow' : 'green',
      total: order.total,
    };
  })
    .filter((line) => line.riskScore > 0)
    .sort((first, second) => second.riskScore - first.riskScore || second.total - first.total);

  return {
    generatedAt: now.toISOString(),
    lines,
    summary: {
      claimRiskCount: lines.filter((line) => line.signals.some((signal) => signal.includes('reclamo'))).length,
      highRiskCount: lines.filter((line) => line.tone === 'red').length,
      orderCount: lines.length,
      paymentRiskCount: lines.filter((line) => line.signals.some((signal) => signal.includes('pago'))).length,
      stockRiskCount: lines.filter((line) => line.signals.some((signal) => signal.includes('stock'))).length,
    },
  };
};

const createClaimPatternReportLine = ({
  action,
  costImpact,
  count,
  detail,
  id,
  label,
  patternType,
}: Omit<RecurringClaimPatternLine, 'tone'>): RecurringClaimPatternLine => ({
  action,
  costImpact: roundMoney(costImpact),
  count,
  detail,
  id,
  label,
  patternType,
  tone: count >= 3 || costImpact >= 80 ? 'red' : 'yellow',
});

export const buildRecurringClaimsReport = ({
  advancedOrderQualityReport,
  claims,
  now = new Date(),
  orders,
}: {
  advancedOrderQualityReport: AdvancedOrderQualityReport;
  claims: OrderClaim[];
  now?: Date;
  orders: AdminOrder[];
}): RecurringClaimsReport => {
  const ordersById = new Map(orders.map((order) => [order.id, order]));
  const groups = new Map<string, Omit<RecurringClaimPatternLine, 'tone'>>();
  const addPattern = (patternType: RecurringClaimPatternType, key: string, label: string, costImpact: number, action: string) => {
    const id = `claim-pattern-${patternType}-${key}`;
    const current = groups.get(id) ?? {
      action,
      costImpact: 0,
      count: 0,
      detail: '',
      id,
      label,
      patternType,
    };

    groups.set(id, {
      ...current,
      costImpact: current.costImpact + costImpact,
      count: current.count + 1,
      detail: `${current.count + 1} repeticion(es) detectadas.`,
    });
  };

  claims
    .filter((claim) => claim.status !== 'rejected')
    .forEach((claim) => {
      const costImpact = claim.compensation?.amount ?? claim.total * 0.05;
      const order = ordersById.get(claim.orderId);

      addPattern('customer', normalizePhone(claim.customerPhone), claim.customerName, costImpact, 'Contactar y cerrar causa recurrente.');
      addPattern('reason', claim.reason, claim.reason.replace(/_/g, ' '), costImpact, 'Corregir proceso que dispara el reclamo.');

      if (claim.assignedTo) {
        addPattern('courier', claim.assignedTo, claim.assignedTo, costImpact, 'Revisar desempeno y evidencia asociada.');
      }

      order?.items.forEach((item) => {
        addPattern('product', item.productId, item.productName, costImpact / Math.max(1, order.items.length), 'Revisar calidad, foto, lote o sustituto.');
      });
    });

  advancedOrderQualityReport.responsibleRanking
    .filter((line) => line.count >= 2)
    .forEach((line) => {
      addPattern('preparer', line.key, line.label, line.costImpact, line.preventiveAction);
    });

  const lines = [...groups.values()]
    .filter((line) => line.count >= 2 || line.costImpact >= 30)
    .map(createClaimPatternReportLine)
    .sort((first, second) => second.count - first.count || second.costImpact - first.costImpact || first.label.localeCompare(second.label));

  return {
    generatedAt: now.toISOString(),
    lines,
    summary: {
      customerPatternCount: lines.filter((line) => line.patternType === 'customer').length,
      patternCount: lines.length,
      productPatternCount: lines.filter((line) => line.patternType === 'product').length,
      responsiblePatternCount: lines.filter((line) => line.patternType === 'courier' || line.patternType === 'preparer').length,
      totalCostImpact: roundMoney(lines.reduce((total, line) => total + line.costImpact, 0)),
    },
  };
};

const getSensitiveChangeType = (event: AuditEvent): SensitiveChangeType | null => {
  const text = `${event.action} ${event.entityType} ${event.detail}`.toLowerCase();

  if (event.entityType === 'admin_user' || /role|rol|permiso|access|acceso/.test(text)) {
    return 'role_change';
  }

  if (event.entityType === 'product' && /precio|price|costo|cost/.test(text)) {
    return 'price_change';
  }

  if (event.entityType === 'stock' || /stock|inventario|merma/.test(text)) {
    return 'stock_change';
  }

  if (event.entityType === 'order' && /payment|pago|verified|rejected|refunded/.test(text)) {
    return 'payment_status_change';
  }

  if (event.entityType === 'order' && /cancel|anul/.test(text)) {
    return 'order_cancellation';
  }

  if (/discount|descuento|coupon|cupon/.test(text)) {
    return 'discount_change';
  }

  return null;
};

export const buildSensitiveChangeAuditReport = ({
  auditEvents,
  now = new Date(),
}: {
  auditEvents: AuditEvent[];
  now?: Date;
}): SensitiveChangeAuditReport => {
  const lines = auditEvents
    .map<SensitiveChangeAuditLine | null>((event) => {
      const changeType = getSensitiveChangeType(event);

      if (!changeType) {
        return null;
      }

      return {
        action: event.action,
        actorEmail: event.actorEmail,
        changeType,
        createdAt: event.createdAt,
        detail: event.detail,
        entityId: event.entityId,
        id: event.id,
        recommendation: event.riskLevel === 'high'
          ? 'Validar aprobacion, motivo y efecto posterior.'
          : 'Mantener trazabilidad y revisar si se repite.',
        tone: event.riskLevel === 'high' ? 'red' : 'yellow',
      };
    })
    .filter((line): line is SensitiveChangeAuditLine => line !== null)
    .sort((first, second) => parseTime(second.createdAt) - parseTime(first.createdAt));

  return {
    generatedAt: now.toISOString(),
    lines,
    summary: {
      highRiskCount: lines.filter((line) => line.tone === 'red').length,
      paymentOrderCount: lines.filter((line) => line.changeType === 'payment_status_change' || line.changeType === 'order_cancellation').length,
      priceStockCount: lines.filter((line) => line.changeType === 'price_change' || line.changeType === 'stock_change').length,
      roleCount: lines.filter((line) => line.changeType === 'role_change').length,
      sensitiveCount: lines.length,
    },
  };
};

export const buildDangerousDiscountControlReport = ({
  minMarginRate = 0.22,
  now = new Date(),
  orders,
  products,
}: {
  minMarginRate?: number;
  now?: Date;
  orders: AdminOrder[];
  products: Product[];
}): DangerousDiscountControlReport => {
  const productsById = new Map(products.map((product) => [product.id, product]));
  const lines = orders
    .filter((order) => order.status !== 'cancelled')
    .map<DangerousDiscountLine | null>((order) => {
      const subtotal = getOrderSubtotal(order);
      const discount = getOrderDiscount(order);

      if (discount <= 0) {
        return null;
      }

      const costTotal = order.items.reduce((total, item) =>
        total + getProductCost(productsById, item.productId, item.price) * Math.max(0, item.quantity), 0);
      const revenueAfterDiscount = Math.max(0, subtotal - discount);
      const estimatedProfit = revenueAfterDiscount - costTotal;
      const marginRateAfterDiscount = revenueAfterDiscount > 0 ? estimatedProfit / revenueAfterDiscount : -1;
      const discountRate = subtotal > 0 ? discount / subtotal : 0;
      const isDangerous = marginRateAfterDiscount < minMarginRate || discountRate > 0.18;

      if (!isDangerous) {
        return null;
      }

      return {
        action: marginRateAfterDiscount < 0 ? 'Bloquear descuento y corregir pedido.' : 'Pedir aprobacion de margen.',
        customerName: order.customerName,
        discount: roundMoney(discount),
        estimatedProfit: roundMoney(estimatedProfit),
        marginRateAfterDiscount: roundRate(marginRateAfterDiscount),
        orderId: order.id,
        seller: 'Ventas',
        subtotal: roundMoney(subtotal),
        tone: marginRateAfterDiscount < 0 || discountRate > 0.3 ? 'red' : 'yellow',
      };
    })
    .filter((line): line is DangerousDiscountLine => line !== null)
    .sort((first, second) => first.marginRateAfterDiscount - second.marginRateAfterDiscount || second.discount - first.discount);
  const totalDiscount = roundMoney(lines.reduce((total, line) => total + line.discount, 0));

  return {
    generatedAt: now.toISOString(),
    lines,
    summary: {
      averageDiscountRate: lines.length > 0
        ? roundRate(lines.reduce((total, line) => total + (line.subtotal > 0 ? line.discount / line.subtotal : 0), 0) / lines.length)
        : 0,
      blockedCount: lines.filter((line) => line.tone === 'red').length,
      estimatedMarginLeak: roundMoney(lines.reduce((total, line) => total + Math.max(0, minMarginRate * Math.max(0, line.subtotal - line.discount) - line.estimatedProfit), 0)),
      riskyOrderCount: lines.length,
      totalDiscount,
    },
  };
};

export const buildLikelyReorderCustomerReport = ({
  customerLoyaltyActionReport,
  customerProfitabilityReport,
  now = new Date(),
}: {
  customerLoyaltyActionReport: CustomerLoyaltyActionReport;
  customerProfitabilityReport: CustomerProfitabilityReport;
  now?: Date;
}): LikelyReorderCustomerReport => {
  const profitabilityByPhone = new Map(customerProfitabilityReport.customers.map((customer) => [normalizePhone(customer.phone), customer]));
  const lines = customerLoyaltyActionReport.actions
    .filter((action) => action.actionType === 'reorder' || action.actionType === 'recovery' || action.actionType === 'vip')
    .map<LikelyReorderCustomerLine>((action) => {
      const profitability = profitabilityByPhone.get(normalizePhone(action.phone));

      return {
        actionLabel: action.couponCode ? 'Enviar cupon' : 'Enviar WhatsApp',
        estimatedValue: profitability?.futureValueEstimate ?? 0,
        lastSignal: action.detail,
        name: action.name,
        phone: action.phone,
        priority: action.priority,
        suggestedProducts: action.suggestedProducts,
        tone: action.priority >= 95 ? 'red' : action.priority >= 70 ? 'yellow' : 'green',
      };
    })
    .sort((first, second) => second.priority - first.priority || second.estimatedValue - first.estimatedValue);

  return {
    generatedAt: now.toISOString(),
    lines,
    summary: {
      couponCount: customerLoyaltyActionReport.actions.filter((action) => Boolean(action.couponCode)).length,
      customerCount: lines.length,
      futureValueAmount: roundMoney(lines.reduce((total, line) => total + line.estimatedValue, 0)),
      highPriorityCount: lines.filter((line) => line.priority >= 90).length,
    },
  };
};

export const buildProfitableComboSuggestionReport = ({
  inventoryBatchExpiryReport,
  now = new Date(),
  productCategoryProfitabilityReport,
  products,
}: {
  inventoryBatchExpiryReport: InventoryBatchExpiryReport;
  now?: Date;
  productCategoryProfitabilityReport: ProductCategoryProfitabilityReport;
  products: Product[];
}): ProfitableComboSuggestionReport => {
  const productById = new Map(products.map((product) => [product.id, product]));
  const expiringProductIds = new Set(inventoryBatchExpiryReport.batches.filter((batch) => batch.risk !== 'green').map((batch) => batch.productId));
  const anchors = productCategoryProfitabilityReport.products
    .filter((line) => line.marginRate >= 0.28 && line.unitsSold > 0)
    .sort((first, second) => second.marginRate - first.marginRate || second.netProfit - first.netProfit);
  const movers = productCategoryProfitabilityReport.products
    .filter((line) => line.stockCashTied >= 40 || expiringProductIds.has(line.productId) || line.recommendation === 'liquidate')
    .sort((first, second) =>
      Number(expiringProductIds.has(second.productId)) - Number(expiringProductIds.has(first.productId)) ||
      second.stockCashTied - first.stockCashTied,
    );
  const usedPairs = new Set<string>();
  const lines: ProfitableComboSuggestionLine[] = [];

  anchors.forEach((anchor) => {
    const mover = movers.find((candidate) => candidate.productId !== anchor.productId && !usedPairs.has(`${anchor.productId}:${candidate.productId}`));

    if (!mover || lines.length >= 8) {
      return;
    }

    const anchorProduct = productById.get(anchor.productId);
    const moverProduct = productById.get(mover.productId);
    const listPrice = (anchorProduct?.price ?? anchor.revenue / Math.max(1, anchor.unitsSold)) +
      (moverProduct?.price ?? Math.max(0, mover.revenue / Math.max(1, mover.unitsSold || 1)));
    const totalCost = (anchorProduct?.cost ?? anchor.productCost / Math.max(1, anchor.unitsSold || 1)) +
      (moverProduct?.cost ?? mover.productCost / Math.max(1, mover.unitsSold || 1));
    const protectedDiscountRate = expiringProductIds.has(mover.productId) ? 0.08 : 0.05;
    const estimatedPrice = roundMoney(listPrice * (1 - protectedDiscountRate));
    const estimatedMarginRate = estimatedPrice > 0 ? (estimatedPrice - totalCost) / estimatedPrice : 0;

    if (estimatedMarginRate < 0.18) {
      return;
    }

    usedPairs.add(`${anchor.productId}:${mover.productId}`);
    lines.push({
      actionLabel: 'Crear combo',
      estimatedMarginRate: roundRate(estimatedMarginRate),
      estimatedPrice,
      id: `combo-${anchor.productId}-${mover.productId}`,
      label: `${anchor.productName} + ${mover.productName}`,
      productIds: [anchor.productId, mover.productId],
      productNames: [anchor.productName, mover.productName],
      protectedDiscountRate,
      reason: expiringProductIds.has(mover.productId)
        ? 'Usa margen sano para sacar producto con vencimiento cercano.'
        : 'Combina producto rentable con stock que debe rotar.',
      tone: estimatedMarginRate >= 0.28 ? 'green' : 'yellow',
    });
  });

  return {
    generatedAt: now.toISOString(),
    lines,
    summary: {
      averageMarginRate: lines.length > 0 ? roundRate(lines.reduce((total, line) => total + line.estimatedMarginRate, 0) / lines.length) : 0,
      cashReleaseAmount: roundMoney(lines.reduce((total, line) => {
        const mover = productCategoryProfitabilityReport.products.find((productLine) => productLine.productId === line.productIds[1]);
        return total + (mover?.stockCashTied ?? 0);
      }, 0)),
      comboCount: lines.length,
      expiryComboCount: lines.filter((line) => line.productIds.some((productId) => expiringProductIds.has(productId))).length,
    },
  };
};

export const buildSupplierProductComparatorReport = ({
  now = new Date(),
  purchases,
  supplier360Report,
}: {
  now?: Date;
  purchases: PurchaseEntry[];
  supplier360Report: Supplier360Report;
}): SupplierProductComparatorReport => {
  const supplierByName = new Map(supplier360Report.suppliers.map((supplier) => [supplier.supplierName, supplier]));
  const purchasesByProduct = purchases
    .filter((purchase) => purchase.status === 'received' && purchase.unitCost > 0)
    .reduce<Map<string, PurchaseEntry[]>>((groups, purchase) => {
      groups.set(purchase.productId, [...(groups.get(purchase.productId) ?? []), purchase]);
      return groups;
    }, new Map());
  const lines = [...purchasesByProduct.entries()].flatMap<SupplierProductComparatorLine>(([productId, productPurchases]) => {
    const bySupplier = [...productPurchases.reduce<Map<string, PurchaseEntry[]>>((groups, purchase) => {
      groups.set(purchase.supplierName, [...(groups.get(purchase.supplierName) ?? []), purchase]);
      return groups;
    }, new Map()).entries()];

    if (bySupplier.length < 2) {
      return [];
    }

    const supplierOptions = bySupplier.map(([supplierName, entries]) => {
      const latest = [...entries].sort((first, second) => parseTime(second.receivedAt ?? second.createdAt) - parseTime(first.receivedAt ?? first.createdAt))[0];
      const supplier = supplierByName.get(supplierName);
      const compliancePenalty = supplier ? (1 - supplier.deliveryComplianceRate) * latest.unitCost * 0.08 : latest.unitCost * 0.05;

      return {
        complianceRate: supplier?.deliveryComplianceRate ?? 0,
        productName: latest.productName,
        supplierName,
        unitCost: latest.unitCost,
        weightedCost: latest.unitCost + compliancePenalty,
      };
    }).sort((first, second) => first.weightedCost - second.weightedCost || second.complianceRate - first.complianceRate);
    const best = supplierOptions[0];
    const currentPurchase = [...productPurchases].sort((first, second) => parseTime(second.receivedAt ?? second.createdAt) - parseTime(first.receivedAt ?? first.createdAt))[0];
    const current = supplierOptions.find((option) => option.supplierName === currentPurchase.supplierName) ?? supplierOptions[0];
    const savingAmount = Math.max(0, current.unitCost - best.unitCost);
    const tone: OwnerProfitControlTone =
      savingAmount >= current.unitCost * 0.12 || supplierByName.get(current.supplierName)?.risk === 'red'
        ? 'red'
        : savingAmount > 0
          ? 'yellow'
          : 'green';

    return [{
      bestSupplierName: best.supplierName,
      bestUnitCost: roundMoney(best.unitCost),
      complianceRate: roundRate(best.complianceRate),
      currentSupplierName: current.supplierName,
      currentUnitCost: roundMoney(current.unitCost),
      productId,
      productName: best.productName,
      recommendation: current.supplierName === best.supplierName
        ? 'Mantener proveedor y vigilar costo.'
        : `Comparar con ${best.supplierName} antes de volver a comprar.`,
      savingAmount: roundMoney(savingAmount),
      tone,
    }];
  }).sort((first, second) => second.savingAmount - first.savingAmount || first.productName.localeCompare(second.productName));

  return {
    generatedAt: now.toISOString(),
    lines,
    summary: {
      betterSupplierCount: lines.filter((line) => line.currentSupplierName !== line.bestSupplierName).length,
      potentialSavings: roundMoney(lines.reduce((total, line) => total + line.savingAmount, 0)),
      productCount: lines.length,
      riskSupplierCount: lines.filter((line) => line.tone === 'red').length,
    },
  };
};

export const buildDecisionCashProjectionReport = ({
  now = new Date(),
  pendingDecisionCenterReport,
  projectedCashFlowReport,
}: {
  now?: Date;
  pendingDecisionCenterReport: PendingDecisionCenterReport;
  projectedCashFlowReport: ProjectedCashFlowReport;
}): DecisionCashProjectionReport => {
  const safetyBuffer = projectedCashFlowReport.summary.safetyCashBuffer;
  const baseMinimumCash = projectedCashFlowReport.summary.minimumCash;
  const lines = pendingDecisionCenterReport.decisions
    .filter((decision) => decision.impactAmount > 0)
    .map<DecisionCashProjectionLine>((decision) => {
      const cashAfterDecision = roundMoney(baseMinimumCash - decision.impactAmount);
      const canApprove = cashAfterDecision >= safetyBuffer;

      return {
        canApprove,
        cashAfterDecision,
        decisionType: decision.domain,
        id: `cash-decision-${decision.id}`,
        impactAmount: decision.impactAmount,
        recommendation: canApprove
          ? 'Aprobar si mantiene margen y responsable.'
          : 'No aprobar completo: reducir cantidad, esperar cobros o partir decision.',
        title: decision.title,
        tone: cashAfterDecision < 0 ? 'red' : canApprove ? 'green' : 'yellow',
      };
    })
    .sort((first, second) => first.cashAfterDecision - second.cashAfterDecision);

  return {
    generatedAt: now.toISOString(),
    lines,
    summary: {
      blockedCount: lines.filter((line) => line.tone === 'red').length,
      committedImpactAmount: roundMoney(lines.reduce((total, line) => total + line.impactAmount, 0)),
      decisionCount: lines.length,
      minimumCashAfterDecisions: lines.length > 0 ? Math.min(...lines.map((line) => line.cashAfterDecision)) : baseMinimumCash,
      reviewCount: lines.filter((line) => line.tone === 'yellow').length,
    },
  };
};

export const buildDormantProductsReport = ({
  now = new Date(),
  productCategoryProfitabilityReport,
  products,
  stockMovements,
}: {
  now?: Date;
  productCategoryProfitabilityReport: ProductCategoryProfitabilityReport;
  products: Product[];
  stockMovements: StockMovement[];
}): DormantProductsReport => {
  const profitabilityByProduct = new Map(productCategoryProfitabilityReport.products.map((line) => [line.productId, line]));
  const lastMovementByProduct = stockMovements.reduce<Map<string, StockMovement>>((latestByProduct, movement) => {
    const current = latestByProduct.get(movement.productId);

    if (!current || parseTime(movement.createdAt) > parseTime(current.createdAt)) {
      latestByProduct.set(movement.productId, movement);
    }

    return latestByProduct;
  }, new Map());
  const lines = products
    .filter((product) => product.active && product.stock > 0)
    .map<DormantProductLine | null>((product) => {
      const profitability = profitabilityByProduct.get(product.id);
      const lastMovement = lastMovementByProduct.get(product.id);
      const daysWithoutMovement = lastMovement ? Math.floor((now.getTime() - parseTime(lastMovement.createdAt)) / DAY_MS) : undefined;
      const stockCashTied = profitability?.stockCashTied ?? roundMoney(product.stock * (product.cost ?? product.price * 0.65));
      const hasNoSales = (profitability?.unitsSold ?? product.soldCount ?? 0) <= 0;
      const isDormant = hasNoSales || (daysWithoutMovement ?? 0) >= 30 || profitability?.recommendation === 'liquidate';

      if (!isDormant || stockCashTied <= 0) {
        return null;
      }

      const suggestedAction: DormantProductAction =
        profitability?.recommendation === 'liquidate' || stockCashTied >= 120
          ? 'liquidate'
          : (daysWithoutMovement ?? 0) >= 45
            ? 'return_supplier'
            : hasNoSales
              ? 'promote'
              : 'stop_buying';

      return {
        actionLabel: suggestedAction === 'liquidate'
          ? 'Liquidar'
          : suggestedAction === 'return_supplier'
            ? 'Devolver'
            : suggestedAction === 'promote'
              ? 'Promocionar'
              : 'No comprar',
        daysWithoutMovement,
        productId: product.id,
        productName: product.name,
        reason: hasNoSales
          ? 'Tiene stock, pero no registra venta reciente.'
          : `${daysWithoutMovement} dias sin movimiento.`,
        stock: product.stock,
        stockCashTied,
        suggestedAction,
        tone: suggestedAction === 'liquidate' || suggestedAction === 'return_supplier' ? 'red' : 'yellow',
      };
    })
    .filter((line): line is DormantProductLine => line !== null)
    .sort((first, second) => second.stockCashTied - first.stockCashTied || first.productName.localeCompare(second.productName));

  return {
    generatedAt: now.toISOString(),
    lines,
    summary: {
      cashTiedAmount: roundMoney(lines.reduce((total, line) => total + line.stockCashTied, 0)),
      liquidateCount: lines.filter((line) => line.suggestedAction === 'liquidate').length,
      productCount: lines.length,
      returnCount: lines.filter((line) => line.suggestedAction === 'return_supplier').length,
      stopBuyCount: lines.filter((line) => line.suggestedAction === 'stop_buying').length,
    },
  };
};

const complianceLabels: Record<OperationalSlaFlow, string> = {
  cash_close: 'Cerrar caja',
  claim: 'Resolver reclamos',
  dispatch: 'Despachar',
  new_order: 'Confirmar pedido',
  payment: 'Conciliar pago',
  preparation: 'Preparar',
  purchase: 'Recibir compra',
  supplier: 'Resolver proveedor',
};

export const buildOperationalComplianceMonitorReport = ({
  now = new Date(),
  operationalEventLedgerReport,
  operationalSlaReport,
}: {
  now?: Date;
  operationalEventLedgerReport: OperationalEventLedgerReport;
  operationalSlaReport: OperationalSlaReport;
}): OperationalComplianceMonitorReport => {
  const flows = Object.keys(complianceLabels) as OperationalSlaFlow[];
  const completedByFlow: Partial<Record<OperationalSlaFlow, number>> = {
    cash_close: operationalEventLedgerReport.summary.cashClosedCount,
    claim: operationalEventLedgerReport.summary.claimOpenedCount,
    dispatch: operationalEventLedgerReport.summary.stockDeductedCount,
    new_order: operationalEventLedgerReport.summary.orderCreatedCount,
    payment: operationalEventLedgerReport.summary.paymentValidatedCount,
    preparation: operationalEventLedgerReport.summary.stockDeductedCount,
    purchase: operationalEventLedgerReport.summary.purchaseReceivedCount,
    supplier: operationalEventLedgerReport.summary.purchaseReceivedCount,
  };
  const lines = flows.map<OperationalComplianceMonitorLine>((flow) => {
    const flowLines = operationalSlaReport.lines.filter((line) => line.flow === flow);
    const breachedCount = flowLines.filter((line) => line.status === 'breached').length;
    const dueSoonCount = flowLines.filter((line) => line.status === 'due_soon').length;

    return {
      breachedCount,
      completedSignalCount: completedByFlow[flow] ?? 0,
      dueSoonCount,
      flow,
      label: complianceLabels[flow],
      recommendation: breachedCount > 0
        ? 'Resolver vencidos y reasignar responsable.'
        : dueSoonCount > 0
          ? 'Atender antes de romper SLA.'
          : 'Mantener ritmo operativo.',
      tone: breachedCount > 0 ? 'red' : dueSoonCount > 0 ? 'yellow' : 'green',
    };
  }).sort((first, second) =>
    second.breachedCount - first.breachedCount ||
    second.dueSoonCount - first.dueSoonCount ||
    first.label.localeCompare(second.label),
  );

  return {
    generatedAt: now.toISOString(),
    lines,
    summary: {
      breachedCount: operationalSlaReport.summary.breachedCount,
      dueSoonCount: operationalSlaReport.summary.dueSoonCount,
      estimatedPenalty: operationalSlaReport.summary.estimatedPenalty,
      flowCount: lines.length,
    },
  };
};

export const buildDependencyRiskReport = ({
  now = new Date(),
  orders,
  purchases,
}: {
  now?: Date;
  orders: AdminOrder[];
  purchases: PurchaseEntry[];
}): DependencyRiskReport => {
  const totalRevenue = orders.reduce((total, order) => total + Math.max(0, order.total), 0);
  const revenueByCustomer = orders.reduce<Map<string, { amount: number; label: string }>>((groups, order) => {
    const key = normalizePhone(order.customerPhone);
    const current = groups.get(key) ?? { amount: 0, label: order.customerName };

    groups.set(key, { ...current, amount: current.amount + Math.max(0, order.total) });
    return groups;
  }, new Map());
  const revenueByProduct = orders.reduce<Map<string, { amount: number; label: string }>>((groups, order) => {
    const subtotal = getOrderSubtotal(order);

    order.items.forEach((item) => {
      const amount = subtotal > 0 ? order.total * ((item.price * item.quantity) / subtotal) : item.price * item.quantity;
      const current = groups.get(item.productId) ?? { amount: 0, label: item.productName };

      groups.set(item.productId, { ...current, amount: current.amount + amount });
    });
    return groups;
  }, new Map());
  const totalPurchaseAmount = purchases.reduce((total, purchase) => total + purchase.quantity * purchase.unitCost, 0);
  const purchaseBySupplier = purchases.reduce<Map<string, { amount: number; label: string }>>((groups, purchase) => {
    const current = groups.get(purchase.supplierName) ?? { amount: 0, label: purchase.supplierName };

    groups.set(purchase.supplierName, {
      ...current,
      amount: current.amount + purchase.quantity * purchase.unitCost,
    });
    return groups;
  }, new Map());
  const topOf = (groups: Map<string, { amount: number; label: string }>) =>
    [...groups.values()].sort((first, second) => second.amount - first.amount)[0];
  const createLine = (
    kind: DependencyRiskKind,
    top: { amount: number; label: string } | undefined,
    total: number,
    action: string,
  ): DependencyRiskLine | null => {
    if (!top || total <= 0) {
      return null;
    }

    const shareRate = top.amount / total;

    if (shareRate < 0.28) {
      return null;
    }

    return {
      action,
      amount: roundMoney(top.amount),
      detail: `${Math.round(shareRate * 100)}% concentrado en ${top.label}.`,
      kind,
      label: top.label,
      shareRate: roundRate(shareRate),
      tone: shareRate >= 0.45 ? 'red' : 'yellow',
    };
  };
  const lines = [
    createLine('customer', topOf(revenueByCustomer), totalRevenue, 'Diversificar ventas y recuperar clientes medianos.'),
    createLine('product', topOf(revenueByProduct), totalRevenue, 'Crear sustitutos y combos para bajar dependencia.'),
    createLine('supplier', topOf(purchaseBySupplier), totalPurchaseAmount, 'Homologar proveedor alternativo antes de negociar.'),
  ].filter((line): line is DependencyRiskLine => line !== null);

  return {
    generatedAt: now.toISOString(),
    lines,
    summary: {
      riskCount: lines.length,
      topCustomerShare: lines.find((line) => line.kind === 'customer')?.shareRate ?? 0,
      topProductShare: lines.find((line) => line.kind === 'product')?.shareRate ?? 0,
      topSupplierShare: lines.find((line) => line.kind === 'supplier')?.shareRate ?? 0,
    },
  };
};

export const buildOwnerWeeklySummaryReport = ({
  dependencyRiskReport,
  hiddenLossCenterReport,
  now = new Date(),
  operationalComplianceMonitorReport,
  productCategoryProfitabilityReport,
  recurringClaimsReport,
  riskyOrderDetectorReport,
  smartPricingControlReport,
  supplierProductComparatorReport,
}: {
  dependencyRiskReport: DependencyRiskReport;
  hiddenLossCenterReport: HiddenLossCenterReport;
  now?: Date;
  operationalComplianceMonitorReport: OperationalComplianceMonitorReport;
  productCategoryProfitabilityReport: ProductCategoryProfitabilityReport;
  recurringClaimsReport: RecurringClaimsReport;
  riskyOrderDetectorReport: RiskyOrderDetectorReport;
  smartPricingControlReport: SmartPricingControlReport;
  supplierProductComparatorReport: SupplierProductComparatorReport;
}): OwnerWeeklySummaryReport => {
  const pushProducts = productCategoryProfitabilityReport.products
    .filter((line) => line.recommendation === 'push')
    .slice(0, 3)
    .map((line) => line.productName);
  const lines: OwnerWeeklySummaryLine[] = [
    {
      actionLabel: hiddenLossCenterReport.summary.totalAmount > 0 ? 'Cerrar fugas' : 'Mantener',
      area: 'cash',
      detail: `${roundMoney(hiddenLossCenterReport.summary.totalAmount)} en perdidas ocultas detectadas.`,
      id: 'weekly-hidden-losses',
      title: 'Donde se perdio dinero',
      tone: hiddenLossCenterReport.summary.totalAmount >= 100 ? 'red' : hiddenLossCenterReport.summary.totalAmount > 0 ? 'yellow' : 'green',
    },
    {
      actionLabel: smartPricingControlReport.summary.raiseNowCount > 0 ? 'Subir precios' : 'Revisar',
      area: 'products',
      detail: `${smartPricingControlReport.summary.raiseNowCount} producto(s) requieren subida urgente de precio.`,
      id: 'weekly-pricing',
      title: 'Margen que se esta deteriorando',
      tone: smartPricingControlReport.summary.raiseNowCount > 0 ? 'red' : smartPricingControlReport.summary.reviewCount > 0 ? 'yellow' : 'green',
    },
    {
      actionLabel: riskyOrderDetectorReport.summary.highRiskCount > 0 ? 'Atender pedidos' : 'Mantener',
      area: 'operations',
      detail: `${riskyOrderDetectorReport.summary.highRiskCount} pedido(s) de alto riesgo y ${recurringClaimsReport.summary.patternCount} patron(es) de reclamo.`,
      id: 'weekly-orders-claims',
      title: 'Que empeoro en operacion',
      tone: riskyOrderDetectorReport.summary.highRiskCount > 0 || recurringClaimsReport.summary.patternCount >= 3 ? 'red' : 'yellow',
    },
    {
      actionLabel: pushProducts.length > 0 ? 'Promocionar' : 'Medir',
      area: 'products',
      detail: pushProducts.length > 0 ? pushProducts.join(', ') : 'Sin producto claramente ganador esta semana.',
      id: 'weekly-products-winning',
      title: 'Productos que ganaron fuerza',
      tone: pushProducts.length > 0 ? 'green' : 'yellow',
    },
    {
      actionLabel: supplierProductComparatorReport.summary.potentialSavings > 0 ? 'Comparar proveedor' : 'Mantener',
      area: 'suppliers',
      detail: `${roundMoney(supplierProductComparatorReport.summary.potentialSavings)} de ahorro potencial y ${dependencyRiskReport.summary.riskCount} dependencia(s).`,
      id: 'weekly-suppliers',
      title: 'Decision de compras',
      tone: dependencyRiskReport.summary.riskCount > 0 ? 'yellow' : 'green',
    },
    {
      actionLabel: operationalComplianceMonitorReport.summary.breachedCount > 0 ? 'Reasignar equipo' : 'Mantener ritmo',
      area: 'operations',
      detail: `${operationalComplianceMonitorReport.summary.breachedCount} SLA vencido(s), penalidad estimada ${roundMoney(operationalComplianceMonitorReport.summary.estimatedPenalty)}.`,
      id: 'weekly-compliance',
      title: 'Cumplimiento operativo',
      tone: operationalComplianceMonitorReport.summary.breachedCount > 0 ? 'red' : operationalComplianceMonitorReport.summary.dueSoonCount > 0 ? 'yellow' : 'green',
    },
  ];
  const headline = hiddenLossCenterReport.summary.totalAmount > 0 || riskyOrderDetectorReport.summary.highRiskCount > 0
    ? 'La semana pide cerrar fugas antes de crecer.'
    : 'La semana esta controlada; crecer con margen protegido.';

  return {
    generatedAt: now.toISOString(),
    headline,
    lines,
    summary: {
      claimPatternCount: recurringClaimsReport.summary.patternCount,
      decisionCount: lines.filter((line) => line.tone !== 'green').length,
      lossAmount: hiddenLossCenterReport.summary.totalAmount,
      netProfit: productCategoryProfitabilityReport.summary.totalNetProfit,
      riskyOrderCount: riskyOrderDetectorReport.summary.highRiskCount,
    },
  };
};
