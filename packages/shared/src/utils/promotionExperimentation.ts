import type { AdminOrder } from '../services/adminOrderService';
import type { PromotionSettings } from '../services/promotionService';
import type { Product } from '../types/shop';
import type { CustomerCrmInsight, CustomerCrmTag } from './customerCrm';
import { normalizeStoreId } from './multiStore';
import type { OrderClaim } from './orderClaims';

export type PromotionExperimentScope = 'product' | 'segment' | 'store';
export type PromotionExperimentStatus = 'scale' | 'stop' | 'watch';

export type PromotionExperimentLine = {
  averageTicketDelta: number;
  claimCount: number;
  controlAverageTicket: number;
  controlMarginRate: number;
  controlOrderCount: number;
  controlRepurchaseRate: number;
  id: string;
  label: string;
  marginDelta: number;
  recommendation: string;
  repurchaseDelta: number;
  scope: PromotionExperimentScope;
  scopeId: string;
  status: PromotionExperimentStatus;
  stockoutCount: number;
  testAverageTicket: number;
  testMarginRate: number;
  testOrderCount: number;
  testRepurchaseRate: number;
};

export type PromotionExperimentReport = {
  generatedAt: string;
  lines: PromotionExperimentLine[];
  summary: {
    averageMarginDelta: number;
    averageRepurchaseDelta: number;
    bestExperimentLabel?: string;
    claimCount: number;
    controlOrderCount: number;
    experimentCount: number;
    scaleCount: number;
    stockoutCount: number;
    stopCount: number;
    testOrderCount: number;
    watchCount: number;
  };
};

type ExperimentGroup = 'control' | 'test';

type ExperimentMetrics = {
  averageTicket: number;
  cost: number;
  marginRate: number;
  orderCount: number;
  orderIds: Set<string>;
  repurchaseRate: number;
  revenue: number;
};

type ExperimentDefinition = {
  label: string;
  productId?: string;
  scope: PromotionExperimentScope;
  scopeId: string;
  storeId?: string;
  targetPhones?: Set<string>;
};

const roundMoney = (value: number) => Math.round(value * 100) / 100;
const roundRate = (value: number) => Math.round(value * 1000) / 1000;

const nonCancelledStatuses = new Set(['confirmed', 'delivered', 'pending', 'ready']);

const hashText = (value: string) => {
  let hash = 0;

  for (let index = 0; index < value.length; index += 1) {
    hash = (hash * 31 + value.charCodeAt(index)) % 9973;
  }

  return hash;
};

const getExperimentGroup = (order: AdminOrder, salt: string): ExperimentGroup =>
  hashText(`${order.customerPhone}-${order.id}-${salt}`) % 2 === 0 ? 'test' : 'control';

const getProductCost = (product: Product | undefined, itemPrice: number, minMarginRate: number) =>
  product?.cost ?? itemPrice * Math.max(0, 1 - minMarginRate);

const getLineStockoutCount = (
  definition: ExperimentDefinition,
  products: Product[],
) => {
  if (definition.productId) {
    const product = products.find((item) => item.id === definition.productId);

    return product && product.stock <= (product.minStock ?? 5) ? 1 : 0;
  }

  const scopedProducts = products.filter((product) =>
    definition.scope === 'store'
      ? normalizeStoreId(product.storeId) === definition.storeId
      : product.active,
  );

  return scopedProducts.filter((product) => product.stock <= (product.minStock ?? 5)).length;
};

const createEmptyMetrics = (): ExperimentMetrics => ({
  averageTicket: 0,
  cost: 0,
  marginRate: 0,
  orderCount: 0,
  orderIds: new Set<string>(),
  repurchaseRate: 0,
  revenue: 0,
});

const orderMatchesDefinition = (order: AdminOrder, definition: ExperimentDefinition) => {
  if (!nonCancelledStatuses.has(order.status)) {
    return false;
  }

  if (definition.productId) {
    return order.items.some((item) => item.productId === definition.productId);
  }

  if (definition.targetPhones) {
    return definition.targetPhones.has(order.customerPhone);
  }

  if (definition.storeId) {
    return normalizeStoreId(order.storeId) === definition.storeId;
  }

  return false;
};

const getScopedOrderRevenueAndCost = (
  order: AdminOrder,
  definition: ExperimentDefinition,
  productsById: Map<string, Product>,
  minMarginRate: number,
) => {
  const scopedItems = definition.productId
    ? order.items.filter((item) => item.productId === definition.productId)
    : order.items;

  return scopedItems.reduce(
    (totals, item) => {
      const product = productsById.get(item.productId);
      const itemRevenue = Math.max(0, item.price * item.quantity);
      const itemCost = Math.max(0, getProductCost(product, item.price, minMarginRate) * item.quantity);

      return {
        cost: totals.cost + itemCost,
        revenue: totals.revenue + itemRevenue,
      };
    },
    { cost: 0, revenue: 0 },
  );
};

const finalizeMetrics = (
  draft: ExperimentMetrics,
  customerOrderCounts: Map<string, number>,
): ExperimentMetrics => {
  const customerCount = customerOrderCounts.size;
  const repurchasingCustomers = [...customerOrderCounts.values()].filter((orderCount) => orderCount > 1).length;

  return {
    ...draft,
    averageTicket: draft.orderCount > 0 ? roundMoney(draft.revenue / draft.orderCount) : 0,
    cost: roundMoney(draft.cost),
    marginRate: draft.revenue > 0 ? roundRate((draft.revenue - draft.cost) / draft.revenue) : 0,
    repurchaseRate: customerCount > 0 ? roundRate(repurchasingCustomers / customerCount) : 0,
    revenue: roundMoney(draft.revenue),
  };
};

const calculateExperimentMetrics = ({
  definition,
  minMarginRate,
  orders,
  products,
}: {
  definition: ExperimentDefinition;
  minMarginRate: number;
  orders: AdminOrder[];
  products: Product[];
}) => {
  const productsById = new Map(products.map((product) => [product.id, product]));
  const drafts: Record<ExperimentGroup, ExperimentMetrics> = {
    control: createEmptyMetrics(),
    test: createEmptyMetrics(),
  };
  const customerOrderCounts: Record<ExperimentGroup, Map<string, number>> = {
    control: new Map<string, number>(),
    test: new Map<string, number>(),
  };

  orders.forEach((order) => {
    if (!orderMatchesDefinition(order, definition)) {
      return;
    }

    const group = getExperimentGroup(order, definition.scopeId);
    const totals = getScopedOrderRevenueAndCost(order, definition, productsById, minMarginRate);

    if (totals.revenue <= 0) {
      return;
    }

    drafts[group].cost += totals.cost;
    drafts[group].orderCount += 1;
    drafts[group].orderIds.add(order.id);
    drafts[group].revenue += totals.revenue;
    customerOrderCounts[group].set(order.customerPhone, (customerOrderCounts[group].get(order.customerPhone) ?? 0) + 1);
  });

  return {
    control: finalizeMetrics(drafts.control, customerOrderCounts.control),
    test: finalizeMetrics(drafts.test, customerOrderCounts.test),
  };
};

const getClaimCount = (claims: OrderClaim[], orderIds: Set<string>) =>
  claims.filter((claim) => orderIds.has(claim.orderId)).length;

const getExperimentStatus = ({
  claimCount,
  controlOrderCount,
  marginDelta,
  minMarginRate,
  stockoutCount,
  testMarginRate,
  testOrderCount,
}: {
  claimCount: number;
  controlOrderCount: number;
  marginDelta: number;
  minMarginRate: number;
  stockoutCount: number;
  testMarginRate: number;
  testOrderCount: number;
}): PromotionExperimentStatus => {
  if (
    testMarginRate < minMarginRate ||
    marginDelta < -0.03 ||
    stockoutCount > 0 ||
    (testOrderCount > 0 && claimCount / testOrderCount >= 0.18)
  ) {
    return 'stop';
  }

  if (testOrderCount > 0 && controlOrderCount > 0 && marginDelta >= 0.02) {
    return 'scale';
  }

  return 'watch';
};

const getRecommendation = (status: PromotionExperimentStatus) => {
  if (status === 'scale') {
    return 'Escalar con limite de stock, control de margen y monitoreo de recompra.';
  }

  if (status === 'stop') {
    return 'Pausar antes de masificar: revisar margen, reclamos o quiebre de stock.';
  }

  return 'Mantener muestra con grupo control hasta tener senal suficiente.';
};

const createExperimentLine = ({
  claims,
  definition,
  minMarginRate,
  orders,
  products,
}: {
  claims: OrderClaim[];
  definition: ExperimentDefinition;
  minMarginRate: number;
  orders: AdminOrder[];
  products: Product[];
}): PromotionExperimentLine | null => {
  const metrics = calculateExperimentMetrics({ definition, minMarginRate, orders, products });
  const stockoutCount = getLineStockoutCount(definition, products);
  const claimCount = getClaimCount(claims, metrics.test.orderIds);
  const marginDelta = roundRate(metrics.test.marginRate - metrics.control.marginRate);
  const averageTicketDelta = roundMoney(metrics.test.averageTicket - metrics.control.averageTicket);
  const repurchaseDelta = roundRate(metrics.test.repurchaseRate - metrics.control.repurchaseRate);
  const orderCount = metrics.test.orderCount + metrics.control.orderCount;

  if (orderCount === 0 && stockoutCount === 0) {
    return null;
  }

  const status = getExperimentStatus({
    claimCount,
    controlOrderCount: metrics.control.orderCount,
    marginDelta,
    minMarginRate,
    stockoutCount,
    testMarginRate: metrics.test.marginRate,
    testOrderCount: metrics.test.orderCount,
  });

  return {
    averageTicketDelta,
    claimCount,
    controlAverageTicket: metrics.control.averageTicket,
    controlMarginRate: metrics.control.marginRate,
    controlOrderCount: metrics.control.orderCount,
    controlRepurchaseRate: metrics.control.repurchaseRate,
    id: `${definition.scope}-${definition.scopeId}`,
    label: definition.label,
    marginDelta,
    recommendation: getRecommendation(status),
    repurchaseDelta,
    scope: definition.scope,
    scopeId: definition.scopeId,
    status,
    stockoutCount,
    testAverageTicket: metrics.test.averageTicket,
    testMarginRate: metrics.test.marginRate,
    testOrderCount: metrics.test.orderCount,
    testRepurchaseRate: metrics.test.repurchaseRate,
  };
};

const getSegmentLabel = (segment: CustomerCrmTag) => {
  const labels: Record<CustomerCrmTag, string> = {
    alto_valor: 'Alto valor',
    frecuente: 'Frecuentes',
    inactivo: 'Inactivos',
    nuevo: 'Nuevos',
  };

  return labels[segment];
};

const buildExperimentDefinitions = ({
  customerInsights,
  orders,
  products,
  promotions,
}: {
  customerInsights: CustomerCrmInsight<AdminOrder>[];
  orders: AdminOrder[];
  products: Product[];
  promotions?: PromotionSettings | null;
}) => {
  const productsById = new Map(products.map((product) => [product.id, product]));
  const promotionProductIds = new Set<string>([
    ...(promotions?.offerProductIds ?? []),
    ...(promotions?.featuredProductIds ?? []),
    ...(promotions?.combos.filter((combo) => combo.active).flatMap((combo) => combo.productIds) ?? []),
  ]);
  const productDefinitions = [...promotionProductIds]
    .map((productId) => productsById.get(productId))
    .filter((product): product is Product => Boolean(product))
    .slice(0, 8)
    .map<ExperimentDefinition>((product) => ({
      label: `Promo ${product.name}`,
      productId: product.id,
      scope: 'product',
      scopeId: product.id,
    }));
  const segmentPhones = customerInsights.reduce<Map<CustomerCrmTag, Set<string>>>((groups, customer) => {
    groups.set(customer.segment, new Set([...(groups.get(customer.segment) ?? new Set<string>()), customer.phone]));
    return groups;
  }, new Map<CustomerCrmTag, Set<string>>());
  const segmentDefinitions = [...segmentPhones.entries()].map<ExperimentDefinition>(([segment, phones]) => ({
    label: `Segmento ${getSegmentLabel(segment)}`,
    scope: 'segment',
    scopeId: segment,
    targetPhones: phones,
  }));
  const storeIds = new Set([
    ...orders.map((order) => normalizeStoreId(order.storeId)),
    ...products.map((product) => normalizeStoreId(product.storeId)),
  ]);
  const storeDefinitions = [...storeIds].map<ExperimentDefinition>((storeId) => ({
    label: `Sucursal ${storeId}`,
    scope: 'store',
    scopeId: storeId,
    storeId,
  }));

  return [...productDefinitions, ...segmentDefinitions, ...storeDefinitions];
};

const compareExperimentLines = (first: PromotionExperimentLine, second: PromotionExperimentLine) => {
  const statusRank: Record<PromotionExperimentStatus, number> = { stop: 0, scale: 1, watch: 2 };

  if (statusRank[first.status] !== statusRank[second.status]) {
    return statusRank[first.status] - statusRank[second.status];
  }

  return second.marginDelta - first.marginDelta || second.testOrderCount - first.testOrderCount || first.label.localeCompare(second.label);
};

export const buildPromotionExperimentReport = ({
  claims = [],
  customerInsights = [],
  minMarginRate = 0.3,
  now = new Date(),
  orders,
  products,
  promotions,
}: {
  claims?: OrderClaim[];
  customerInsights?: CustomerCrmInsight<AdminOrder>[];
  minMarginRate?: number;
  now?: Date;
  orders: AdminOrder[];
  products: Product[];
  promotions?: PromotionSettings | null;
}): PromotionExperimentReport => {
  const definitions = buildExperimentDefinitions({ customerInsights, orders, products, promotions });
  const lines = definitions
    .map((definition) => createExperimentLine({ claims, definition, minMarginRate, orders, products }))
    .filter((line): line is PromotionExperimentLine => Boolean(line))
    .sort(compareExperimentLines);
  const bestExperiment = lines
    .filter((line) => line.status === 'scale')
    .sort((first, second) => second.marginDelta - first.marginDelta)[0];
  const totalMarginDelta = lines.reduce((total, line) => total + line.marginDelta, 0);
  const totalRepurchaseDelta = lines.reduce((total, line) => total + line.repurchaseDelta, 0);

  return {
    generatedAt: now.toISOString(),
    lines,
    summary: {
      averageMarginDelta: lines.length > 0 ? roundRate(totalMarginDelta / lines.length) : 0,
      averageRepurchaseDelta: lines.length > 0 ? roundRate(totalRepurchaseDelta / lines.length) : 0,
      bestExperimentLabel: bestExperiment?.label,
      claimCount: lines.reduce((total, line) => total + line.claimCount, 0),
      controlOrderCount: lines.reduce((total, line) => total + line.controlOrderCount, 0),
      experimentCount: lines.length,
      scaleCount: lines.filter((line) => line.status === 'scale').length,
      stockoutCount: lines.reduce((total, line) => total + line.stockoutCount, 0),
      stopCount: lines.filter((line) => line.status === 'stop').length,
      testOrderCount: lines.reduce((total, line) => total + line.testOrderCount, 0),
      watchCount: lines.filter((line) => line.status === 'watch').length,
    },
  };
};
