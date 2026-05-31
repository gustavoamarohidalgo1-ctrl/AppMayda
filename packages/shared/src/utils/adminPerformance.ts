import type { OrderStatus, PaymentMethod, PaymentStatus, Product } from '../types/shop';
import { buildAccountingMonthlyReport, sumOperatingExpenses, type AccountingMonthlyReport, type OperatingExpense } from './accounting';
import { getInventoryRisk } from './inventoryPlanning';
import type { PurchaseEntry } from './purchasePlanning';

export const ADMIN_PRODUCT_PAGE_SIZE = 12;
export const ADMIN_ORDER_PAGE_SIZE = 10;
export const ADMIN_ORDER_DELAY_MINUTES = 45;
export const ADMIN_READY_DELAY_MINUTES = 20;

export type AdminProductFilter = 'all' | 'active' | 'archived' | 'low' | 'risk' | 'hidden';
export type AdminProductSort = 'sales' | 'stockAsc' | 'stockDesc' | 'priceAsc' | 'priceDesc';
export type AdminOrderFilter = 'all' | 'active' | 'historical' | 'delayed' | OrderStatus;
export type AdminOrderDateFilter = 'all' | 'today' | 'week';
export type AdminPaymentFilter = 'all' | PaymentMethod;

export type AdminListOrder = {
  courierEmail?: string;
  createdAt: string;
  customerAddress: string;
  customerName: string;
  customerPhone: string;
  deliveryWindow?: string;
  id: string;
  internalNote?: string;
  items: Array<{
    price: number;
    productId: string;
    productName: string;
    quantity: number;
  }>;
  paymentMethod: PaymentMethod;
  paymentOperationNumber?: string;
  paymentProofImageUrl?: string;
  paymentProofSubmittedAt?: string;
  paymentStatus: PaymentStatus;
  status: OrderStatus;
  total: number;
};

export type AdminProductSearchRecord = {
  product: Product;
  searchText: string;
};

export const isProductArchived = (product: Pick<Product, 'archivedAt'>) =>
  Boolean(product.archivedAt);

export type AdminOrderSearchRecord<Order extends AdminListOrder = AdminListOrder> = {
  createdAtTime: number;
  order: Order;
  searchText: string;
};

export type AdminDashboardStats = {
  activeOrders: number;
  activeProducts: number;
  averageTicket: number;
  fulfillmentRate: number;
  historicalOrders: number;
  lowStock: number;
  ordersToday: number;
  pendingOrders: number;
  salesMonth: number;
  salesToday: number;
  salesWeek: number;
  totalSales: number;
};

export type AdminReportProduct = {
  cost: number;
  lowMarginAlert: boolean;
  marginRate: number;
  name: string;
  productId: string;
  profit: number;
  quantity: number;
  revenue: number;
};

export type AdminReportDay = {
  cost: number;
  count: number;
  day: string;
  profit: number;
  total: number;
};

export type AdminReportPeriodKey = 'today' | 'week' | 'month';

export type AdminReportPeriod = {
  cost: number;
  key: AdminReportPeriodKey;
  label: string;
  marginRate: number;
  orderCount: number;
  profit: number;
  sales: number;
};

export type AdminReportOrderFinance = {
  cost: number;
  createdAt: string;
  customerName: string;
  id: string;
  marginRate: number;
  profit: number;
  sales: number;
  status: OrderStatus;
};

export type AdminReportCashVsPurchases = {
  expectedCash: number;
  netCashAfterPurchases: number;
  paidPurchases: number;
  pendingCashOrders: number;
  receivedPurchaseCount: number;
};

export type AdminReportSnapshot = {
  averageTicket: number;
  calendar: AdminReportDay[];
  cashVsPurchases: AdminReportCashVsPurchases;
  accountingMonthlyReport: AccountingMonthlyReport;
  estimatedProfit: number;
  grossProfit: number;
  lowMarginProducts: AdminReportProduct[];
  marginRate: number;
  merchandiseCost: number;
  netProfit: number;
  operatingExpenses: number;
  orderProfits: AdminReportOrderFinance[];
  orders: AdminListOrder[];
  periodSummaries: AdminReportPeriod[];
  products: AdminReportProduct[];
  totalSales: number;
};

export type PaginationResult<Item> = {
  currentPage: number;
  endIndex: number;
  hasNextPage: boolean;
  hasPreviousPage: boolean;
  items: Item[];
  pageCount: number;
  pageSize: number;
  startIndex: number;
  totalCount: number;
};

const historicalStatuses = new Set<OrderStatus>(['delivered', 'cancelled']);
const MS_PER_DAY = 24 * 60 * 60 * 1000;
const LOW_MARGIN_RATE_THRESHOLD = 0.18;

export const normalizeAdminSearchText = (value: string) =>
  value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();

export const getAdminOrderAgeMinutes = (createdAt: string, now = Date.now()) => {
  const createdAtTime = Date.parse(createdAt);

  if (Number.isNaN(createdAtTime)) {
    return 0;
  }

  return Math.max(0, Math.floor((now - createdAtTime) / 60000));
};

export const isDelayedAdminOrder = (order: Pick<AdminListOrder, 'createdAt' | 'status'>, now = Date.now()) => {
  if (order.status === 'pending' || order.status === 'confirmed') {
    return getAdminOrderAgeMinutes(order.createdAt, now) >= ADMIN_ORDER_DELAY_MINUTES;
  }

  if (order.status === 'ready') {
    return getAdminOrderAgeMinutes(order.createdAt, now) >= ADMIN_READY_DELAY_MINUTES;
  }

  return false;
};

export const getAdminOrderDayKey = (value: string) => {
  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return 'Sin fecha';
  }

  return date.toISOString().slice(0, 10);
};

export const paginateItems = <Item>(
  items: Item[],
  requestedPage: number,
  pageSize: number,
): PaginationResult<Item> => {
  const totalCount = items.length;
  const safePageSize = Math.max(1, Math.floor(pageSize));
  const pageCount = Math.max(1, Math.ceil(totalCount / safePageSize));
  const currentPage = Math.min(Math.max(1, Math.floor(requestedPage) || 1), pageCount);
  const startIndex = (currentPage - 1) * safePageSize;
  const pageItems = items.slice(startIndex, startIndex + safePageSize);

  return {
    currentPage,
    endIndex: pageItems.length > 0 ? startIndex + pageItems.length : 0,
    hasNextPage: currentPage < pageCount,
    hasPreviousPage: currentPage > 1,
    items: pageItems,
    pageCount,
    pageSize: safePageSize,
    startIndex: pageItems.length > 0 ? startIndex + 1 : 0,
    totalCount,
  };
};

export const indexAdminProducts = (products: Product[]): AdminProductSearchRecord[] =>
  products.map((product) => ({
    product,
    searchText: normalizeAdminSearchText([
      product.id,
      product.name,
      product.description,
      product.categoryId,
      product.archiveReason ?? '',
      product.archivedBy ?? '',
      product.tag ?? '',
      product.unit,
    ].join(' ')),
  }));

export const filterIndexedAdminProducts = (
  records: AdminProductSearchRecord[],
  {
    categoryId,
    filter,
    searchTerm,
    sort,
  }: {
    categoryId: string;
    filter: AdminProductFilter;
    searchTerm: string;
    sort: AdminProductSort;
  },
) => {
  const query = normalizeAdminSearchText(searchTerm);
  const filteredProducts = records
    .filter(({ product, searchText }) => {
      const matchesCategory = categoryId === 'all' || product.categoryId === categoryId;
      const isArchived = isProductArchived(product);
      const matchesFilter =
        (filter === 'all' && !isArchived) ||
        (filter === 'active' && product.active && !isArchived) ||
        (filter === 'archived' && isArchived) ||
        (filter === 'low' && product.active && !isArchived && product.stock <= (product.minStock ?? 5)) ||
        (filter === 'risk' && product.active && !isArchived && getInventoryRisk(product).level !== 'ok') ||
        (filter === 'hidden' && !product.active && !isArchived);

      return matchesCategory && matchesFilter && (!query || searchText.includes(query));
    })
    .map((record) => record.product);

  return [...filteredProducts].sort((first, second) => {
    if (sort === 'stockAsc') {
      return first.stock - second.stock;
    }

    if (sort === 'stockDesc') {
      return second.stock - first.stock;
    }

    if (sort === 'priceAsc') {
      return first.price - second.price;
    }

    if (sort === 'priceDesc') {
      return second.price - first.price;
    }

    return (second.soldCount ?? 0) - (first.soldCount ?? 0);
  });
};

export const sortAdminOrdersByRecency = <Order extends AdminListOrder>(orders: Order[]) =>
  [...orders].sort((first, second) => Date.parse(second.createdAt) - Date.parse(first.createdAt));

export const splitAdminOrdersByLifecycle = <Order extends AdminListOrder>(orders: Order[]) => {
  const activeOrders: Order[] = [];
  const historicalOrders: Order[] = [];

  orders.forEach((order) => {
    if (historicalStatuses.has(order.status)) {
      historicalOrders.push(order);
      return;
    }

    activeOrders.push(order);
  });

  return { activeOrders, historicalOrders };
};

export const indexAdminOrders = <Order extends AdminListOrder>(orders: Order[]): AdminOrderSearchRecord<Order>[] =>
  orders.map((order) => ({
    createdAtTime: Date.parse(order.createdAt),
    order,
    searchText: normalizeAdminSearchText([
      order.id,
      order.customerName,
      order.customerPhone,
      order.customerPhone.replace(/\D/g, ''),
      order.customerAddress,
      order.courierEmail ?? '',
      order.deliveryWindow ?? '',
      order.internalNote ?? '',
      order.paymentMethod,
      order.paymentOperationNumber ?? '',
      order.paymentProofImageUrl ?? '',
      order.paymentProofSubmittedAt ?? '',
      order.paymentStatus,
      order.status,
      order.createdAt,
      getAdminOrderDayKey(order.createdAt),
      order.items.map((item) => item.productName).join(' '),
    ].join(' ')),
  }));

export const filterIndexedAdminOrders = <Order extends AdminListOrder>(
  records: AdminOrderSearchRecord<Order>[],
  {
    courierFilter,
    dateFilter,
    filter,
    now,
    paymentFilter,
    searchTerm,
  }: {
    courierFilter: string;
    dateFilter: AdminOrderDateFilter;
    filter: AdminOrderFilter;
    now?: number;
    paymentFilter: AdminPaymentFilter;
    searchTerm: string;
  },
) => {
  const query = normalizeAdminSearchText(searchTerm);
  const currentDate = new Date(now ?? Date.now());
  const startOfToday = new Date(currentDate.getFullYear(), currentDate.getMonth(), currentDate.getDate()).getTime();
  const startOfWeek = startOfToday - currentDate.getDay() * 24 * 60 * 60 * 1000;
  const timestampNow = now ?? Date.now();

  return records
    .filter(({ createdAtTime, order, searchText }) => {
      const isHistorical = historicalStatuses.has(order.status);
      const matchesStatus =
        filter === 'all' ||
        (filter === 'active' && !isHistorical) ||
        (filter === 'historical' && isHistorical) ||
        (filter === 'delayed' && isDelayedAdminOrder(order, timestampNow)) ||
        order.status === filter;

      if (!matchesStatus) {
        return false;
      }

      if (paymentFilter !== 'all' && order.paymentMethod !== paymentFilter) {
        return false;
      }

      if (dateFilter === 'today' && createdAtTime < startOfToday) {
        return false;
      }

      if (dateFilter === 'week' && createdAtTime < startOfWeek) {
        return false;
      }

      if (courierFilter === 'unassigned' && order.courierEmail) {
        return false;
      }

      if (courierFilter !== 'all' && courierFilter !== 'unassigned' && order.courierEmail !== courierFilter) {
        return false;
      }

      return !query || searchText.includes(query);
    })
    .map((record) => record.order);
};

export const buildAdminDashboardStats = <Order extends AdminListOrder>({
  now = new Date(),
  orders,
  products,
}: {
  now?: Date;
  orders: Order[];
  products: Product[];
}): AdminDashboardStats => {
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const startOfWeek = startOfToday - now.getDay() * 24 * 60 * 60 * 1000;
  const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1).getTime();
  const stats: AdminDashboardStats = {
    activeOrders: 0,
    activeProducts: 0,
    averageTicket: 0,
    fulfillmentRate: 0,
    historicalOrders: 0,
    lowStock: 0,
    ordersToday: 0,
    pendingOrders: 0,
    salesMonth: 0,
    salesToday: 0,
    salesWeek: 0,
    totalSales: 0,
  };
  let billableOrderCount = 0;
  let closedOrders = 0;

  products.forEach((product) => {
    const isArchived = isProductArchived(product);

    if (product.active && !isArchived) {
      stats.activeProducts += 1;
    }

    if (!isArchived && product.stock <= (product.minStock ?? 5)) {
      stats.lowStock += 1;
    }
  });

  orders.forEach((order) => {
    const createdAt = Date.parse(order.createdAt);
    const isHistorical = historicalStatuses.has(order.status);

    if (order.status === 'pending') {
      stats.pendingOrders += 1;
    }

    if (isHistorical) {
      stats.historicalOrders += 1;
    } else {
      stats.activeOrders += 1;
    }

    if (order.status === 'delivered') {
      closedOrders += 1;
    }

    if (!Number.isNaN(createdAt) && createdAt >= startOfToday) {
      stats.ordersToday += 1;
    }

    if (order.status === 'cancelled') {
      return;
    }

    billableOrderCount += 1;
    stats.totalSales += order.total;

    if (!Number.isNaN(createdAt) && createdAt >= startOfToday) {
      stats.salesToday += order.total;
    }

    if (!Number.isNaN(createdAt) && createdAt >= startOfWeek) {
      stats.salesWeek += order.total;
    }

    if (!Number.isNaN(createdAt) && createdAt >= startOfMonth) {
      stats.salesMonth += order.total;
    }
  });

  stats.averageTicket = billableOrderCount > 0 ? stats.totalSales / billableOrderCount : 0;
  stats.fulfillmentRate = orders.length > 0 ? Math.round((closedOrders / orders.length) * 100) : 0;

  return stats;
};

export const buildAdminReportSnapshot = <Order extends AdminListOrder>({
  endDate,
  expenses = [],
  fallbackMargin,
  now = new Date(),
  orders,
  products,
  purchases = [],
  startDate,
}: {
  endDate: string;
  expenses?: OperatingExpense[];
  fallbackMargin: number;
  now?: Date;
  orders: Order[];
  products: Product[];
  purchases?: PurchaseEntry[];
  startDate: string;
}): AdminReportSnapshot => {
  const startTime = startDate.trim() ? Date.parse(`${startDate.trim()}T00:00:00`) : Number.NEGATIVE_INFINITY;
  const endTime = endDate.trim() ? Date.parse(`${endDate.trim()}T23:59:59`) : Number.POSITIVE_INFINITY;
  const safeFallbackMargin = Number.isFinite(fallbackMargin) ? Math.min(Math.max(fallbackMargin, 0), 1) : 0;
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const startOfWeek = startOfToday - now.getDay() * MS_PER_DAY;
  const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1).getTime();
  const productById = new Map(products.map((product) => [product.id, product]));
  const productSales = new Map<string, AdminReportProduct>();
  const days = new Map<string, Omit<AdminReportDay, 'day'>>();
  const periodSummariesByKey: Record<AdminReportPeriodKey, AdminReportPeriod> = {
    month: { cost: 0, key: 'month', label: 'Mes', marginRate: 0, orderCount: 0, profit: 0, sales: 0 },
    today: { cost: 0, key: 'today', label: 'Hoy', marginRate: 0, orderCount: 0, profit: 0, sales: 0 },
    week: { cost: 0, key: 'week', label: 'Semana', marginRate: 0, orderCount: 0, profit: 0, sales: 0 },
  };
  const calculateMarginRate = (profit: number, sales: number) => (sales > 0 ? profit / sales : 0);
  const getQuantity = (quantity: number) => Math.max(0, Number.isFinite(quantity) ? quantity : 0);
  const getLineRevenue = (price: number, quantity: number) => Math.max(0, Number.isFinite(price) ? price : 0) * getQuantity(quantity);
  const getUnitCost = (product: Product | undefined, itemPrice: number) => {
    const currentCost = product?.cost;

    if (currentCost !== undefined && Number.isFinite(currentCost) && currentCost >= 0) {
      return currentCost;
    }

    return Math.max(0, Number.isFinite(itemPrice) ? itemPrice : 0) * (1 - safeFallbackMargin);
  };
  const isTimestampInReportRange = (timestamp: number) =>
    !Number.isNaN(timestamp) && timestamp >= startTime && timestamp <= endTime;
  const reportOrders = orders.filter((order) => {
    const createdAt = Date.parse(order.createdAt);

    return order.status !== 'cancelled' && isTimestampInReportRange(createdAt);
  });
  const addToPeriod = (key: AdminReportPeriodKey, sales: number, cost: number, profit: number) => {
    const current = periodSummariesByKey[key];

    periodSummariesByKey[key] = {
      ...current,
      cost: current.cost + cost,
      marginRate: calculateMarginRate(current.profit + profit, current.sales + sales),
      orderCount: current.orderCount + 1,
      profit: current.profit + profit,
      sales: current.sales + sales,
    };
  };
  const orderProfits = reportOrders.map((order) => {
    const createdAt = Date.parse(order.createdAt);
    const dayKey = getAdminOrderDayKey(order.createdAt);
    const currentDay = days.get(dayKey) ?? { cost: 0, count: 0, profit: 0, total: 0 };
    let orderCost = 0;

    order.items.forEach((item) => {
      const product = productById.get(item.productId);
      const quantity = getQuantity(item.quantity);
      const revenue = getLineRevenue(item.price, quantity);
      const cost = getUnitCost(product, item.price) * quantity;
      const currentProduct = productSales.get(item.productId) ?? {
        cost: 0,
        lowMarginAlert: false,
        marginRate: 0,
        name: item.productName,
        productId: item.productId,
        profit: 0,
        quantity: 0,
        revenue: 0,
      };

      orderCost += cost;
      productSales.set(item.productId, {
        ...currentProduct,
        cost: currentProduct.cost + cost,
        marginRate: calculateMarginRate(currentProduct.profit + revenue - cost, currentProduct.revenue + revenue),
        profit: currentProduct.profit + revenue - cost,
        quantity: currentProduct.quantity + quantity,
        revenue: currentProduct.revenue + revenue,
      });
    });

    const sales = Math.max(0, Number.isFinite(order.total) ? order.total : 0);
    const profit = sales - orderCost;

    days.set(dayKey, {
      cost: currentDay.cost + orderCost,
      count: currentDay.count + 1,
      profit: currentDay.profit + profit,
      total: currentDay.total + sales,
    });

    if (createdAt >= startOfToday) {
      addToPeriod('today', sales, orderCost, profit);
    }

    if (createdAt >= startOfWeek) {
      addToPeriod('week', sales, orderCost, profit);
    }

    if (createdAt >= startOfMonth) {
      addToPeriod('month', sales, orderCost, profit);
    }

    return {
      cost: orderCost,
      createdAt: order.createdAt,
      customerName: order.customerName,
      id: order.id,
      marginRate: calculateMarginRate(profit, sales),
      profit,
      sales,
      status: order.status,
    };
  });

  const highestProductQuantity = Math.max(0, ...[...productSales.values()].map((product) => product.quantity));
  const highSellingQuantityThreshold = Math.max(2, Math.ceil(highestProductQuantity * 0.5));
  const reportProducts = [...productSales.values()]
    .map((product) => {
      const marginRate = calculateMarginRate(product.profit, product.revenue);

      return {
        ...product,
        lowMarginAlert: product.quantity >= highSellingQuantityThreshold && marginRate < LOW_MARGIN_RATE_THRESHOLD,
        marginRate,
      };
    })
    .sort((first, second) => second.revenue - first.revenue);
  const lowMarginProducts = reportProducts
    .filter((product) => product.lowMarginAlert)
    .sort((first, second) => second.quantity - first.quantity || first.marginRate - second.marginRate);
  const totalSales = orderProfits.reduce((total, order) => total + order.sales, 0);
  const merchandiseCost = orderProfits.reduce((total, order) => total + order.cost, 0);
  const grossProfit = totalSales - merchandiseCost;
  const receivedPurchases = purchases.filter((purchase) => {
    const timestamp = Date.parse(purchase.receivedAt ?? purchase.createdAt);

    return purchase.status === 'received' && isTimestampInReportRange(timestamp);
  });
  const paidPurchases = receivedPurchases.reduce(
    (total, purchase) => total + Math.max(0, purchase.unitCost) * Math.max(1, purchase.quantity),
    0,
  );
  const pendingCashOrders = reportOrders.filter(
    (order) => order.paymentMethod === 'Efectivo' && order.status !== 'delivered',
  );
  const expectedCash = pendingCashOrders.reduce((total, order) => total + Math.max(0, order.total), 0);
  const reportExpenses = expenses.filter((expense) => {
    const timestamp = Date.parse(expense.createdAt || `${expense.businessDate}T12:00:00`);

    return isTimestampInReportRange(timestamp);
  });
  const operatingExpenses = sumOperatingExpenses(reportExpenses);
  const accountingMonthlyReport = buildAccountingMonthlyReport({
    expenses,
    fallbackMargin: safeFallbackMargin,
    monthDate: now,
    orders,
    products,
    purchases,
  });

  return {
    accountingMonthlyReport,
    averageTicket: reportOrders.length > 0 ? totalSales / reportOrders.length : 0,
    cashVsPurchases: {
      expectedCash,
      netCashAfterPurchases: expectedCash - paidPurchases,
      paidPurchases,
      pendingCashOrders: pendingCashOrders.length,
      receivedPurchaseCount: receivedPurchases.length,
    },
    calendar: [...days.entries()]
      .map(([day, summary]) => ({ day, ...summary }))
      .sort((first, second) => second.day.localeCompare(first.day))
      .slice(0, 10),
    estimatedProfit: grossProfit,
    grossProfit,
    lowMarginProducts,
    marginRate: calculateMarginRate(grossProfit, totalSales),
    merchandiseCost,
    netProfit: grossProfit - operatingExpenses,
    operatingExpenses,
    orderProfits: [...orderProfits].sort((first, second) => Date.parse(second.createdAt) - Date.parse(first.createdAt)),
    orders: reportOrders,
    periodSummaries: [
      periodSummariesByKey.today,
      periodSummariesByKey.week,
      periodSummariesByKey.month,
    ],
    products: reportProducts,
    totalSales,
  };
};

export const optimizeProductImageUrl = (url: string, width = 420) => {
  try {
    const parsedUrl = new URL(url);

    if (!parsedUrl.hostname.includes('images.unsplash.com')) {
      return url;
    }

    parsedUrl.searchParams.set('auto', 'format');
    parsedUrl.searchParams.set('fit', 'crop');
    parsedUrl.searchParams.set('q', '72');
    parsedUrl.searchParams.set('w', String(Math.max(160, Math.floor(width))));

    return parsedUrl.toString();
  } catch {
    return url;
  }
};
