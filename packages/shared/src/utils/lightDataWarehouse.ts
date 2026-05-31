import type { AdminOrder } from '../services/adminOrderService';
import type { CashClosure } from '../services/cashCloseService';
import type { Product } from '../types/shop';
import { normalizeStoreId } from './multiStore';

export type DailySalesSummary = {
  averageTicket: number;
  businessDate: string;
  grossMargin: number;
  orderCount: number;
  salesTotal: number;
  storeId: string;
};

export type ProductMarginSummary = {
  businessDate: string;
  costTotal: number;
  grossMargin: number;
  productId: string;
  productName: string;
  quantity: number;
  revenue: number;
  storeId: string;
};

export type CustomerSummary = {
  averageTicket: number;
  customerName: string;
  customerPhone: string;
  lastOrderAt: string;
  orderCount: number;
  salesTotal: number;
  storeId: string;
};

export type CashSummary = {
  businessDate: string;
  closureCount: number;
  countedTotal: number;
  difference: number;
  expectedTotal: number;
  storeId: string;
};

export type LightDataWarehouse = {
  cash: CashSummary[];
  customers: CustomerSummary[];
  dailySales: DailySalesSummary[];
  generatedAt: string;
  productMargins: ProductMarginSummary[];
};

const roundMoney = (value: number) => Math.round(value * 100) / 100;

const getBusinessDate = (value: string) => {
  const date = new Date(value);

  return Number.isNaN(date.getTime()) ? 'sin-fecha' : date.toISOString().slice(0, 10);
};

const getProductCost = (product: Product | undefined, price: number) =>
  Math.max(0, product?.cost ?? price * 0.7);

const sortByKey = <Item extends { businessDate?: string; storeId: string }>(items: Item[]) =>
  [...items].sort((first, second) =>
    first.storeId.localeCompare(second.storeId) ||
    (second.businessDate ?? '').localeCompare(first.businessDate ?? ''),
  );

export const buildLightDataWarehouse = ({
  cashClosures = [],
  generatedAt = new Date().toISOString(),
  orders,
  products,
}: {
  cashClosures?: CashClosure[];
  generatedAt?: string;
  orders: AdminOrder[];
  products: Product[];
}): LightDataWarehouse => {
  const productById = new Map(products.map((product) => [product.id, product]));
  const dailySales = new Map<string, DailySalesSummary>();
  const productMargins = new Map<string, ProductMarginSummary>();
  const customers = new Map<string, CustomerSummary>();
  const cash = new Map<string, CashSummary>();

  orders
    .filter((order) => order.status !== 'cancelled')
    .forEach((order) => {
      const storeId = normalizeStoreId(order.storeId);
      const businessDate = getBusinessDate(order.createdAt);
      const dailyKey = `${storeId}:${businessDate}`;
      const daily = dailySales.get(dailyKey) ?? {
        averageTicket: 0,
        businessDate,
        grossMargin: 0,
        orderCount: 0,
        salesTotal: 0,
        storeId,
      };
      const customerKey = `${storeId}:${order.customerPhone || order.customerName}`;
      const customer = customers.get(customerKey) ?? {
        averageTicket: 0,
        customerName: order.customerName,
        customerPhone: order.customerPhone,
        lastOrderAt: order.createdAt,
        orderCount: 0,
        salesTotal: 0,
        storeId,
      };
      let orderCost = 0;

      order.items.forEach((line) => {
        const product = productById.get(line.productId);
        const lineCost = getProductCost(product, line.price) * line.quantity;
        const lineRevenue = Math.max(0, line.price * line.quantity);
        const productKey = `${storeId}:${businessDate}:${line.productId}`;
        const margin = productMargins.get(productKey) ?? {
          businessDate,
          costTotal: 0,
          grossMargin: 0,
          productId: line.productId,
          productName: line.productName,
          quantity: 0,
          revenue: 0,
          storeId,
        };

        margin.costTotal += lineCost;
        margin.grossMargin += lineRevenue - lineCost;
        margin.quantity += line.quantity;
        margin.revenue += lineRevenue;
        productMargins.set(productKey, margin);
        orderCost += lineCost;
      });

      daily.grossMargin += Math.max(0, order.total - orderCost);
      daily.orderCount += 1;
      daily.salesTotal += order.total;
      daily.averageTicket = daily.salesTotal / daily.orderCount;
      dailySales.set(dailyKey, daily);

      customer.orderCount += 1;
      customer.salesTotal += order.total;
      customer.averageTicket = customer.salesTotal / customer.orderCount;
      customer.lastOrderAt = Date.parse(order.createdAt) > Date.parse(customer.lastOrderAt)
        ? order.createdAt
        : customer.lastOrderAt;
      customers.set(customerKey, customer);
    });

  cashClosures.forEach((closure) => {
    const storeId = normalizeStoreId(closure.storeId);
    const key = `${storeId}:${closure.businessDate}`;
    const current = cash.get(key) ?? {
      businessDate: closure.businessDate,
      closureCount: 0,
      countedTotal: 0,
      difference: 0,
      expectedTotal: 0,
      storeId,
    };

    current.closureCount += 1;
    current.countedTotal += closure.countedTotal;
    current.difference += closure.difference;
    current.expectedTotal += closure.expectedTotal;
    cash.set(key, current);
  });

  return {
    cash: sortByKey([...cash.values()].map((line) => ({
      ...line,
      countedTotal: roundMoney(line.countedTotal),
      difference: roundMoney(line.difference),
      expectedTotal: roundMoney(line.expectedTotal),
    }))),
    customers: [...customers.values()]
      .map((line) => ({
        ...line,
        averageTicket: roundMoney(line.averageTicket),
        salesTotal: roundMoney(line.salesTotal),
      }))
      .sort((first, second) => second.salesTotal - first.salesTotal || first.customerName.localeCompare(second.customerName)),
    dailySales: sortByKey([...dailySales.values()].map((line) => ({
      ...line,
      averageTicket: roundMoney(line.averageTicket),
      grossMargin: roundMoney(line.grossMargin),
      salesTotal: roundMoney(line.salesTotal),
    }))),
    generatedAt,
    productMargins: sortByKey([...productMargins.values()].map((line) => ({
      ...line,
      costTotal: roundMoney(line.costTotal),
      grossMargin: roundMoney(line.grossMargin),
      revenue: roundMoney(line.revenue),
    }))),
  };
};
