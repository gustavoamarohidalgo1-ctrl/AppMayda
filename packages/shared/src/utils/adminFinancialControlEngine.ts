import type { AdminOrder } from '../services/adminOrderService';
import type { StockMovement } from '../services/inventoryService';
import type { Product } from '../types/shop';
import { normalizeStoreId } from './multiStore';

export type FinancialControlTone = 'green' | 'red' | 'yellow';
export type FinancialControlSeverity = 'critical' | 'high' | 'low' | 'medium';

export type InventoryLedgerMovementType =
  | 'adjustment'
  | 'count'
  | 'purchase'
  | 'return'
  | 'sale'
  | 'shrinkage'
  | 'transfer';

export type InventoryLedgerEntry = {
  actor?: string;
  createdAt: string;
  id: string;
  movementType: InventoryLedgerMovementType;
  productId: string;
  productName: string;
  quantity: number;
  referenceId?: string;
  referenceType?: 'cash_close' | 'count' | 'manual' | 'order' | 'purchase' | 'return' | 'transfer';
  runningStock: number;
  storeId: string;
  unitCost: number;
  valueDelta: number;
};

export type InventoryLedgerReport = {
  generatedAt: string;
  lines: InventoryLedgerEntry[];
  summary: {
    adjustmentCount: number;
    endingStockValue: number;
    negativeStockCount: number;
    totalEntries: number;
    totalShrinkageValue: number;
  };
  tone: FinancialControlTone;
};

export type InventoryLotInput = {
  expiresAt?: string;
  id: string;
  productId: string;
  quantity: number;
  receivedAt: string;
  unitCost: number;
};

export type InventoryValuationLine = {
  averageCost: number;
  expectedMarginAmount: number;
  expectedMarginRate: number | null;
  expiryLossEstimate: number;
  fifoCost: number;
  id: string;
  lastCost: number;
  productId: string;
  productName: string;
  quantity: number;
  risk: FinancialControlTone;
  storeId: string;
  valuationAmount: number;
};

export type InventoryValuationReport = {
  generatedAt: string;
  lines: InventoryValuationLine[];
  summary: {
    atRiskProductCount: number;
    expectedMarginAmount: number;
    expiryLossEstimate: number;
    productCount: number;
    totalInventoryValue: number;
  };
};

export type CostCenterDimension =
  | 'campaign'
  | 'category'
  | 'channel'
  | 'delivery'
  | 'provider'
  | 'seller'
  | 'store';

export type CostCenterEntry = {
  amount: number;
  businessDate: string;
  dimension: CostCenterDimension;
  id: string;
  label: string;
  source: 'claim' | 'delivery' | 'expense' | 'order' | 'promotion' | 'purchase';
};

export type CostCenterLine = {
  cost: number;
  dimension: CostCenterDimension;
  id: string;
  label: string;
  marginRate: number | null;
  profit: number;
  revenue: number;
  risk: FinancialControlTone;
};

export type CostCenterReport = {
  generatedAt: string;
  lines: CostCenterLine[];
  summary: {
    lossCenterCount: number;
    totalCost: number;
    totalProfit: number;
    totalRevenue: number;
  };
};

export type ProductProfitabilityLine = {
  claimCost: number;
  deliveryCost: number;
  discountAmount: number;
  grossRevenue: number;
  id: string;
  netProfit: number;
  productCost: number;
  productId: string;
  productName: string;
  realMarginRate: number | null;
  risk: FinancialControlTone;
  rotationUnits: number;
  shrinkageCost: number;
  soldUnits: number;
  storeId: string;
};

export type ProductProfitabilityReport = {
  generatedAt: string;
  lines: ProductProfitabilityLine[];
  summary: {
    lowMarginProductCount: number;
    negativeProfitProductCount: number;
    productCount: number;
    totalNetProfit: number;
    totalRevenue: number;
  };
};

export type CashFlowCommitment = {
  amount: number;
  dateKey: string;
  id: string;
  label: string;
  type: 'delivery' | 'fixed_expense' | 'payable' | 'promotion' | 'purchase' | 'receivable';
};

export type ProjectedCashControlLine = {
  dateKey: string;
  incoming: number;
  outgoing: number;
  projectedCash: number;
  risk: FinancialControlTone;
  safetyGap: number;
};

export type ProjectedCashControlReport = {
  generatedAt: string;
  lines: ProjectedCashControlLine[];
  summary: {
    finalCash: number;
    forecastDays: number;
    minimumCash: number;
    redDayCount: number;
    safetyCashBuffer: number;
    yellowDayCount: number;
  };
};

export type GoalMetric =
  | 'claims'
  | 'margin'
  | 'payment_reconciliation'
  | 'punctuality'
  | 'sales'
  | 'stock_accuracy';

export type TeamGoal = {
  actualValue: number;
  bonusAmount: number;
  id: string;
  metric: GoalMetric;
  ownerId: string;
  ownerLabel: string;
  periodEnd: string;
  periodStart: string;
  storeId?: string;
  targetValue: number;
};

export type GoalsBonusLine = {
  bonusEarned: number;
  id: string;
  metric: GoalMetric;
  ownerId: string;
  ownerLabel: string;
  progressRate: number;
  risk: FinancialControlTone;
  targetGap: number;
};

export type GoalsBonusReport = {
  generatedAt: string;
  lines: GoalsBonusLine[];
  summary: {
    atRiskGoalCount: number;
    earnedBonusAmount: number;
    goalCount: number;
    projectedBonusAmount: number;
  };
};

export type EmergencySignal = {
  detail: string;
  id: string;
  severity: FinancialControlSeverity;
  type: 'cash_critical' | 'excess_orders' | 'offline' | 'stock_unstable' | 'supabase_down';
};

export type EmergencyModeReport = {
  generatedAt: string;
  recommendedRestrictions: string[];
  signals: EmergencySignal[];
  summary: {
    active: boolean;
    criticalSignalCount: number;
    highSignalCount: number;
    mode: 'critical' | 'normal' | 'restricted';
  };
};

export type DuplicateEntityType = 'customer' | 'order' | 'payment' | 'product' | 'proof';

export type DuplicateCandidate = {
  detail: string;
  entityType: DuplicateEntityType;
  id: string;
  primaryId: string;
  score: number;
  secondaryId: string;
  suggestedAction: 'merge' | 'review' | 'block';
};

export type DuplicateControlReport = {
  generatedAt: string;
  lines: DuplicateCandidate[];
  summary: {
    blockCount: number;
    mergeCount: number;
    reviewCount: number;
    totalCandidates: number;
  };
};

export type AdminFinancialControlSnapshotKind =
  | 'cost_center'
  | 'duplicate_control'
  | 'emergency_mode'
  | 'goals_bonus'
  | 'inventory_ledger'
  | 'inventory_valuation'
  | 'product_profitability'
  | 'projected_cash_control';

export type AdminFinancialControlSnapshot = {
  generatedAt: string;
  id: string;
  kind: AdminFinancialControlSnapshotKind;
  lines: unknown[];
  metadata: Record<string, unknown>;
  storeId: string;
  summary: Record<string, unknown>;
};

const DAY_MS = 24 * 60 * 60 * 1000;

const roundMoney = (value: number) => Math.round(value * 100) / 100;
const roundRate = (value: number) => Math.round(value * 1000) / 1000;

const parseTime = (value?: string) => {
  const parsed = Date.parse(value ?? '');

  return Number.isNaN(parsed) ? 0 : parsed;
};

const toDateKey = (date: Date) =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;

const getDaysUntil = (dateValue: string | undefined, now: Date) => {
  const timestamp = parseTime(dateValue);

  return timestamp > 0 ? Math.floor((timestamp - now.getTime()) / DAY_MS) : null;
};

const getOrderRevenue = (order: AdminOrder) => Math.max(0, order.subtotal ?? order.total - (order.deliveryFee ?? 0));

const getProductCost = (productsById: Map<string, Product>, productId: string, fallback = 0) =>
  Math.max(0, productsById.get(productId)?.cost ?? fallback);

const getLineRevenue = (line: AdminOrder['items'][number]) => Math.max(0, line.price * line.quantity);

const getLineDiscountShare = (order: AdminOrder, lineRevenue: number) => {
  const subtotal = Math.max(0, order.subtotal ?? order.items.reduce((total, item) => total + getLineRevenue(item), 0));

  if (subtotal <= 0) {
    return 0;
  }

  return Math.max(0, order.discount ?? 0) * (lineRevenue / subtotal);
};

const getLineDeliveryShare = (order: AdminOrder, lineRevenue: number) => {
  const subtotal = Math.max(0, order.subtotal ?? order.items.reduce((total, item) => total + getLineRevenue(item), 0));

  if (subtotal <= 0) {
    return 0;
  }

  return Math.max(0, order.deliveryFee ?? 0) * (lineRevenue / subtotal);
};

const getSimilarity = (first: string, second: string) => {
  const normalize = (value: string) => value.toLowerCase().replace(/[^a-z0-9]+/g, '');
  const a = normalize(first);
  const b = normalize(second);

  if (!a || !b) {
    return 0;
  }

  if (a === b) {
    return 1;
  }

  if (a.includes(b) || b.includes(a)) {
    return 0.82;
  }

  const tokensA = new Set(first.toLowerCase().split(/\s+/).filter(Boolean));
  const tokensB = new Set(second.toLowerCase().split(/\s+/).filter(Boolean));
  const intersection = [...tokensA].filter((token) => tokensB.has(token)).length;
  const union = new Set([...tokensA, ...tokensB]).size;

  return union > 0 ? intersection / union : 0;
};

const getToneFromMargin = (marginRate: number | null): FinancialControlTone => {
  if (marginRate === null) {
    return 'yellow';
  }

  if (marginRate < 0.12) {
    return 'red';
  }

  if (marginRate < 0.22) {
    return 'yellow';
  }

  return 'green';
};

const getSnapshotLines = (report: FinancialControlReportInput): unknown[] => {
  if ('lines' in report && Array.isArray(report.lines)) {
    return report.lines;
  }

  if ('signals' in report && Array.isArray(report.signals)) {
    return report.signals;
  }

  return [];
};

type FinancialControlReportInput =
  | CostCenterReport
  | DuplicateControlReport
  | EmergencyModeReport
  | GoalsBonusReport
  | InventoryLedgerReport
  | InventoryValuationReport
  | ProductProfitabilityReport
  | ProjectedCashControlReport;

export const buildInventoryLedgerReport = ({
  manualEntries = [],
  now = new Date(),
  orders = [],
  products = [],
  stockMovements = [],
  storeId,
}: {
  manualEntries?: InventoryLedgerEntry[];
  now?: Date;
  orders?: AdminOrder[];
  products?: Product[];
  stockMovements?: StockMovement[];
  storeId?: string;
}): InventoryLedgerReport => {
  const productsById = new Map(products.map((product) => [product.id, product]));
  const scopedStoreId = normalizeStoreId(storeId);
  const generatedEntries: InventoryLedgerEntry[] = [];

  orders
    .filter((order) => order.status !== 'cancelled')
    .forEach((order) => {
      order.items.forEach((line, index) => {
        const product = productsById.get(line.productId);
        const unitCost = getProductCost(productsById, line.productId);

        generatedEntries.push({
          createdAt: order.createdAt,
          id: `ledger-sale-${order.id}-${line.productId}-${index}`,
          movementType: 'sale',
          productId: line.productId,
          productName: line.productName,
          quantity: -Math.abs(line.quantity),
          referenceId: order.id,
          referenceType: 'order',
          runningStock: Math.max(0, product?.stock ?? 0),
          storeId: normalizeStoreId(order.storeId ?? product?.storeId ?? scopedStoreId),
          unitCost,
          valueDelta: roundMoney(-Math.abs(line.quantity) * unitCost),
        });
      });
    });

  stockMovements.forEach((movement) => {
    const unitCost = getProductCost(productsById, movement.productId);
    const movementType: InventoryLedgerMovementType =
      movement.type === 'entry'
        ? 'purchase'
        : movement.type === 'restore'
          ? 'return'
          : /merma|perdida|robo|venc/i.test(movement.reason)
            ? 'shrinkage'
            : /conteo|inventario fisico/i.test(movement.reason)
              ? 'count'
              : 'adjustment';

    generatedEntries.push({
      createdAt: movement.createdAt,
      id: `ledger-stock-${movement.id}`,
      movementType,
      productId: movement.productId,
      productName: movement.productName,
      quantity: movement.quantity,
      referenceId: movement.id,
      referenceType: movementType === 'count' ? 'count' : 'manual',
      runningStock: movement.nextStock,
      storeId: normalizeStoreId(movement.storeId ?? productsById.get(movement.productId)?.storeId ?? scopedStoreId),
      unitCost,
      valueDelta: roundMoney(movement.quantity * unitCost),
    });
  });

  const lines = [...manualEntries, ...generatedEntries]
    .filter((entry) => normalizeStoreId(entry.storeId) === scopedStoreId)
    .sort((first, second) => parseTime(first.createdAt) - parseTime(second.createdAt) || first.id.localeCompare(second.id));
  const endingStockValue = products
    .filter((product) => normalizeStoreId(product.storeId) === scopedStoreId)
    .reduce((total, product) => total + Math.max(0, product.stock) * Math.max(0, product.cost ?? 0), 0);
  const totalShrinkageValue = lines
    .filter((entry) => entry.movementType === 'shrinkage')
    .reduce((total, entry) => total + Math.abs(entry.valueDelta), 0);
  const negativeStockCount = lines.filter((entry) => entry.runningStock < 0).length;

  return {
    generatedAt: now.toISOString(),
    lines,
    summary: {
      adjustmentCount: lines.filter((entry) => entry.movementType === 'adjustment').length,
      endingStockValue: roundMoney(endingStockValue),
      negativeStockCount,
      totalEntries: lines.length,
      totalShrinkageValue: roundMoney(totalShrinkageValue),
    },
    tone: negativeStockCount > 0 || totalShrinkageValue >= 100 ? 'red' : lines.length > 0 ? 'yellow' : 'green',
  };
};

export const buildInventoryValuationReport = ({
  lots = [],
  now = new Date(),
  products,
  storeId,
}: {
  lots?: InventoryLotInput[];
  now?: Date;
  products: Product[];
  storeId?: string;
}): InventoryValuationReport => {
  const normalizedStoreId = normalizeStoreId(storeId);
  const lines = products
    .filter((product) => product.active && normalizeStoreId(product.storeId) === normalizedStoreId)
    .map<InventoryValuationLine>((product) => {
      const productLots = lots
        .filter((lot) => lot.productId === product.id)
        .sort((first, second) => parseTime(first.receivedAt) - parseTime(second.receivedAt));
      const totalLotQuantity = productLots.reduce((total, lot) => total + Math.max(0, lot.quantity), 0);
      const totalLotValue = productLots.reduce((total, lot) => total + Math.max(0, lot.quantity) * Math.max(0, lot.unitCost), 0);
      const averageCost = totalLotQuantity > 0 ? totalLotValue / totalLotQuantity : Math.max(0, product.cost ?? 0);
      const fifoCost = productLots[0]?.unitCost ?? averageCost;
      const lastCost = productLots.at(-1)?.unitCost ?? Math.max(0, product.cost ?? averageCost);
      const valuationUnitCost = averageCost || lastCost || fifoCost;
      const valuationAmount = product.stock * valuationUnitCost;
      const expectedMarginAmount = product.stock * Math.max(0, product.price - valuationUnitCost);
      const expectedMarginRate = product.price > 0 ? (product.price - valuationUnitCost) / product.price : null;
      const expiryLossEstimate = productLots.reduce((total, lot) => {
        const daysUntilExpiry = getDaysUntil(lot.expiresAt, now);

        if (daysUntilExpiry === null || daysUntilExpiry > 30) {
          return total;
        }

        const riskRate = daysUntilExpiry <= 0 ? 1 : daysUntilExpiry <= 7 ? 0.5 : 0.2;
        return total + lot.quantity * lot.unitCost * riskRate;
      }, 0);
      const marginTone = getToneFromMargin(expectedMarginRate);
      const risk: FinancialControlTone =
        expiryLossEstimate >= valuationAmount * 0.2 || marginTone === 'red'
          ? 'red'
          : expiryLossEstimate > 0 || marginTone === 'yellow'
            ? 'yellow'
            : 'green';

      return {
        averageCost: roundMoney(averageCost),
        expectedMarginAmount: roundMoney(expectedMarginAmount),
        expectedMarginRate: expectedMarginRate === null ? null : roundRate(expectedMarginRate),
        expiryLossEstimate: roundMoney(expiryLossEstimate),
        fifoCost: roundMoney(fifoCost),
        id: `valuation-${product.id}`,
        lastCost: roundMoney(lastCost),
        productId: product.id,
        productName: product.name,
        quantity: product.stock,
        risk,
        storeId: normalizeStoreId(product.storeId),
        valuationAmount: roundMoney(valuationAmount),
      };
    })
    .sort((first, second) => second.valuationAmount - first.valuationAmount || first.productName.localeCompare(second.productName));

  return {
    generatedAt: now.toISOString(),
    lines,
    summary: {
      atRiskProductCount: lines.filter((line) => line.risk === 'red' || line.risk === 'yellow').length,
      expectedMarginAmount: roundMoney(lines.reduce((total, line) => total + line.expectedMarginAmount, 0)),
      expiryLossEstimate: roundMoney(lines.reduce((total, line) => total + line.expiryLossEstimate, 0)),
      productCount: lines.length,
      totalInventoryValue: roundMoney(lines.reduce((total, line) => total + line.valuationAmount, 0)),
    },
  };
};

export const buildCostCenterReport = ({
  entries = [],
  now = new Date(),
  orders = [],
  products = [],
}: {
  entries?: CostCenterEntry[];
  now?: Date;
  orders?: AdminOrder[];
  products?: Product[];
}): CostCenterReport => {
  const productsById = new Map(products.map((product) => [product.id, product]));
  const bucket = new Map<string, CostCenterLine>();

  const addAmount = ({
    amount,
    dimension,
    label,
    source,
  }: {
    amount: number;
    dimension: CostCenterDimension;
    label: string;
    source: 'cost' | 'revenue';
  }) => {
    const id = `${dimension}-${label.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'sin-etiqueta'}`;
    const current = bucket.get(id) ?? {
      cost: 0,
      dimension,
      id,
      label,
      marginRate: null,
      profit: 0,
      revenue: 0,
      risk: 'green' as FinancialControlTone,
    };

    if (source === 'revenue') {
      current.revenue += Math.max(0, amount);
    } else {
      current.cost += Math.max(0, amount);
    }

    current.profit = current.revenue - current.cost;
    current.marginRate = current.revenue > 0 ? current.profit / current.revenue : null;
    current.risk = current.profit < 0 ? 'red' : getToneFromMargin(current.marginRate);
    bucket.set(id, current);
  };

  orders
    .filter((order) => order.status !== 'cancelled')
    .forEach((order) => {
      const revenue = getOrderRevenue(order);
      addAmount({
        amount: revenue,
        dimension: 'channel',
        label: order.deliveryMethod,
        source: 'revenue',
      });
      addAmount({
        amount: order.deliveryFee ?? 0,
        dimension: 'delivery',
        label: order.deliveryZoneId ?? order.deliveryMethod,
        source: 'cost',
      });
      addAmount({
        amount: revenue,
        dimension: 'store',
        label: normalizeStoreId(order.storeId),
        source: 'revenue',
      });
      order.items.forEach((line) => {
        const product = productsById.get(line.productId);
        const cost = getProductCost(productsById, line.productId) * line.quantity;

        addAmount({
          amount: getLineRevenue(line),
          dimension: 'category',
          label: product?.categoryId ?? 'sin-categoria',
          source: 'revenue',
        });
        addAmount({
          amount: cost,
          dimension: 'category',
          label: product?.categoryId ?? 'sin-categoria',
          source: 'cost',
        });
      });
    });

  entries.forEach((entry) => {
    addAmount({
      amount: Math.abs(entry.amount),
      dimension: entry.dimension,
      label: entry.label,
      source: entry.amount >= 0 && entry.source === 'order' ? 'revenue' : 'cost',
    });
  });

  const lines = [...bucket.values()]
    .map((line) => ({
      ...line,
      cost: roundMoney(line.cost),
      marginRate: line.marginRate === null ? null : roundRate(line.marginRate),
      profit: roundMoney(line.profit),
      revenue: roundMoney(line.revenue),
    }))
    .sort((first, second) => first.profit - second.profit || first.label.localeCompare(second.label));

  return {
    generatedAt: now.toISOString(),
    lines,
    summary: {
      lossCenterCount: lines.filter((line) => line.profit < 0 || line.risk === 'red').length,
      totalCost: roundMoney(lines.reduce((total, line) => total + line.cost, 0)),
      totalProfit: roundMoney(lines.reduce((total, line) => total + line.profit, 0)),
      totalRevenue: roundMoney(lines.reduce((total, line) => total + line.revenue, 0)),
    },
  };
};

export const buildProductProfitabilityReport = ({
  claimCostByProductId = {},
  now = new Date(),
  orders = [],
  products = [],
  shrinkageCostByProductId = {},
  storeId,
}: {
  claimCostByProductId?: Record<string, number>;
  now?: Date;
  orders?: AdminOrder[];
  products?: Product[];
  shrinkageCostByProductId?: Record<string, number>;
  storeId?: string;
}): ProductProfitabilityReport => {
  const normalizedStoreId = normalizeStoreId(storeId);
  const productsById = new Map(products.map((product) => [product.id, product]));
  const linesByProductId = new Map<string, ProductProfitabilityLine>();

  products
    .filter((product) => normalizeStoreId(product.storeId) === normalizedStoreId)
    .forEach((product) => {
      linesByProductId.set(product.id, {
        claimCost: Math.max(0, claimCostByProductId[product.id] ?? 0),
        deliveryCost: 0,
        discountAmount: 0,
        grossRevenue: 0,
        id: `profit-${product.id}`,
        netProfit: 0,
        productCost: 0,
        productId: product.id,
        productName: product.name,
        realMarginRate: null,
        risk: 'yellow',
        rotationUnits: product.soldCount ?? 0,
        shrinkageCost: Math.max(0, shrinkageCostByProductId[product.id] ?? 0),
        soldUnits: 0,
        storeId: normalizeStoreId(product.storeId),
      });
    });

  orders
    .filter((order) => order.status !== 'cancelled' && normalizeStoreId(order.storeId) === normalizedStoreId)
    .forEach((order) => {
      order.items.forEach((line) => {
        const product = productsById.get(line.productId);
        const existing = linesByProductId.get(line.productId) ?? {
          claimCost: Math.max(0, claimCostByProductId[line.productId] ?? 0),
          deliveryCost: 0,
          discountAmount: 0,
          grossRevenue: 0,
          id: `profit-${line.productId}`,
          netProfit: 0,
          productCost: 0,
          productId: line.productId,
          productName: line.productName,
          realMarginRate: null,
          risk: 'yellow' as FinancialControlTone,
          rotationUnits: 0,
          shrinkageCost: Math.max(0, shrinkageCostByProductId[line.productId] ?? 0),
          soldUnits: 0,
          storeId: normalizeStoreId(order.storeId ?? product?.storeId),
        };
        const lineRevenue = getLineRevenue(line);

        existing.grossRevenue += lineRevenue;
        existing.productCost += getProductCost(productsById, line.productId) * line.quantity;
        existing.discountAmount += getLineDiscountShare(order, lineRevenue);
        existing.deliveryCost += getLineDeliveryShare(order, lineRevenue);
        existing.soldUnits += line.quantity;
        existing.rotationUnits = Math.max(existing.rotationUnits, existing.soldUnits);
        linesByProductId.set(line.productId, existing);
      });
    });

  const lines = [...linesByProductId.values()]
    .map<ProductProfitabilityLine>((line) => {
      const netProfit = line.grossRevenue - line.productCost - line.discountAmount - line.deliveryCost - line.claimCost - line.shrinkageCost;
      const realMarginRate = line.grossRevenue > 0 ? netProfit / line.grossRevenue : null;

      return {
        ...line,
        claimCost: roundMoney(line.claimCost),
        deliveryCost: roundMoney(line.deliveryCost),
        discountAmount: roundMoney(line.discountAmount),
        grossRevenue: roundMoney(line.grossRevenue),
        netProfit: roundMoney(netProfit),
        productCost: roundMoney(line.productCost),
        realMarginRate: realMarginRate === null ? null : roundRate(realMarginRate),
        risk: netProfit < 0 ? 'red' : getToneFromMargin(realMarginRate),
        shrinkageCost: roundMoney(line.shrinkageCost),
      };
    })
    .sort((first, second) => first.netProfit - second.netProfit || first.productName.localeCompare(second.productName));

  return {
    generatedAt: now.toISOString(),
    lines,
    summary: {
      lowMarginProductCount: lines.filter((line) => line.risk === 'yellow').length,
      negativeProfitProductCount: lines.filter((line) => line.netProfit < 0 || line.risk === 'red').length,
      productCount: lines.length,
      totalNetProfit: roundMoney(lines.reduce((total, line) => total + line.netProfit, 0)),
      totalRevenue: roundMoney(lines.reduce((total, line) => total + line.grossRevenue, 0)),
    },
  };
};

export const buildProjectedCashControlReport = ({
  commitments = [],
  currentCash,
  forecastDays = 7,
  now = new Date(),
  safetyCashBuffer = 250,
}: {
  commitments?: CashFlowCommitment[];
  currentCash: number;
  forecastDays?: number;
  now?: Date;
  safetyCashBuffer?: number;
}): ProjectedCashControlReport => {
  let runningCash = currentCash;
  const lines = Array.from({ length: forecastDays }).map<ProjectedCashControlLine>((_, index) => {
    const dateKey = toDateKey(new Date(now.getTime() + index * DAY_MS));
    const dayCommitments = commitments.filter((commitment) => commitment.dateKey === dateKey);
    const incoming = dayCommitments
      .filter((commitment) => commitment.type === 'receivable')
      .reduce((total, commitment) => total + Math.max(0, commitment.amount), 0);
    const outgoing = dayCommitments
      .filter((commitment) => commitment.type !== 'receivable')
      .reduce((total, commitment) => total + Math.max(0, commitment.amount), 0);

    runningCash += incoming - outgoing;

    return {
      dateKey,
      incoming: roundMoney(incoming),
      outgoing: roundMoney(outgoing),
      projectedCash: roundMoney(runningCash),
      risk: runningCash < 0 ? 'red' : runningCash < safetyCashBuffer ? 'yellow' : 'green',
      safetyGap: roundMoney(runningCash - safetyCashBuffer),
    };
  });
  const minimumCash = Math.min(...lines.map((line) => line.projectedCash));

  return {
    generatedAt: now.toISOString(),
    lines,
    summary: {
      finalCash: roundMoney(lines.at(-1)?.projectedCash ?? currentCash),
      forecastDays,
      minimumCash: roundMoney(minimumCash),
      redDayCount: lines.filter((line) => line.risk === 'red').length,
      safetyCashBuffer,
      yellowDayCount: lines.filter((line) => line.risk === 'yellow').length,
    },
  };
};

const getGoalProgressRate = (goal: TeamGoal) => {
  if (goal.targetValue <= 0) {
    return goal.actualValue > 0 ? 1 : 0;
  }

  if (goal.metric === 'claims') {
    return goal.actualValue <= goal.targetValue ? 1 : Math.max(0, goal.targetValue / goal.actualValue);
  }

  return goal.actualValue / goal.targetValue;
};

export const buildGoalsBonusReport = ({
  goals,
  now = new Date(),
  storeId,
}: {
  goals: TeamGoal[];
  now?: Date;
  storeId?: string;
}): GoalsBonusReport => {
  const normalizedStoreId = normalizeStoreId(storeId);
  const lines = goals
    .filter((goal) => normalizeStoreId(goal.storeId) === normalizedStoreId)
    .map<GoalsBonusLine>((goal) => {
      const progressRate = getGoalProgressRate(goal);
      const risk: FinancialControlTone = progressRate >= 1 ? 'green' : progressRate >= 0.75 ? 'yellow' : 'red';
      const targetGap = goal.metric === 'claims'
        ? Math.max(0, goal.actualValue - goal.targetValue)
        : Math.max(0, goal.targetValue - goal.actualValue);

      return {
        bonusEarned: risk === 'green' ? roundMoney(goal.bonusAmount) : 0,
        id: `goal-${goal.id}`,
        metric: goal.metric,
        ownerId: goal.ownerId,
        ownerLabel: goal.ownerLabel,
        progressRate: roundRate(Math.min(1.5, progressRate)),
        risk,
        targetGap: roundMoney(targetGap),
      };
    })
    .sort((first, second) => first.progressRate - second.progressRate || first.ownerLabel.localeCompare(second.ownerLabel));

  return {
    generatedAt: now.toISOString(),
    lines,
    summary: {
      atRiskGoalCount: lines.filter((line) => line.risk === 'red' || line.risk === 'yellow').length,
      earnedBonusAmount: roundMoney(lines.reduce((total, line) => total + line.bonusEarned, 0)),
      goalCount: lines.length,
      projectedBonusAmount: roundMoney(goals.reduce((total, goal) => total + Math.max(0, goal.bonusAmount), 0)),
    },
  };
};

export const buildEmergencyModeReport = ({
  cashReport,
  dependencyStatus = 'ok',
  now = new Date(),
  offlineQueueCount = 0,
  openOrderCount = 0,
  stockRiskCount = 0,
}: {
  cashReport?: Pick<ProjectedCashControlReport, 'summary'>;
  dependencyStatus?: 'degraded' | 'down' | 'ok';
  now?: Date;
  offlineQueueCount?: number;
  openOrderCount?: number;
  stockRiskCount?: number;
}): EmergencyModeReport => {
  const signals: EmergencySignal[] = [];

  if (dependencyStatus === 'down') {
    signals.push({
      detail: 'Supabase o proveedor critico no disponible.',
      id: 'emergency-supabase-down',
      severity: 'critical',
      type: 'supabase_down',
    });
  } else if (dependencyStatus === 'degraded') {
    signals.push({
      detail: 'Proveedor critico lento o parcial.',
      id: 'emergency-supabase-degraded',
      severity: 'high',
      type: 'supabase_down',
    });
  }

  if (offlineQueueCount >= 5) {
    signals.push({
      detail: `${offlineQueueCount} accion(es) locales pendientes.`,
      id: 'emergency-offline-queue',
      severity: offlineQueueCount >= 15 ? 'critical' : 'high',
      type: 'offline',
    });
  }

  if (openOrderCount >= 25) {
    signals.push({
      detail: `${openOrderCount} pedido(s) abiertos simultaneamente.`,
      id: 'emergency-excess-orders',
      severity: openOrderCount >= 45 ? 'critical' : 'high',
      type: 'excess_orders',
    });
  }

  if ((cashReport?.summary.minimumCash ?? Number.POSITIVE_INFINITY) < 0) {
    signals.push({
      detail: `Caja proyectada minima S/ ${cashReport?.summary.minimumCash.toFixed(2)}.`,
      id: 'emergency-cash-critical',
      severity: 'critical',
      type: 'cash_critical',
    });
  }

  if (stockRiskCount >= 3) {
    signals.push({
      detail: `${stockRiskCount} producto(s) con riesgo de stock o valoracion.`,
      id: 'emergency-stock-unstable',
      severity: stockRiskCount >= 8 ? 'critical' : 'high',
      type: 'stock_unstable',
    });
  }

  const criticalSignalCount = signals.filter((signal) => signal.severity === 'critical').length;
  const highSignalCount = signals.filter((signal) => signal.severity === 'high').length;
  const recommendedRestrictions = [
    criticalSignalCount > 0 ? 'bloquear descuentos y cambios de precio sin aprobacion' : undefined,
    dependencyStatus !== 'ok' ? 'usar modo local y evitar acciones destructivas' : undefined,
    offlineQueueCount >= 5 ? 'sincronizar cola antes de ajustes masivos' : undefined,
    openOrderCount >= 25 ? 'priorizar pedidos pagados y pausar promociones' : undefined,
    (cashReport?.summary.minimumCash ?? 0) < 0 ? 'pausar compras no criticas' : undefined,
    stockRiskCount >= 3 ? 'requerir conteo antes de vender productos criticos' : undefined,
  ].filter((restriction): restriction is string => Boolean(restriction));

  return {
    generatedAt: now.toISOString(),
    recommendedRestrictions,
    signals,
    summary: {
      active: signals.length > 0,
      criticalSignalCount,
      highSignalCount,
      mode: criticalSignalCount > 0 ? 'critical' : highSignalCount > 0 ? 'restricted' : 'normal',
    },
  };
};

const addDuplicate = (
  lines: DuplicateCandidate[],
  candidate: Omit<DuplicateCandidate, 'suggestedAction'>,
) => {
  const suggestedAction: DuplicateCandidate['suggestedAction'] =
    candidate.score >= 0.95 ? 'block' : candidate.score >= 0.82 ? 'merge' : 'review';

  lines.push({
    ...candidate,
    suggestedAction,
  });
};

export const buildDuplicateControlReport = ({
  now = new Date(),
  orders = [],
  products = [],
}: {
  now?: Date;
  orders?: AdminOrder[];
  products?: Product[];
}): DuplicateControlReport => {
  const lines: DuplicateCandidate[] = [];

  for (let firstIndex = 0; firstIndex < orders.length; firstIndex += 1) {
    for (let secondIndex = firstIndex + 1; secondIndex < orders.length; secondIndex += 1) {
      const first = orders[firstIndex];
      const second = orders[secondIndex];

      if (!first || !second) {
        continue;
      }

      const sameCustomer = first.customerPhone === second.customerPhone;
      const sameAmount = Math.abs(first.total - second.total) <= 1;
      const createdClose = Math.abs(parseTime(first.createdAt) - parseTime(second.createdAt)) <= 20 * 60 * 1000;
      const sameOperation = Boolean(first.paymentOperationNumber && first.paymentOperationNumber === second.paymentOperationNumber);

      if (sameOperation || (sameCustomer && sameAmount && createdClose)) {
        addDuplicate(lines, {
          detail: sameOperation ? 'Mismo numero de operacion en dos pedidos.' : 'Mismo cliente, monto y ventana corta.',
          entityType: sameOperation ? 'payment' : 'order',
          id: `duplicate-order-${first.id}-${second.id}`,
          primaryId: first.id,
          score: sameOperation ? 0.98 : 0.9,
          secondaryId: second.id,
        });
      }
    }
  }

  for (let firstIndex = 0; firstIndex < products.length; firstIndex += 1) {
    for (let secondIndex = firstIndex + 1; secondIndex < products.length; secondIndex += 1) {
      const first = products[firstIndex];
      const second = products[secondIndex];

      if (!first || !second || first.archivedAt || second.archivedAt) {
        continue;
      }

      const nameSimilarity = getSimilarity(first.name, second.name);
      const sameBarcode = Boolean(first.barcode && first.barcode === second.barcode);

      if (sameBarcode || (nameSimilarity >= 0.8 && first.categoryId === second.categoryId)) {
        addDuplicate(lines, {
          detail: sameBarcode ? 'Mismo codigo de barras.' : 'Nombre y categoria muy similares.',
          entityType: 'product',
          id: `duplicate-product-${first.id}-${second.id}`,
          primaryId: first.id,
          score: sameBarcode ? 0.99 : roundRate(nameSimilarity),
          secondaryId: second.id,
        });
      }
    }
  }

  const sortedLines = lines.sort((first, second) => second.score - first.score || first.id.localeCompare(second.id));

  return {
    generatedAt: now.toISOString(),
    lines: sortedLines,
    summary: {
      blockCount: sortedLines.filter((line) => line.suggestedAction === 'block').length,
      mergeCount: sortedLines.filter((line) => line.suggestedAction === 'merge').length,
      reviewCount: sortedLines.filter((line) => line.suggestedAction === 'review').length,
      totalCandidates: sortedLines.length,
    },
  };
};

export const createAdminFinancialControlSnapshot = ({
  kind,
  metadata = {},
  report,
  storeId,
}: {
  kind: AdminFinancialControlSnapshotKind;
  metadata?: Record<string, unknown>;
  report: FinancialControlReportInput;
  storeId?: string;
}): AdminFinancialControlSnapshot => ({
  generatedAt: report.generatedAt,
  id: `admin-financial-control-${kind}-${normalizeStoreId(storeId)}-${Date.parse(report.generatedAt) || Date.now()}`,
  kind,
  lines: getSnapshotLines(report),
  metadata,
  storeId: normalizeStoreId(storeId),
  summary: report.summary,
});
