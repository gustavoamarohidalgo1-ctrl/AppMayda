import type { AdminOrder } from '../services/adminOrderService';
import type { StockMovement } from '../services/inventoryService';
import type { PromotionSettings } from '../services/promotionService';
import type { PurchaseEntry } from '../services/purchaseService';
import type { Category, Product } from '../types/shop';
import { classifyInventoryAdjustment } from './advancedInventory';
import type { OrderClaim } from './orderClaims';

export type ProductProfitabilityRecommendation = 'liquidate' | 'pause' | 'push' | 'raise_price' | 'watch';
export type ProductProfitabilityRisk = 'green' | 'red' | 'yellow';
export type ProductPurchaseCostTrend = 'down' | 'flat' | 'missing' | 'up';

export type ProductCategoryProfitabilityProductLine = {
  categoryId: string;
  categoryName: string;
  claimImpact: number;
  discountImpact: number;
  grossProfit: number;
  marginRate: number;
  netProfit: number;
  orderCount: number;
  productCost: number;
  productId: string;
  productName: string;
  promotionImpact: number;
  purchaseCostTrend: ProductPurchaseCostTrend;
  recommendation: ProductProfitabilityRecommendation;
  recommendationDetail: string;
  returnImpact: number;
  revenue: number;
  risk: ProductProfitabilityRisk;
  shrinkageImpact: number;
  stockCashTied: number;
  unitsSold: number;
};

export type ProductCategoryProfitabilityCategoryLine = {
  categoryId: string;
  categoryName: string;
  claimImpact: number;
  discountImpact: number;
  marginRate: number;
  netProfit: number;
  productCount: number;
  promotionImpact: number;
  recommendation: ProductProfitabilityRecommendation;
  returnImpact: number;
  revenue: number;
  shrinkageImpact: number;
  stockCashTied: number;
  unitsSold: number;
};

export type ProductCategoryProfitabilityReport = {
  categories: ProductCategoryProfitabilityCategoryLine[];
  generatedAt: string;
  products: ProductCategoryProfitabilityProductLine[];
  summary: {
    averageMarginRate: number;
    categoryCount: number;
    liquidateCount: number;
    lossProductCount: number;
    pauseCount: number;
    productCount: number;
    pushCount: number;
    raisePriceCount: number;
    stockCashTiedAmount: number;
    totalNetProfit: number;
    totalRevenue: number;
  };
};

type PurchaseCostSnapshot = {
  trend: ProductPurchaseCostTrend;
  unitCost?: number;
};

const roundMoney = (value: number) => Math.round(value * 100) / 100;
const roundRate = (value: number) => Math.round(value * 1000) / 1000;

const getOrderSubtotal = (order: AdminOrder) =>
  order.subtotal ?? order.items.reduce((total, item) => total + Math.max(0, item.price) * Math.max(0, item.quantity), 0);

const getOrderDiscount = (order: AdminOrder) =>
  Math.max(0, order.discount ?? getOrderSubtotal(order) + (order.deliveryFee ?? 0) - order.total);

const parseTime = (value?: string) => {
  const parsed = Date.parse(value ?? '');

  return Number.isNaN(parsed) ? 0 : parsed;
};

const getPurchaseSnapshot = (purchases: PurchaseEntry[], productId: string): PurchaseCostSnapshot => {
  const entries = purchases
    .filter((entry) => entry.productId === productId)
    .sort((first, second) => parseTime(second.receivedAt ?? second.createdAt) - parseTime(first.receivedAt ?? first.createdAt));
  const latest = entries[0];
  const previous = entries[1];

  if (!latest) {
    return { trend: 'missing' };
  }

  if (!previous) {
    const previousUnitCost = latest.previousUnitCost;

    if (previousUnitCost === undefined || previousUnitCost <= 0) {
      return { trend: 'flat', unitCost: latest.unitCost };
    }

    const difference = latest.unitCost - previousUnitCost;

    return {
      trend: Math.abs(difference) < 0.01 ? 'flat' : difference > 0 ? 'up' : 'down',
      unitCost: latest.unitCost,
    };
  }

  const difference = latest.unitCost - previous.unitCost;

  return {
    trend: Math.abs(difference) < 0.01 ? 'flat' : difference > 0 ? 'up' : 'down',
    unitCost: latest.unitCost,
  };
};

const getUnitCost = ({
  fallbackMargin,
  product,
  purchaseSnapshot,
}: {
  fallbackMargin: number;
  product: Product;
  purchaseSnapshot: PurchaseCostSnapshot;
}) => {
  if (typeof product.cost === 'number' && product.cost >= 0) {
    return product.cost;
  }

  if (typeof purchaseSnapshot.unitCost === 'number' && purchaseSnapshot.unitCost >= 0) {
    return purchaseSnapshot.unitCost;
  }

  return Math.max(0, product.price * (1 - Math.max(0, Math.min(1, fallbackMargin))));
};

const buildClaimImpactByProduct = (orders: AdminOrder[], claims: OrderClaim[]) => {
  const ordersById = new Map(orders.map((order) => [order.id, order]));
  const impactByProduct = new Map<string, number>();

  claims
    .filter((claim) => claim.status !== 'rejected')
    .forEach((claim) => {
      const order = ordersById.get(claim.orderId);

      if (!order) {
        return;
      }

      const subtotal = Math.max(0, getOrderSubtotal(order));
      const impact = Math.max(0, claim.compensation?.amount ?? claim.total * 0.05);

      order.items.forEach((item) => {
        const itemRevenue = Math.max(0, item.price) * Math.max(0, item.quantity);
        const share = subtotal > 0 ? itemRevenue / subtotal : 1 / Math.max(1, order.items.length);

        impactByProduct.set(item.productId, (impactByProduct.get(item.productId) ?? 0) + impact * share);
      });
    });

  return impactByProduct;
};

const buildShrinkageImpactByProduct = (
  productsById: Map<string, Product>,
  purchases: PurchaseEntry[],
  fallbackMargin: number,
  stockMovements: StockMovement[],
) => {
  const impactByProduct = new Map<string, number>();

  stockMovements.forEach((movement) => {
    const category = classifyInventoryAdjustment(movement);
    const isShrinkage = ['expiration', 'loss', 'waste'].includes(category);
    const isNegativeAdjustment = movement.type === 'adjustment' && movement.quantity < 0;

    if (!isShrinkage && !isNegativeAdjustment) {
      return;
    }

    const product = productsById.get(movement.productId);

    if (!product) {
      return;
    }

    const purchaseSnapshot = getPurchaseSnapshot(purchases, product.id);
    const unitCost = getUnitCost({ fallbackMargin, product, purchaseSnapshot });
    const impact = Math.abs(movement.quantity) * unitCost;

    impactByProduct.set(product.id, (impactByProduct.get(product.id) ?? 0) + impact);
  });

  return impactByProduct;
};

const getPromotionImpactRate = (product: Product, promotions?: PromotionSettings | null) => {
  if (!promotions) {
    return 0;
  }

  const promotedProductIds = new Set([
    ...promotions.featuredProductIds,
    ...promotions.offerProductIds,
    ...promotions.combos.filter((combo) => combo.active).flatMap((combo) => combo.productIds),
  ]);
  const isPromoted = promotedProductIds.has(product.id);
  const couponPressure = promotions.coupon.active ? 0.03 : 0;
  const offerPressure = isPromoted ? 0.05 : 0;
  const calendarPressure = promotions.offerSchedule.active ? 0.02 : 0;

  return Math.min(0.12, couponPressure + offerPressure + calendarPressure);
};

const getRecommendationDetail = (
  recommendation: ProductProfitabilityRecommendation,
  line: Pick<ProductCategoryProfitabilityProductLine, 'marginRate' | 'netProfit' | 'stockCashTied' | 'unitsSold'>,
) => {
  if (recommendation === 'liquidate') {
    return `Liquidar o mover stock: ${roundMoney(line.stockCashTied)} en caja inmovilizada.`;
  }

  if (recommendation === 'pause') {
    return `Pausar venta y corregir perdida neta de ${roundMoney(Math.abs(line.netProfit))}.`;
  }

  if (recommendation === 'raise_price') {
    return `Subir precio o renegociar costo: margen ${Math.round(line.marginRate * 100)}%.`;
  }

  if (recommendation === 'push') {
    return `Empujar en vitrina/campana: ${line.unitsSold} und. con margen sano.`;
  }

  return 'Observar hasta tener mas venta, costo o rotacion.';
};

const getProductRecommendation = ({
  claimImpact,
  discountImpact,
  marginRate,
  netProfit,
  revenue,
  shrinkageImpact,
  stockCashTied,
  unitsSold,
}: {
  claimImpact: number;
  discountImpact: number;
  marginRate: number;
  netProfit: number;
  revenue: number;
  shrinkageImpact: number;
  stockCashTied: number;
  unitsSold: number;
}): ProductProfitabilityRecommendation => {
  if (unitsSold <= 0 && stockCashTied >= 50) {
    return 'liquidate';
  }

  if (netProfit < 0 || (revenue > 0 && claimImpact + shrinkageImpact > revenue * 0.16)) {
    return 'pause';
  }

  if (revenue > 0 && (marginRate < 0.22 || discountImpact > revenue * 0.18)) {
    return 'raise_price';
  }

  if (unitsSold > 0 && marginRate >= 0.34) {
    return 'push';
  }

  return 'watch';
};

const getRisk = (recommendation: ProductProfitabilityRecommendation): ProductProfitabilityRisk => {
  if (recommendation === 'pause' || recommendation === 'liquidate') {
    return 'red';
  }

  if (recommendation === 'raise_price' || recommendation === 'watch') {
    return 'yellow';
  }

  return 'green';
};

const compareProducts = (first: ProductCategoryProfitabilityProductLine, second: ProductCategoryProfitabilityProductLine) => {
  const rank: Record<ProductProfitabilityRecommendation, number> = {
    liquidate: 0,
    pause: 1,
    raise_price: 2,
    push: 3,
    watch: 4,
  };

  return rank[first.recommendation] - rank[second.recommendation] ||
    second.stockCashTied - first.stockCashTied ||
    Math.abs(second.netProfit) - Math.abs(first.netProfit) ||
    first.productName.localeCompare(second.productName);
};

const getCategoryRecommendation = ({
  marginRate,
  netProfit,
  stockCashTied,
  unitsSold,
}: Pick<ProductCategoryProfitabilityCategoryLine, 'marginRate' | 'netProfit' | 'stockCashTied' | 'unitsSold'>): ProductProfitabilityRecommendation => {
  if (unitsSold <= 0 && stockCashTied >= 100) {
    return 'liquidate';
  }

  if (netProfit < 0) {
    return 'pause';
  }

  if (marginRate < 0.22) {
    return 'raise_price';
  }

  if (marginRate >= 0.34 && unitsSold > 0) {
    return 'push';
  }

  return 'watch';
};

export const buildProductCategoryProfitabilityReport = ({
  categories = [],
  claims = [],
  fallbackMargin = 0.3,
  now = new Date(),
  orders = [],
  products,
  promotions,
  purchases = [],
  stockMovements = [],
}: {
  categories?: Category[];
  claims?: OrderClaim[];
  fallbackMargin?: number;
  now?: Date;
  orders?: AdminOrder[];
  products: Product[];
  promotions?: PromotionSettings | null;
  purchases?: PurchaseEntry[];
  stockMovements?: StockMovement[];
}): ProductCategoryProfitabilityReport => {
  const categoryById = new Map(categories.map((category) => [category.id, category]));
  const productsById = new Map(products.map((product) => [product.id, product]));
  const activeOrders = orders.filter((order) => order.status !== 'cancelled');
  const claimImpactByProduct = buildClaimImpactByProduct(activeOrders, claims);
  const returnImpactByProduct = buildClaimImpactByProduct(
    activeOrders,
    claims.filter((claim) => ['damaged_product', 'missing_item', 'wrong_product'].includes(claim.reason)),
  );
  const shrinkageImpactByProduct = buildShrinkageImpactByProduct(productsById, purchases, fallbackMargin, stockMovements);
  const revenueByProduct = new Map<string, number>();
  const costByProduct = new Map<string, number>();
  const discountsByProduct = new Map<string, number>();
  const orderIdsByProduct = new Map<string, Set<string>>();
  const unitsByProduct = new Map<string, number>();

  activeOrders.forEach((order) => {
    const subtotal = Math.max(0, getOrderSubtotal(order));
    const discount = getOrderDiscount(order);

    order.items.forEach((item) => {
      const product = productsById.get(item.productId);

      if (!product) {
        return;
      }

      const purchaseSnapshot = getPurchaseSnapshot(purchases, product.id);
      const unitCost = getUnitCost({ fallbackMargin, product, purchaseSnapshot });
      const quantity = Math.max(0, item.quantity);
      const grossRevenue = Math.max(0, item.price) * quantity;
      const discountShare = subtotal > 0 ? discount * (grossRevenue / subtotal) : 0;
      const orderIds = orderIdsByProduct.get(product.id) ?? new Set<string>();

      orderIds.add(order.id);
      orderIdsByProduct.set(product.id, orderIds);
      revenueByProduct.set(product.id, (revenueByProduct.get(product.id) ?? 0) + grossRevenue);
      costByProduct.set(product.id, (costByProduct.get(product.id) ?? 0) + unitCost * quantity);
      discountsByProduct.set(product.id, (discountsByProduct.get(product.id) ?? 0) + discountShare);
      unitsByProduct.set(product.id, (unitsByProduct.get(product.id) ?? 0) + quantity);
    });
  });

  const productLines = products.map<ProductCategoryProfitabilityProductLine>((product) => {
    const purchaseSnapshot = getPurchaseSnapshot(purchases, product.id);
    const unitCost = getUnitCost({ fallbackMargin, product, purchaseSnapshot });
    const grossRevenue = revenueByProduct.get(product.id) ?? 0;
    const discountImpact = discountsByProduct.get(product.id) ?? 0;
    const revenue = Math.max(0, grossRevenue - discountImpact);
    const productCost = costByProduct.get(product.id) ?? 0;
    const grossProfit = grossRevenue - productCost;
    const claimImpact = claimImpactByProduct.get(product.id) ?? 0;
    const shrinkageImpact = shrinkageImpactByProduct.get(product.id) ?? 0;
    const returnImpact = returnImpactByProduct.get(product.id) ?? 0;
    const promotionImpact = grossRevenue * getPromotionImpactRate(product, promotions);
    const stockCashTied = product.stock > 0 ? product.stock * unitCost : 0;
    const netProfit = grossRevenue - productCost - discountImpact - claimImpact - shrinkageImpact - promotionImpact;
    const marginRate = revenue > 0 ? netProfit / revenue : 0;
    const recommendation = getProductRecommendation({
      claimImpact,
      discountImpact,
      marginRate,
      netProfit,
      revenue,
      shrinkageImpact,
      stockCashTied,
      unitsSold: unitsByProduct.get(product.id) ?? 0,
    });
    const category = categoryById.get(product.categoryId);
    const line = {
      categoryId: product.categoryId,
      categoryName: category?.name ?? 'Sin categoria',
      claimImpact: roundMoney(claimImpact),
      discountImpact: roundMoney(discountImpact),
      grossProfit: roundMoney(grossProfit),
      marginRate: roundRate(marginRate),
      netProfit: roundMoney(netProfit),
      orderCount: orderIdsByProduct.get(product.id)?.size ?? 0,
      productCost: roundMoney(productCost),
      productId: product.id,
      productName: product.name,
      promotionImpact: roundMoney(promotionImpact),
      purchaseCostTrend: purchaseSnapshot.trend,
      recommendation,
      recommendationDetail: '',
      returnImpact: roundMoney(returnImpact),
      revenue: roundMoney(revenue),
      risk: getRisk(recommendation),
      shrinkageImpact: roundMoney(shrinkageImpact),
      stockCashTied: roundMoney(stockCashTied),
      unitsSold: unitsByProduct.get(product.id) ?? 0,
    };

    return {
      ...line,
      recommendationDetail: getRecommendationDetail(recommendation, line),
    };
  }).sort(compareProducts);

  const categoryLines = [...productLines.reduce<Map<string, ProductCategoryProfitabilityCategoryLine>>((groups, line) => {
    const current = groups.get(line.categoryId) ?? {
      categoryId: line.categoryId,
      categoryName: line.categoryName,
      claimImpact: 0,
      discountImpact: 0,
      marginRate: 0,
      netProfit: 0,
      productCount: 0,
      promotionImpact: 0,
      recommendation: 'watch' as ProductProfitabilityRecommendation,
      returnImpact: 0,
      revenue: 0,
      shrinkageImpact: 0,
      stockCashTied: 0,
      unitsSold: 0,
    };

    groups.set(line.categoryId, {
      ...current,
      claimImpact: current.claimImpact + line.claimImpact,
      discountImpact: current.discountImpact + line.discountImpact,
      netProfit: current.netProfit + line.netProfit,
      productCount: current.productCount + 1,
      promotionImpact: current.promotionImpact + line.promotionImpact,
      returnImpact: current.returnImpact + line.returnImpact,
      revenue: current.revenue + line.revenue,
      shrinkageImpact: current.shrinkageImpact + line.shrinkageImpact,
      stockCashTied: current.stockCashTied + line.stockCashTied,
      unitsSold: current.unitsSold + line.unitsSold,
    });

    return groups;
  }, new Map()).values()].map((line) => {
    const marginRate = line.revenue > 0 ? line.netProfit / line.revenue : 0;
    const recommendation = getCategoryRecommendation({ ...line, marginRate });

    return {
      ...line,
      claimImpact: roundMoney(line.claimImpact),
      discountImpact: roundMoney(line.discountImpact),
      marginRate: roundRate(marginRate),
      netProfit: roundMoney(line.netProfit),
      promotionImpact: roundMoney(line.promotionImpact),
      recommendation,
      returnImpact: roundMoney(line.returnImpact),
      revenue: roundMoney(line.revenue),
      shrinkageImpact: roundMoney(line.shrinkageImpact),
      stockCashTied: roundMoney(line.stockCashTied),
    };
  }).sort((first, second) => second.netProfit - first.netProfit || first.categoryName.localeCompare(second.categoryName));
  const totalRevenue = productLines.reduce((total, line) => total + line.revenue, 0);
  const totalNetProfit = productLines.reduce((total, line) => total + line.netProfit, 0);

  return {
    categories: categoryLines,
    generatedAt: now.toISOString(),
    products: productLines,
    summary: {
      averageMarginRate: totalRevenue > 0 ? roundRate(totalNetProfit / totalRevenue) : 0,
      categoryCount: categoryLines.length,
      liquidateCount: productLines.filter((line) => line.recommendation === 'liquidate').length,
      lossProductCount: productLines.filter((line) => line.netProfit < 0).length,
      pauseCount: productLines.filter((line) => line.recommendation === 'pause').length,
      productCount: productLines.length,
      pushCount: productLines.filter((line) => line.recommendation === 'push').length,
      raisePriceCount: productLines.filter((line) => line.recommendation === 'raise_price').length,
      stockCashTiedAmount: roundMoney(productLines.reduce((total, line) => total + line.stockCashTied, 0)),
      totalNetProfit: roundMoney(totalNetProfit),
      totalRevenue: roundMoney(totalRevenue),
    },
  };
};
