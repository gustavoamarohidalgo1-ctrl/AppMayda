import type { PurchaseEntry } from '../services/purchaseService';
import type { Product } from '../types/shop';
import type { AdminListOrder } from './adminPerformance';
import { calculateRecentSoldQuantity, calculateSuggestedPurchaseQuantity, getInventoryRisk } from './inventoryPlanning';
import { normalizeStoreId } from './multiStore';

export type PurchaseCostTrend = 'down' | 'flat' | 'unknown' | 'up';

export type SmartPurchaseLine = {
  availableAfterPending: number;
  costDelta: number;
  costTrend: PurchaseCostTrend;
  currentStock: number;
  lastUnitCost?: number;
  marginRate: number;
  marginRisk: boolean;
  minStock: number;
  pendingPurchaseQuantity: number;
  previousUnitCost?: number;
  priorityScore: number;
  productId: string;
  productName: string;
  projectedWeeklyDemand: number;
  recentSoldQuantity: number;
  recommendedSupplier: string;
  storeId: string;
  suggestedQuantity: number;
};

export type SmartPurchasePlanSummary = {
  criticalCount: number;
  marginAlertCount: number;
  pendingPurchaseTotal: number;
  projectedWeeklyDemand: number;
  suggestionCount: number;
};

export type SmartPurchasePlan = {
  lines: SmartPurchaseLine[];
  summary: SmartPurchasePlanSummary;
};

type BuildSmartPurchasePlanInput<Order extends AdminListOrder = AdminListOrder> = {
  fallbackMargin?: number;
  now?: Date;
  orders: Order[];
  products: Product[];
  purchases: PurchaseEntry[];
  recentWindowDays?: number;
};

const receivedFirst = (entry: PurchaseEntry) => entry.status === 'received';

const parseTime = (value?: string) => {
  const parsed = Date.parse(value ?? '');

  return Number.isNaN(parsed) ? 0 : parsed;
};

const getPurchaseCostTrend = (entries: PurchaseEntry[]): Pick<SmartPurchaseLine, 'costDelta' | 'costTrend' | 'lastUnitCost' | 'previousUnitCost'> => {
  const receivedEntries = entries
    .filter(receivedFirst)
    .sort((first, second) => parseTime(second.receivedAt ?? second.createdAt) - parseTime(first.receivedAt ?? first.createdAt));
  const latest = receivedEntries[0];
  const previous = receivedEntries[1];

  if (!latest) {
    return {
      costDelta: 0,
      costTrend: 'unknown',
    };
  }

  const previousUnitCost = previous?.unitCost ?? latest.previousUnitCost ?? latest.unitCost;
  const costDelta = latest.unitCost - previousUnitCost;

  return {
    costDelta,
    costTrend: Math.abs(costDelta) < 0.01 ? 'flat' : costDelta > 0 ? 'up' : 'down',
    lastUnitCost: latest.unitCost,
    previousUnitCost,
  };
};

const getRecommendedSupplier = (entries: PurchaseEntry[]) => {
  const latestEntry = [...entries]
    .sort((first, second) => parseTime(second.receivedAt ?? second.createdAt) - parseTime(first.receivedAt ?? first.createdAt))[0];

  return latestEntry?.supplierName ?? 'Proveedor por definir';
};

export const buildSmartPurchasePlan = <Order extends AdminListOrder>({
  fallbackMargin = 0.3,
  now = new Date(),
  orders,
  products,
  purchases,
  recentWindowDays = 30,
}: BuildSmartPurchasePlanInput<Order>): SmartPurchasePlan => {
  const lines = products
    .filter((product) => product.active)
    .map((product): SmartPurchaseLine => {
      const productPurchases = purchases.filter((entry) => entry.productId === product.id);
      const pendingPurchaseQuantity = productPurchases
        .filter((entry) => entry.status === 'pending')
        .reduce((total, entry) => total + entry.quantity, 0);
      const recentSoldQuantity = calculateRecentSoldQuantity(product.id, orders, { now, windowDays: recentWindowDays });
      const projectedWeeklyDemand = Math.ceil((recentSoldQuantity / recentWindowDays) * 7);
      const risk = getInventoryRisk(product, { recentSoldQuantity });
      const costInfo = getPurchaseCostTrend(productPurchases);
      const effectiveCost = product.cost ?? costInfo.lastUnitCost ?? product.price * (1 - fallbackMargin);
      const marginRate = product.price > 0 ? (product.price - effectiveCost) / product.price : 0;
      const marginRisk = marginRate < 0.18 || (costInfo.costTrend === 'up' && marginRate < 0.25);
      const availableAfterPending = product.stock + pendingPurchaseQuantity;
      const suggestedQuantity = availableAfterPending <= risk.riskThreshold || projectedWeeklyDemand > availableAfterPending
        ? Math.max(
          0,
          calculateSuggestedPurchaseQuantity(
            { ...product, stock: Math.max(0, product.stock + pendingPurchaseQuantity) },
            { recentSoldQuantity },
          ),
        )
        : 0;
      const priorityScore =
        risk.priority * 100 +
        Math.max(0, projectedWeeklyDemand - availableAfterPending) * 10 +
        (marginRisk ? 8 : 0) +
        (costInfo.costTrend === 'up' ? 4 : 0);

      return {
        availableAfterPending,
        costDelta: costInfo.costDelta,
        costTrend: costInfo.costTrend,
        currentStock: product.stock,
        lastUnitCost: costInfo.lastUnitCost,
        marginRate,
        marginRisk,
        minStock: product.minStock ?? 5,
        pendingPurchaseQuantity,
        previousUnitCost: costInfo.previousUnitCost,
        priorityScore,
        productId: product.id,
        productName: product.name,
        projectedWeeklyDemand,
        recentSoldQuantity,
        recommendedSupplier: getRecommendedSupplier(productPurchases),
        storeId: normalizeStoreId(product.storeId),
        suggestedQuantity,
      };
    })
    .filter((line) => line.suggestedQuantity > 0 || line.marginRisk || line.pendingPurchaseQuantity > 0)
    .sort((first, second) => {
      if (first.priorityScore !== second.priorityScore) {
        return second.priorityScore - first.priorityScore;
      }

      return first.productName.localeCompare(second.productName);
    });
  const summary = lines.reduce<SmartPurchasePlanSummary>(
    (totals, line) => ({
      criticalCount: totals.criticalCount + (line.currentStock <= Math.max(1, Math.floor(line.minStock / 2)) ? 1 : 0),
      marginAlertCount: totals.marginAlertCount + (line.marginRisk ? 1 : 0),
      pendingPurchaseTotal: totals.pendingPurchaseTotal + line.pendingPurchaseQuantity,
      projectedWeeklyDemand: totals.projectedWeeklyDemand + line.projectedWeeklyDemand,
      suggestionCount: totals.suggestionCount + (line.suggestedQuantity > 0 ? 1 : 0),
    }),
    {
      criticalCount: 0,
      marginAlertCount: 0,
      pendingPurchaseTotal: 0,
      projectedWeeklyDemand: 0,
      suggestionCount: 0,
    },
  );

  return {
    lines,
    summary,
  };
};
