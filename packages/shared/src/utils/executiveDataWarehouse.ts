import type { AdminListOrder } from './adminPerformance';
import type { OperatingExpense } from './accounting';
import { normalizeOperatingExpenseAmount, sumOperatingExpenses } from './accounting';
import { formatCurrency } from './currency';
import { normalizeStoreId } from './multiStore';
import type { Product } from '../types/shop';

export type ExecutiveBiTone = 'green' | 'neutral' | 'red' | 'yellow';

export type ExecutiveBiMetricLine = {
  cost: number;
  grossProfit: number;
  marginRate: number;
  orderCount: number;
  sales: number;
};

export type ExecutiveBiBucket = ExecutiveBiMetricLine & {
  key: string;
  label: string;
};

export type ExecutiveBiProductLine = ExecutiveBiMetricLine & {
  categoryId: string;
  productId: string;
  productName: string;
  quantity: number;
  revenueShare: number;
};

export type ExecutiveBiCustomerLine = ExecutiveBiMetricLine & {
  averageTicket: number;
  customerName: string;
  customerPhone: string;
};

export type ExecutiveBiTrendSignal = {
  deltaRate: number;
  detail: string;
  id: string;
  label: string;
  tone: ExecutiveBiTone;
  value: number;
};

export type ExecutiveBiReport = {
  customerProfitability: ExecutiveBiCustomerLine[];
  exportRows: string[][];
  generatedAt: string;
  productCashGenerators: ExecutiveBiProductLine[];
  salesByCategory: ExecutiveBiBucket[];
  salesByDay: ExecutiveBiBucket[];
  salesByHour: ExecutiveBiBucket[];
  salesByStore: ExecutiveBiBucket[];
  summary: ExecutiveBiMetricLine & {
    averageTicket: number;
    customerCount: number;
    fallingSignalCount: number;
    netProfit: number;
    operatingExpenses: number;
    risingSignalCount: number;
  };
  trendSignals: ExecutiveBiTrendSignal[];
};

type ExecutiveBiOrder = AdminListOrder & {
  storeId?: string;
};

const MS_PER_DAY = 24 * 60 * 60 * 1000;

const createEmptyMetrics = (): ExecutiveBiMetricLine => ({
  cost: 0,
  grossProfit: 0,
  marginRate: 0,
  orderCount: 0,
  sales: 0,
});

const roundMoney = (value: number) =>
  Number.isFinite(value) ? Math.round(value * 100) / 100 : 0;

const calculateMarginRate = (sales: number, profit: number) =>
  sales > 0 ? profit / sales : 0;

const parseTime = (value: string) => {
  const timestamp = Date.parse(value);

  return Number.isNaN(timestamp) ? 0 : timestamp;
};

const getDayKey = (date: Date) => date.toISOString().slice(0, 10);

const getHourKey = (date: Date) => String(date.getHours()).padStart(2, '0');

const getStartOfDay = (date: Date) => new Date(date.getFullYear(), date.getMonth(), date.getDate());

const getStartOfWeek = (date: Date) => {
  const start = getStartOfDay(date);
  const day = start.getDay();
  const mondayOffset = day === 0 ? -6 : 1 - day;

  start.setDate(start.getDate() + mondayOffset);
  return start;
};

const getStartOfMonth = (date: Date) => new Date(date.getFullYear(), date.getMonth(), 1);

const isBillableOrder = (order: AdminListOrder) => order.status !== 'cancelled';

const getProductUnitCost = (
  product: Product | undefined,
  soldPrice: number,
  fallbackMargin: number,
) => {
  if (product?.cost !== undefined && Number.isFinite(product.cost) && product.cost >= 0) {
    return product.cost;
  }

  const safeFallbackMargin = Math.min(Math.max(fallbackMargin, 0), 0.95);

  return Math.max(0, soldPrice) * (1 - safeFallbackMargin);
};

const calculateOrderCost = (
  order: AdminListOrder,
  productById: Map<string, Product>,
  fallbackMargin: number,
) =>
  order.items.reduce((total, item) => {
    const product = productById.get(item.productId);

    return total + getProductUnitCost(product, item.price, fallbackMargin) * Math.max(0, item.quantity);
  }, 0);

const finalizeMetrics = <Line extends ExecutiveBiMetricLine>(line: Line): Line => ({
  ...line,
  cost: roundMoney(line.cost),
  grossProfit: roundMoney(line.grossProfit),
  marginRate: calculateMarginRate(line.sales, line.grossProfit),
  sales: roundMoney(line.sales),
});

const addMetrics = <Line extends ExecutiveBiMetricLine>(
  line: Line,
  sales: number,
  cost: number,
) => {
  line.sales += sales;
  line.cost += cost;
  line.grossProfit += sales - cost;
  line.orderCount += 1;
};

const buildWindowMetrics = (
  orders: ExecutiveBiOrder[],
  productById: Map<string, Product>,
  fallbackMargin: number,
  startAt: Date,
  endAt: Date,
) => {
  const startTime = startAt.getTime();
  const endTime = endAt.getTime();

  return finalizeMetrics(
    orders
      .filter((order) => {
        const createdAt = parseTime(order.createdAt);

        return isBillableOrder(order) && createdAt >= startTime && createdAt < endTime;
      })
      .reduce((summary, order) => {
        addMetrics(summary, Math.max(0, order.total), calculateOrderCost(order, productById, fallbackMargin));
        return summary;
      }, createEmptyMetrics()),
  );
};

const createTrendSignal = ({
  current,
  id,
  label,
  previous,
}: {
  current: number;
  id: string;
  label: string;
  previous: number;
}): ExecutiveBiTrendSignal => {
  const delta = current - previous;
  const deltaRate = previous > 0 ? delta / previous : current > 0 ? 1 : 0;
  const tone: ExecutiveBiTone = deltaRate >= 0.08 ? 'green' : deltaRate <= -0.08 ? 'red' : 'neutral';

  return {
    deltaRate,
    detail: `${formatCurrency(current)} vs ${formatCurrency(previous)}`,
    id,
    label,
    tone,
    value: roundMoney(current),
  };
};

const createBucketMap = () => new Map<string, ExecutiveBiBucket>();

const ensureBucket = (
  map: Map<string, ExecutiveBiBucket>,
  key: string,
  label = key,
) => {
  const current = map.get(key);

  if (current) {
    return current;
  }

  const nextBucket: ExecutiveBiBucket = {
    ...createEmptyMetrics(),
    key,
    label,
  };

  map.set(key, nextBucket);
  return nextBucket;
};

export const createExecutiveBiCsv = (report: ExecutiveBiReport) =>
  report.exportRows.map((row) => row.map((value) => `"${value.replace(/"/g, '""')}"`).join(',')).join('\n');

export const buildExecutiveDataWarehouseReport = ({
  fallbackMargin = 0.3,
  now = new Date(),
  operatingExpenses = [],
  orders,
  products,
}: {
  fallbackMargin?: number;
  now?: Date;
  operatingExpenses?: OperatingExpense[];
  orders: ExecutiveBiOrder[];
  products: Product[];
}): ExecutiveBiReport => {
  const productById = new Map(products.map((product) => [product.id, product]));
  const billableOrders = orders.filter(isBillableOrder);
  const byHour = createBucketMap();
  const byDay = createBucketMap();
  const byStore = createBucketMap();
  const byCategory = createBucketMap();
  const productLines = new Map<string, ExecutiveBiProductLine>();
  const customerLines = new Map<string, ExecutiveBiCustomerLine>();
  const summary = createEmptyMetrics();

  billableOrders.forEach((order) => {
    const orderCost = calculateOrderCost(order, productById, fallbackMargin);
    const orderSales = Math.max(0, order.total);
    const orderDate = new Date(order.createdAt);
    const orderDayKey = Number.isNaN(orderDate.getTime()) ? 'Sin fecha' : getDayKey(orderDate);
    const orderHourKey = Number.isNaN(orderDate.getTime()) ? 'Sin hora' : getHourKey(orderDate);
    const storeId = normalizeStoreId(order.storeId);
    const customerKey = order.customerPhone || order.customerName;

    addMetrics(summary, orderSales, orderCost);
    addMetrics(ensureBucket(byDay, orderDayKey), orderSales, orderCost);
    addMetrics(ensureBucket(byHour, orderHourKey, `${orderHourKey}:00`), orderSales, orderCost);
    addMetrics(ensureBucket(byStore, storeId), orderSales, orderCost);

    const currentCustomer = customerLines.get(customerKey) ?? {
      ...createEmptyMetrics(),
      averageTicket: 0,
      customerName: order.customerName,
      customerPhone: order.customerPhone,
    };

    addMetrics(currentCustomer, orderSales, orderCost);
    currentCustomer.customerName = order.customerName || currentCustomer.customerName;
    currentCustomer.customerPhone = order.customerPhone || currentCustomer.customerPhone;
    customerLines.set(customerKey, currentCustomer);

    order.items.forEach((item) => {
      const product = productById.get(item.productId);
      const unitSales = Math.max(0, item.price) * Math.max(0, item.quantity);
      const unitCost = getProductUnitCost(product, item.price, fallbackMargin) * Math.max(0, item.quantity);
      const categoryId = product?.categoryId ?? 'sin-categoria';
      const currentProduct = productLines.get(item.productId) ?? {
        ...createEmptyMetrics(),
        categoryId,
        productId: item.productId,
        productName: product?.name ?? item.productName,
        quantity: 0,
        revenueShare: 0,
      };

      addMetrics(currentProduct, unitSales, unitCost);
      currentProduct.quantity += Math.max(0, item.quantity);
      productLines.set(item.productId, currentProduct);
      addMetrics(ensureBucket(byCategory, categoryId), unitSales, unitCost);
    });
  });

  const finalizedSummary = finalizeMetrics(summary);
  const startOfWeek = getStartOfWeek(now);
  const startOfPreviousWeek = new Date(startOfWeek.getTime() - 7 * MS_PER_DAY);
  const startOfMonth = getStartOfMonth(now);
  const startOfPreviousMonth = new Date(now.getFullYear(), now.getMonth() - 1, 1);
  const currentWeek = buildWindowMetrics(billableOrders, productById, fallbackMargin, startOfWeek, now);
  const previousWeek = buildWindowMetrics(billableOrders, productById, fallbackMargin, startOfPreviousWeek, startOfWeek);
  const currentMonth = buildWindowMetrics(billableOrders, productById, fallbackMargin, startOfMonth, now);
  const previousMonth = buildWindowMetrics(billableOrders, productById, fallbackMargin, startOfPreviousMonth, startOfMonth);
  const trendSignals = [
    createTrendSignal({
      current: currentWeek.sales,
      id: 'weekly-sales',
      label: 'Ventas semana',
      previous: previousWeek.sales,
    }),
    createTrendSignal({
      current: currentWeek.grossProfit,
      id: 'weekly-profit',
      label: 'Utilidad semana',
      previous: previousWeek.grossProfit,
    }),
    createTrendSignal({
      current: currentMonth.sales,
      id: 'monthly-sales',
      label: 'Ventas mes',
      previous: previousMonth.sales,
    }),
    createTrendSignal({
      current: currentMonth.grossProfit,
      id: 'monthly-profit',
      label: 'Utilidad mes',
      previous: previousMonth.grossProfit,
    }),
  ];
  const operatingExpenseTotal = sumOperatingExpenses(
    operatingExpenses.map((expense) => ({
      amount: normalizeOperatingExpenseAmount(expense.amount),
    })),
  );
  const productCashGenerators = [...productLines.values()]
    .map((line) => ({
      ...finalizeMetrics(line),
      revenueShare: finalizedSummary.sales > 0 ? line.sales / finalizedSummary.sales : 0,
    }))
    .sort((first, second) => second.grossProfit - first.grossProfit || second.sales - first.sales);
  const customerProfitability = [...customerLines.values()]
    .map((line) => {
      const finalized = finalizeMetrics(line);

      return {
        ...finalized,
        averageTicket: finalized.orderCount > 0 ? finalized.sales / finalized.orderCount : 0,
      };
    })
    .sort((first, second) => second.grossProfit - first.grossProfit || second.sales - first.sales);
  const salesByDay = [...byDay.values()].map(finalizeMetrics).sort((first, second) => first.key.localeCompare(second.key));
  const salesByHour = [...byHour.values()].map(finalizeMetrics).sort((first, second) => first.key.localeCompare(second.key));
  const salesByStore = [...byStore.values()].map(finalizeMetrics).sort((first, second) => second.sales - first.sales);
  const salesByCategory = [...byCategory.values()].map(finalizeMetrics).sort((first, second) => second.sales - first.sales);
  const exportRows = [
    ['generatedAt', now.toISOString()],
    ['orders', String(finalizedSummary.orderCount)],
    ['sales', finalizedSummary.sales.toFixed(2)],
    ['grossProfit', finalizedSummary.grossProfit.toFixed(2)],
    ['operatingExpenses', operatingExpenseTotal.toFixed(2)],
    ['netProfit', (finalizedSummary.grossProfit - operatingExpenseTotal).toFixed(2)],
    [],
    ['section', 'key', 'label', 'orders', 'sales', 'cost', 'grossProfit', 'marginRate'],
    ...salesByDay.map((line) => [
      'day',
      line.key,
      line.label,
      String(line.orderCount),
      line.sales.toFixed(2),
      line.cost.toFixed(2),
      line.grossProfit.toFixed(2),
      line.marginRate.toFixed(4),
    ]),
    ...salesByCategory.map((line) => [
      'category',
      line.key,
      line.label,
      String(line.orderCount),
      line.sales.toFixed(2),
      line.cost.toFixed(2),
      line.grossProfit.toFixed(2),
      line.marginRate.toFixed(4),
    ]),
    [],
    ['productId', 'productName', 'categoryId', 'quantity', 'orders', 'sales', 'grossProfit', 'marginRate', 'revenueShare'],
    ...productCashGenerators.map((line) => [
      line.productId,
      line.productName,
      line.categoryId,
      String(line.quantity),
      String(line.orderCount),
      line.sales.toFixed(2),
      line.grossProfit.toFixed(2),
      line.marginRate.toFixed(4),
      line.revenueShare.toFixed(4),
    ]),
    [],
    ['customerPhone', 'customerName', 'orders', 'sales', 'grossProfit', 'averageTicket', 'marginRate'],
    ...customerProfitability.map((line) => [
      line.customerPhone,
      line.customerName,
      String(line.orderCount),
      line.sales.toFixed(2),
      line.grossProfit.toFixed(2),
      line.averageTicket.toFixed(2),
      line.marginRate.toFixed(4),
    ]),
  ];

  return {
    customerProfitability,
    exportRows,
    generatedAt: now.toISOString(),
    productCashGenerators,
    salesByCategory,
    salesByDay,
    salesByHour,
    salesByStore,
    summary: {
      ...finalizedSummary,
      averageTicket: finalizedSummary.orderCount > 0 ? finalizedSummary.sales / finalizedSummary.orderCount : 0,
      customerCount: customerLines.size,
      fallingSignalCount: trendSignals.filter((signal) => signal.tone === 'red').length,
      netProfit: roundMoney(finalizedSummary.grossProfit - operatingExpenseTotal),
      operatingExpenses: roundMoney(operatingExpenseTotal),
      risingSignalCount: trendSignals.filter((signal) => signal.tone === 'green').length,
    },
    trendSignals,
  };
};
