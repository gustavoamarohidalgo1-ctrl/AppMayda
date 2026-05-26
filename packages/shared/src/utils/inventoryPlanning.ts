import type { Product } from '../types/shop';

export type InventoryRiskLevel = 'critical' | 'low' | 'ok' | 'risk';

export type InventoryRisk = {
  demandBuffer: number;
  label: string;
  level: InventoryRiskLevel;
  minStock: number;
  priority: number;
  riskThreshold: number;
};

export type InventoryDemandOrder = {
  createdAt: string;
  status?: string;
  items: Array<{
    productId: string;
    quantity: number;
  }>;
};

export type RestockPurchaseSuggestion = {
  product: Product;
  recentSoldQuantity: number | undefined;
  risk: InventoryRisk;
  suggestedQuantity: number;
};

type InventoryDemandOptions = {
  now?: Date;
  windowDays?: number;
};

type PurchaseSuggestionOptions = {
  recentSoldQuantity?: number;
};

const riskPriority: Record<InventoryRiskLevel, number> = {
  critical: 3,
  low: 2,
  risk: 1,
  ok: 0,
};

const getDemandBasis = (
  product: Pick<Product, 'soldCount'>,
  options: PurchaseSuggestionOptions = {},
) => options.recentSoldQuantity ?? product.soldCount ?? 0;

const calculateRiskDemandBuffer = (
  product: Pick<Product, 'soldCount'>,
  options: PurchaseSuggestionOptions = {},
) => Math.max(1, Math.ceil(getDemandBasis(product, options) * 0.15));

const calculatePurchaseDemandBuffer = (
  product: Pick<Product, 'soldCount'>,
  options: PurchaseSuggestionOptions = {},
) => {
  if (typeof options.recentSoldQuantity === 'number') {
    return Math.ceil(Math.max(options.recentSoldQuantity * 1.25, (product.soldCount ?? 0) * 0.15));
  }

  return Math.ceil((product.soldCount ?? 0) * 0.15);
};

export const calculateRecentSoldQuantity = (
  productId: string,
  orders: InventoryDemandOrder[],
  { now = new Date(), windowDays = 14 }: InventoryDemandOptions = {},
) => {
  const startTime = now.getTime() - windowDays * 24 * 60 * 60 * 1000;

  return orders.reduce((total, order) => {
    const createdAt = new Date(order.createdAt).getTime();

    if (Number.isNaN(createdAt) || createdAt < startTime || createdAt > now.getTime() || order.status === 'cancelled') {
      return total;
    }

    return total + order.items
      .filter((item) => item.productId === productId && item.quantity > 0)
      .reduce((lineTotal, item) => lineTotal + item.quantity, 0);
  }, 0);
};

export const getInventoryRisk = (
  product: Pick<Product, 'minStock' | 'soldCount' | 'stock'>,
  options: PurchaseSuggestionOptions = {},
): InventoryRisk => {
  const minStock = product.minStock ?? 5;
  const demandBuffer = calculateRiskDemandBuffer(product, options);
  const criticalThreshold = Math.max(1, Math.floor(minStock / 2));
  const riskThreshold = minStock + demandBuffer;
  let level: InventoryRiskLevel = 'ok';
  let label = 'Saludable';

  if (product.stock <= criticalThreshold) {
    level = 'critical';
    label = 'Critico';
  } else if (product.stock <= minStock) {
    level = 'low';
    label = 'Stock bajo';
  } else if (product.stock <= riskThreshold) {
    level = 'risk';
    label = 'Riesgo de quiebre';
  }

  return {
    demandBuffer,
    label,
    level,
    minStock,
    priority: riskPriority[level],
    riskThreshold,
  };
};

export const buildInventoryRiskProducts = (products: Product[]) =>
  products
    .filter((product) => product.active)
    .filter((product) => getInventoryRisk(product).level !== 'ok')
    .sort((first, second) => {
      const firstRisk = getInventoryRisk(first);
      const secondRisk = getInventoryRisk(second);

      if (firstRisk.priority !== secondRisk.priority) {
        return secondRisk.priority - firstRisk.priority;
      }

      return (second.soldCount ?? 0) - (first.soldCount ?? 0);
    });

export const calculateSuggestedPurchaseQuantity = (
  product: Pick<Product, 'minStock' | 'soldCount' | 'stock'>,
  options: PurchaseSuggestionOptions = {},
) => {
  const minStock = product.minStock ?? 5;
  const recentDemandBuffer = calculatePurchaseDemandBuffer(product, options);
  const targetStock = Math.max(minStock * 2, product.stock + 10, minStock + recentDemandBuffer);

  return Math.max(targetStock - product.stock, 1);
};

export const buildRestockPurchaseSuggestions = (
  products: Product[],
  orders: InventoryDemandOrder[] = [],
  options: InventoryDemandOptions = {},
): RestockPurchaseSuggestion[] =>
  products
    .filter((product) => product.active)
    .map((product) => {
      const recentSoldQuantity = orders.length > 0
        ? calculateRecentSoldQuantity(product.id, orders, options)
        : undefined;
      const risk = getInventoryRisk(product, { recentSoldQuantity });

      return {
        product,
        recentSoldQuantity,
        risk,
        suggestedQuantity: calculateSuggestedPurchaseQuantity(product, { recentSoldQuantity }),
      };
    })
    .filter((suggestion) => suggestion.risk.level !== 'ok')
    .sort((first, second) => {
      if (first.risk.priority !== second.risk.priority) {
        return second.risk.priority - first.risk.priority;
      }

      if ((first.recentSoldQuantity ?? 0) !== (second.recentSoldQuantity ?? 0)) {
        return (second.recentSoldQuantity ?? 0) - (first.recentSoldQuantity ?? 0);
      }

      return (second.product.soldCount ?? 0) - (first.product.soldCount ?? 0);
    });
