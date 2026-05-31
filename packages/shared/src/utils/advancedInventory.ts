import type { PurchaseEntry } from '../services/purchaseService';
import type { StockMovement } from '../services/inventoryService';
import type { Product } from '../types/shop';
import type { AdminListOrder } from './adminPerformance';
import { calculateRecentSoldQuantity, calculateSuggestedPurchaseQuantity } from './inventoryPlanning';
import { normalizeStoreId } from './multiStore';

export type InventoryAdjustmentCategory =
  | 'count'
  | 'expiration'
  | 'loss'
  | 'manual'
  | 'purchase'
  | 'reservation'
  | 'restore'
  | 'sale'
  | 'waste';

export type AdvancedInventoryKardexLine = {
  category: InventoryAdjustmentCategory;
  createdAt: string;
  id: string;
  nextStock?: number;
  previousStock?: number;
  productId: string;
  productName: string;
  quantity: number;
  reason: string;
  storeId: string;
};

export type AdvancedInventoryLine = {
  availableStock: number;
  daysWithoutSale: number | null;
  expirationQuantity: number;
  predictedStockoutDays: number | null;
  kardex: AdvancedInventoryKardexLine[];
  lastMovementAt?: string;
  lastSaleAt?: string;
  lossQuantity: number;
  minStock: number;
  pendingPurchaseQuantity: number;
  physicalStock: number;
  productId: string;
  productName: string;
  recommendedPurchaseQuantity: number;
  recommendedSupplierName?: string;
  reservedStock: number;
  slowRotationRisk: boolean;
  soldLast30Days: number;
  stockoutRisk: 'critical' | 'healthy' | 'warning';
  storeId: string;
  turnoverRate: number;
  wasteQuantity: number;
};

export type AdvancedInventorySummary = {
  availableStock: number;
  criticalStockoutCount: number;
  expirationQuantity: number;
  lossQuantity: number;
  physicalStock: number;
  predictedStockoutCount: number;
  recommendedPurchaseQuantity: number;
  reservedStock: number;
  slowRotationCount: number;
  stockAtRiskCount: number;
  supplierSuggestionCount: number;
  wasteQuantity: number;
};

export type AdvancedInventoryReport = {
  kardex: AdvancedInventoryKardexLine[];
  lines: AdvancedInventoryLine[];
  reservedByProductId: Record<string, number>;
  summary: AdvancedInventorySummary;
};

type BuildAdvancedInventoryReportInput<Order extends AdminListOrder = AdminListOrder> = {
  now?: Date;
  orders: Order[];
  products: Product[];
  purchases?: PurchaseEntry[];
  slowRotationDays?: number;
  stockMovements?: StockMovement[];
};

type StoreScopedAdminListOrder = AdminListOrder & { storeId?: string };

const MS_PER_DAY = 24 * 60 * 60 * 1000;
const reservedStatuses = new Set(['pending', 'confirmed', 'ready']);

const parseTime = (value?: string) => {
  const parsed = Date.parse(value ?? '');

  return Number.isNaN(parsed) ? 0 : parsed;
};

const getDaysSince = (value: string | undefined, now: Date) => {
  const timestamp = parseTime(value);

  return timestamp > 0 ? Math.max(0, Math.floor((now.getTime() - timestamp) / MS_PER_DAY)) : null;
};

export const classifyInventoryAdjustment = (movement: Pick<StockMovement, 'reason' | 'type'>): InventoryAdjustmentCategory => {
  const normalizedReason = movement.reason
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();

  if (movement.type === 'sale') {
    return 'sale';
  }

  if (movement.type === 'restore') {
    return 'restore';
  }

  if (movement.type === 'entry') {
    return normalizedReason.includes('compra') ? 'purchase' : 'manual';
  }

  if (normalizedReason.includes('venc')) {
    return 'expiration';
  }

  if (normalizedReason.includes('merma')) {
    return 'waste';
  }

  if (normalizedReason.includes('perd') || normalizedReason.includes('robo')) {
    return 'loss';
  }

  if (normalizedReason.includes('conteo') || normalizedReason.includes('fisico')) {
    return 'count';
  }

  return 'manual';
};

const buildReservedStock = <Order extends AdminListOrder>(orders: Order[]) =>
  orders.reduce<Record<string, number>>((reserved, order) => {
    if (!reservedStatuses.has(order.status ?? '') || order.status === 'cancelled') {
      return reserved;
    }

    order.items.forEach((item) => {
      if (item.quantity <= 0) {
        return;
      }

      reserved[item.productId] = (reserved[item.productId] ?? 0) + item.quantity;
    });

    return reserved;
  }, {});

const buildLastSaleByProduct = <Order extends AdminListOrder>(orders: Order[]) =>
  orders.reduce<Record<string, string>>((lastSaleByProduct, order) => {
    if (order.status === 'cancelled') {
      return lastSaleByProduct;
    }

    order.items.forEach((item) => {
      const current = lastSaleByProduct[item.productId];

      if (!current || parseTime(order.createdAt) > parseTime(current)) {
        lastSaleByProduct[item.productId] = order.createdAt;
      }
    });

    return lastSaleByProduct;
  }, {});

const getRecommendedSupplierByProduct = (purchases: PurchaseEntry[]) =>
  purchases.reduce<Record<string, { createdAt: string; supplierName: string; unitCost: number }>>((suppliers, entry) => {
    if (!entry.supplierName.trim()) {
      return suppliers;
    }

    const current = suppliers[entry.productId];
    const nextSupplier = {
      createdAt: entry.receivedAt ?? entry.createdAt,
      supplierName: entry.supplierName,
      unitCost: entry.unitCost,
    };

    if (
      !current ||
      nextSupplier.unitCost < current.unitCost ||
      (nextSupplier.unitCost === current.unitCost && parseTime(nextSupplier.createdAt) > parseTime(current.createdAt))
    ) {
      suppliers[entry.productId] = nextSupplier;
    }

    return suppliers;
  }, {});

const getPredictedStockoutDays = (availableStock: number, soldLast30Days: number) => {
  if (availableStock <= 0) {
    return 0;
  }

  if (soldLast30Days <= 0) {
    return null;
  }

  return Math.floor(availableStock / (soldLast30Days / 30));
};

const getStockoutRisk = ({
  availableStock,
  minStock,
  predictedStockoutDays,
}: {
  availableStock: number;
  minStock: number;
  predictedStockoutDays: number | null;
}): AdvancedInventoryLine['stockoutRisk'] => {
  if (availableStock <= 0 || predictedStockoutDays === 0 || availableStock <= Math.floor(minStock / 2)) {
    return 'critical';
  }

  if (availableStock <= minStock || (predictedStockoutDays !== null && predictedStockoutDays <= 7)) {
    return 'warning';
  }

  return 'healthy';
};

export const buildAdvancedInventoryReport = <Order extends AdminListOrder>({
  now = new Date(),
  orders,
  products,
  purchases = [],
  slowRotationDays = 30,
  stockMovements = [],
}: BuildAdvancedInventoryReportInput<Order>): AdvancedInventoryReport => {
  const reservedByProductId = buildReservedStock(orders);
  const lastSaleByProduct = buildLastSaleByProduct(orders);
  const recommendedSupplierByProduct = getRecommendedSupplierByProduct(purchases);
  const pendingPurchaseByProductId = purchases.reduce<Record<string, number>>((pending, entry) => {
    if (entry.status !== 'pending') {
      return pending;
    }

    pending[entry.productId] = (pending[entry.productId] ?? 0) + entry.quantity;
    return pending;
  }, {});
  const movementKardex = stockMovements.map((movement): AdvancedInventoryKardexLine => ({
    category: classifyInventoryAdjustment(movement),
    createdAt: movement.createdAt,
    id: movement.id,
    nextStock: movement.nextStock,
    previousStock: movement.previousStock,
    productId: movement.productId,
    productName: movement.productName,
    quantity: movement.quantity,
    reason: movement.reason,
    storeId: normalizeStoreId(movement.storeId),
  }));
  const reservationKardex = (orders as StoreScopedAdminListOrder[]).flatMap((order) => {
    if (!reservedStatuses.has(order.status ?? '') || order.status === 'cancelled') {
      return [];
    }

    return order.items.map((item): AdvancedInventoryKardexLine => ({
      category: 'reservation',
      createdAt: order.createdAt,
      id: `reservation-${order.id}-${item.productId}`,
      productId: item.productId,
      productName: item.productName,
      quantity: -Math.max(0, item.quantity),
      reason: `Reserva pedido ${order.id}`,
      storeId: normalizeStoreId(order.storeId),
    }));
  });
  const kardex = [...movementKardex, ...reservationKardex]
    .sort((first, second) => parseTime(second.createdAt) - parseTime(first.createdAt));
  const lines = products.map((product): AdvancedInventoryLine => {
    const productKardex = kardex.filter((line) => line.productId === product.id);
    const reservedStock = reservedByProductId[product.id] ?? 0;
    const availableStock = Math.max(0, product.stock - reservedStock);
    const soldLast30Days = calculateRecentSoldQuantity(product.id, orders, { now, windowDays: 30 });
    const predictedStockoutDays = getPredictedStockoutDays(availableStock, soldLast30Days);
    const minStock = product.minStock ?? 5;
    const stockoutRisk = getStockoutRisk({ availableStock, minStock, predictedStockoutDays });
    const recommendedPurchaseQuantity = calculateSuggestedPurchaseQuantity(product, { recentSoldQuantity: soldLast30Days });
    const lastSaleAt = lastSaleByProduct[product.id];
    const daysWithoutSale = getDaysSince(lastSaleAt, now);
    const slowRotationRisk = product.active && product.stock > 0 && soldLast30Days === 0 && (daysWithoutSale ?? slowRotationDays) >= slowRotationDays;
    const recommendedSupplier = recommendedSupplierByProduct[product.id];

    return {
      availableStock,
      daysWithoutSale,
      expirationQuantity: Math.abs(productKardex
        .filter((line) => line.category === 'expiration' && line.quantity < 0)
        .reduce((total, line) => total + line.quantity, 0)),
      predictedStockoutDays,
      kardex: productKardex.slice(0, 12),
      lastMovementAt: productKardex[0]?.createdAt,
      lastSaleAt,
      lossQuantity: Math.abs(productKardex
        .filter((line) => line.category === 'loss' && line.quantity < 0)
        .reduce((total, line) => total + line.quantity, 0)),
      minStock,
      pendingPurchaseQuantity: pendingPurchaseByProductId[product.id] ?? 0,
      physicalStock: product.stock,
      productId: product.id,
      productName: product.name,
      recommendedPurchaseQuantity,
      recommendedSupplierName: recommendedSupplier?.supplierName,
      reservedStock,
      slowRotationRisk,
      soldLast30Days,
      stockoutRisk,
      storeId: normalizeStoreId(product.storeId),
      turnoverRate: product.stock > 0 ? soldLast30Days / Math.max(product.stock, 1) : soldLast30Days,
      wasteQuantity: Math.abs(productKardex
        .filter((line) => line.category === 'waste' && line.quantity < 0)
        .reduce((total, line) => total + line.quantity, 0)),
    };
  }).sort((first, second) => {
    if (first.slowRotationRisk !== second.slowRotationRisk) {
      return first.slowRotationRisk ? -1 : 1;
    }

    if (first.availableStock !== second.availableStock) {
      return first.availableStock - second.availableStock;
    }

    return first.productName.localeCompare(second.productName);
  });
  const summary = lines.reduce<AdvancedInventorySummary>(
    (totals, line) => ({
      availableStock: totals.availableStock + line.availableStock,
      criticalStockoutCount: totals.criticalStockoutCount + (line.stockoutRisk === 'critical' ? 1 : 0),
      expirationQuantity: totals.expirationQuantity + line.expirationQuantity,
      lossQuantity: totals.lossQuantity + line.lossQuantity,
      physicalStock: totals.physicalStock + line.physicalStock,
      predictedStockoutCount: totals.predictedStockoutCount + (line.stockoutRisk !== 'healthy' ? 1 : 0),
      recommendedPurchaseQuantity: totals.recommendedPurchaseQuantity + line.recommendedPurchaseQuantity,
      reservedStock: totals.reservedStock + line.reservedStock,
      slowRotationCount: totals.slowRotationCount + (line.slowRotationRisk ? 1 : 0),
      stockAtRiskCount: totals.stockAtRiskCount + (line.availableStock <= line.minStock ? 1 : 0),
      supplierSuggestionCount: totals.supplierSuggestionCount + (line.recommendedSupplierName ? 1 : 0),
      wasteQuantity: totals.wasteQuantity + line.wasteQuantity,
    }),
    {
      availableStock: 0,
      criticalStockoutCount: 0,
      expirationQuantity: 0,
      lossQuantity: 0,
      physicalStock: 0,
      predictedStockoutCount: 0,
      recommendedPurchaseQuantity: 0,
      reservedStock: 0,
      slowRotationCount: 0,
      stockAtRiskCount: 0,
      supplierSuggestionCount: 0,
      wasteQuantity: 0,
    },
  );

  return {
    kardex,
    lines,
    reservedByProductId,
    summary,
  };
};
