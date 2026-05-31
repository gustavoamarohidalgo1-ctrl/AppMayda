import type { AdminOrder } from '../services/adminOrderService';
import type { CashClosure } from '../services/cashCloseService';
import type { Product } from '../types/shop';
import { createBusinessDateKey } from './cashClose';
import { DEFAULT_STORE_ID, isSameStore, normalizeStoreId } from './multiStore';
import type { OrderClaim } from './orderClaims';
import type { PurchaseEntry } from './purchasePlanning';

export type ReportSnapshotPeriod = 'daily' | 'weekly';

export type ReportSnapshot = {
  generatedAt: string;
  id: string;
  metrics: {
    averageTicket: number;
    cashDifference: number;
    claimCount: number;
    grossMargin: number;
    lowStockCount: number;
    orderCount: number;
    purchaseTotal: number;
    salesTotal: number;
    stockValue: number;
    supplierCount: number;
  };
  period: ReportSnapshotPeriod;
  periodEnd: string;
  periodStart: string;
  sourceCounts: {
    cashClosures: number;
    claims: number;
    orders: number;
    products: number;
    purchases: number;
  };
  storeId: string;
};

export type ReportSnapshotHistory = {
  latest?: ReportSnapshot;
  snapshots: ReportSnapshot[];
  trend?: {
    cashDifferenceDelta: number;
    claimDelta: number;
    grossMarginDelta: number;
    salesDelta: number;
  };
};

export type ExecutiveDashboardSnapshotSummary = {
  averageTicket: number;
  cashDifference: number;
  claimCount: number;
  generatedAt?: string;
  grossMargin: number;
  lowStockCount: number;
  orderCount: number;
  period?: ReportSnapshotPeriod;
  purchaseTotal: number;
  salesTotal: number;
  source: 'empty' | 'snapshot';
  stockValue: number;
  storeId: string;
  supplierCount: number;
  trend?: ReportSnapshotHistory['trend'];
};

const roundMoney = (value: number) => Math.round(value * 100) / 100;
const dayMs = 24 * 60 * 60 * 1000;
const parseTime = (value?: string) => {
  const parsed = Date.parse(value ?? '');

  return Number.isNaN(parsed) ? 0 : parsed;
};

const createPeriodBounds = (period: ReportSnapshotPeriod, generatedAt: string) => {
  const generatedDate = new Date(parseTime(generatedAt) || Date.now());
  const start = new Date(generatedDate);

  start.setHours(0, 0, 0, 0);

  if (period === 'weekly') {
    const mondayOffset = (start.getDay() + 6) % 7;
    start.setDate(start.getDate() - mondayOffset);
  }

  const end = new Date(start.getTime() + (period === 'weekly' ? 7 * dayMs : dayMs) - 1);

  return {
    end: end.toISOString(),
    start: start.toISOString(),
  };
};

const isWithinPeriod = (value: string | undefined, periodStart: string, periodEnd: string) => {
  const timestamp = parseTime(value);

  return timestamp >= parseTime(periodStart) && timestamp <= parseTime(periodEnd);
};

const getProductCost = (productsById: Map<string, Product>, productId: string, fallbackPrice: number) =>
  Math.max(0, productsById.get(productId)?.cost ?? fallbackPrice * 0.7);

export const createReportSnapshot = ({
  cashClosures = [],
  claims = [],
  generatedAt = new Date().toISOString(),
  orders = [],
  period = 'daily',
  products = [],
  purchases = [],
  storeId = DEFAULT_STORE_ID,
}: {
  cashClosures?: CashClosure[];
  claims?: OrderClaim[];
  generatedAt?: string;
  orders?: AdminOrder[];
  period?: ReportSnapshotPeriod;
  products?: Product[];
  purchases?: PurchaseEntry[];
  storeId?: string;
}): ReportSnapshot => {
  const normalizedStoreId = normalizeStoreId(storeId);
  const { end, start } = createPeriodBounds(period, generatedAt);
  const scopedOrders = orders.filter(
    (order) =>
      isSameStore(order.storeId, normalizedStoreId) &&
      order.status !== 'cancelled' &&
      isWithinPeriod(order.createdAt, start, end),
  );
  const scopedProducts = products.filter((product) => isSameStore(product.storeId, normalizedStoreId));
  const scopedPurchases = purchases.filter(
    (purchase) =>
      isSameStore(purchase.storeId, normalizedStoreId) &&
      isWithinPeriod(purchase.receivedAt ?? purchase.createdAt, start, end),
  );
  const scopedClosures = cashClosures.filter(
    (closure) =>
      isSameStore(closure.storeId, normalizedStoreId) &&
      closure.businessDate >= createBusinessDateKey(new Date(start)) &&
      closure.businessDate <= createBusinessDateKey(new Date(end)),
  );
  const scopedOrderIds = new Set(scopedOrders.map((order) => order.id));
  const scopedClaims = claims.filter(
    (claim) =>
      scopedOrderIds.has(claim.orderId) &&
      isWithinPeriod(claim.createdAt, start, end),
  );
  const productsById = new Map(scopedProducts.map((product) => [product.id, product]));
  const salesTotal = roundMoney(scopedOrders.reduce((total, order) => total + order.total, 0));
  const grossMargin = roundMoney(scopedOrders.reduce((total, order) => {
    const orderCost = order.items.reduce(
      (lineTotal, line) => lineTotal + getProductCost(productsById, line.productId, line.price) * line.quantity,
      0,
    );

    return total + Math.max(0, order.total - orderCost);
  }, 0));
  const purchaseTotal = roundMoney(scopedPurchases.reduce(
    (total, purchase) => total + purchase.quantity * purchase.unitCost,
    0,
  ));
  const supplierCount = new Set(scopedPurchases.map((purchase) => purchase.supplierName.trim().toLowerCase()).filter(Boolean)).size;
  const stockValue = roundMoney(scopedProducts.reduce(
    (total, product) => total + Math.max(0, product.stock) * Math.max(0, product.cost ?? product.price * 0.7),
    0,
  ));
  const cashDifference = roundMoney(scopedClosures.reduce((total, closure) => total + closure.difference, 0));
  const periodStart = createBusinessDateKey(new Date(start));

  return {
    generatedAt,
    id: `snapshot-${normalizedStoreId}-${period}-${periodStart}`,
    metrics: {
      averageTicket: scopedOrders.length > 0 ? roundMoney(salesTotal / scopedOrders.length) : 0,
      cashDifference,
      claimCount: scopedClaims.length,
      grossMargin,
      lowStockCount: scopedProducts.filter((product) => product.stock <= (product.minStock ?? 5)).length,
      orderCount: scopedOrders.length,
      purchaseTotal,
      salesTotal,
      stockValue,
      supplierCount,
    },
    period,
    periodEnd: createBusinessDateKey(new Date(end)),
    periodStart,
    sourceCounts: {
      cashClosures: scopedClosures.length,
      claims: scopedClaims.length,
      orders: scopedOrders.length,
      products: scopedProducts.length,
      purchases: scopedPurchases.length,
    },
    storeId: normalizedStoreId,
  };
};

export const buildReportSnapshotHistory = (
  snapshots: ReportSnapshot[],
): ReportSnapshotHistory => {
  const sortedSnapshots = [...snapshots].sort((first, second) => parseTime(second.generatedAt) - parseTime(first.generatedAt));
  const latest = sortedSnapshots[0];
  const previous = sortedSnapshots[1];

  return {
    latest,
    snapshots: sortedSnapshots,
    trend: latest && previous
      ? {
          cashDifferenceDelta: roundMoney(latest.metrics.cashDifference - previous.metrics.cashDifference),
          claimDelta: latest.metrics.claimCount - previous.metrics.claimCount,
          grossMarginDelta: roundMoney(latest.metrics.grossMargin - previous.metrics.grossMargin),
          salesDelta: roundMoney(latest.metrics.salesTotal - previous.metrics.salesTotal),
        }
      : undefined,
  };
};

export const buildExecutiveDashboardSummaryFromSnapshots = ({
  period,
  snapshots,
  storeId = DEFAULT_STORE_ID,
}: {
  period?: ReportSnapshotPeriod;
  snapshots: ReportSnapshot[];
  storeId?: string;
}): ExecutiveDashboardSnapshotSummary => {
  const normalizedStoreId = normalizeStoreId(storeId);
  const scopedSnapshots = snapshots.filter(
    (snapshot) =>
      isSameStore(snapshot.storeId, normalizedStoreId) &&
      (!period || snapshot.period === period),
  );
  const history = buildReportSnapshotHistory(scopedSnapshots);
  const latest = history.latest;

  if (!latest) {
    return {
      averageTicket: 0,
      cashDifference: 0,
      claimCount: 0,
      grossMargin: 0,
      lowStockCount: 0,
      orderCount: 0,
      purchaseTotal: 0,
      salesTotal: 0,
      source: 'empty',
      stockValue: 0,
      storeId: normalizedStoreId,
      supplierCount: 0,
    };
  }

  return {
    ...latest.metrics,
    generatedAt: latest.generatedAt,
    period: latest.period,
    source: 'snapshot',
    storeId: latest.storeId,
    trend: history.trend,
  };
};
