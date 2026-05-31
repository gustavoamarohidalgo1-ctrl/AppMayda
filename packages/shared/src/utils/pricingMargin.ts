import type { PromoCombo, PromotionSettings } from '../services/promotionService';
import type { Product } from '../types/shop';
import type { PurchaseEntry } from './purchasePlanning';
import { normalizePurchaseEntry, sortPurchaseEntries } from './purchasePlanning';

export const DEFAULT_MIN_MARGIN_RATE = 0.22;
export const DEFAULT_REVIEW_MARGIN_BUFFER = 0.08;

export type PricingMarginStatus = 'blocked' | 'healthy' | 'review';
export type SupplierCostTrend = 'down' | 'flat' | 'missing' | 'up';

export type ProductPricingOptions = {
  minMarginRate?: number;
  purchases?: PurchaseEntry[];
  reviewMarginBuffer?: number;
};

export type ProductPricingCostHistory = {
  latestCost?: number;
  lastPurchasedAt?: string;
  lastSupplierName?: string;
  previousCost?: number;
  receivedPurchaseCount: number;
  trend: SupplierCostTrend;
  trendAmount: number;
  trendRate: number | null;
};

export type ProductPricingSignal = {
  cost?: number;
  costTrend: SupplierCostTrend;
  historicalCost?: number;
  lastPurchasedAt?: string;
  lastSupplierName?: string;
  marginRate: number | null;
  maximumSafeDiscountAmount: number;
  maximumSafeDiscountRate: number | null;
  minAllowedPrice: number;
  productId: string;
  productName: string;
  profit: number | null;
  reasons: string[];
  sellAtLossRisk: boolean;
  status: PricingMarginStatus;
  supplierTrendAmount: number;
  supplierTrendRate: number | null;
  suggestedPrice: number;
  unitPrice: number;
};

export type PricingGuardReport = {
  lines: ProductPricingSignal[];
  summary: {
    averageMarginRate: number;
    blockedCount: number;
    healthyCount: number;
    historicalCostCoverageCount: number;
    missingCostCount: number;
    minMarginRate: number;
    reviewCount: number;
    sellAtLossRiskCount: number;
    supplierCostUpCount: number;
    totalProducts: number;
  };
};

export type PromotionMarginGuardLine = {
  cost: number;
  costTrend: SupplierCostTrend;
  historicalCost?: number;
  id: string;
  label: string;
  lastSupplierName?: string;
  marginRate: number | null;
  maximumSafeDiscountAmount: number;
  minAllowedPrice: number;
  reason: string;
  sellAtLossRisk: boolean;
  status: PricingMarginStatus;
  suggestedPrice: number;
  type: 'combo' | 'coupon' | 'offer_product';
  unitPrice: number;
};

export type PromotionMarginGuardReport = {
  blocksPromotionChanges: boolean;
  lines: PromotionMarginGuardLine[];
  summary: {
    activeComboCount: number;
    blockedCount: number;
    couponRisk: boolean;
    minMarginRate: number;
    offerProductCount: number;
    reviewCount: number;
  };
};

const roundMoney = (value: number) => Math.round(value * 100) / 100;

const normalizePositiveNumber = (value: number | undefined, fallback = 0) =>
  Number.isFinite(value) && value !== undefined ? Math.max(0, value) : fallback;

const buildProductCostHistory = (
  productId: string,
  purchases: PurchaseEntry[] = [],
): ProductPricingCostHistory => {
  const productPurchases = sortPurchaseEntries(
    purchases
      .map(normalizePurchaseEntry)
      .filter((entry) => entry.productId === productId && entry.status === 'received' && entry.unitCost > 0),
  );
  const latestPurchase = productPurchases[0];
  const previousPurchase = productPurchases[1];
  const latestCost = latestPurchase?.unitCost;
  const previousCost =
    latestPurchase?.previousUnitCost !== undefined && latestPurchase.previousUnitCost !== latestCost
      ? latestPurchase.previousUnitCost
      : previousPurchase?.unitCost;
  const trendAmount =
    latestCost !== undefined && previousCost !== undefined
      ? roundMoney(latestCost - previousCost)
      : 0;
  const trendRate =
    latestCost !== undefined && previousCost !== undefined && previousCost > 0
      ? trendAmount / previousCost
      : null;
  const trend: SupplierCostTrend =
    latestCost === undefined
      ? 'missing'
      : Math.abs(trendAmount) < 0.01
        ? 'flat'
        : trendAmount > 0
          ? 'up'
          : 'down';

  return {
    latestCost,
    lastPurchasedAt: latestPurchase?.receivedAt ?? latestPurchase?.createdAt,
    lastSupplierName: latestPurchase?.supplierName,
    previousCost,
    receivedPurchaseCount: productPurchases.length,
    trend,
    trendAmount,
    trendRate,
  };
};

export const calculateMarginRate = (price: number, cost?: number) => {
  const normalizedPrice = normalizePositiveNumber(price);
  const normalizedCost = normalizePositiveNumber(cost);

  if (normalizedPrice <= 0 || cost === undefined) {
    return null;
  }

  return (normalizedPrice - normalizedCost) / normalizedPrice;
};

export const calculateMinimumPriceForMargin = (cost: number | undefined, minMarginRate = DEFAULT_MIN_MARGIN_RATE) => {
  const normalizedCost = normalizePositiveNumber(cost);
  const cappedMargin = Math.min(Math.max(minMarginRate, 0), 0.95);

  if (normalizedCost <= 0) {
    return 0;
  }

  return roundMoney(normalizedCost / (1 - cappedMargin));
};

export const calculateSuggestedPriceForMargin = (
  cost: number | undefined,
  minMarginRate = DEFAULT_MIN_MARGIN_RATE,
  reviewMarginBuffer = DEFAULT_REVIEW_MARGIN_BUFFER,
) => calculateMinimumPriceForMargin(cost, minMarginRate + reviewMarginBuffer);

export const evaluateProductPricing = (
  product: Pick<Product, 'cost' | 'id' | 'name' | 'price'>,
  {
    minMarginRate = DEFAULT_MIN_MARGIN_RATE,
    purchases = [],
    reviewMarginBuffer = DEFAULT_REVIEW_MARGIN_BUFFER,
  }: ProductPricingOptions = {},
): ProductPricingSignal => {
  const unitPrice = normalizePositiveNumber(product.price);
  const costHistory = buildProductCostHistory(product.id, purchases);
  const productCost = product.cost === undefined ? undefined : normalizePositiveNumber(product.cost);
  const cost = productCost ?? costHistory.latestCost;
  const minAllowedPrice = calculateMinimumPriceForMargin(cost, minMarginRate);
  const suggestedPrice = Math.max(unitPrice, calculateSuggestedPriceForMargin(cost, minMarginRate, reviewMarginBuffer));
  const marginRate = calculateMarginRate(unitPrice, cost);
  const profit = cost === undefined ? null : roundMoney(unitPrice - cost);
  const maximumSafeDiscountAmount = Math.max(0, unitPrice - minAllowedPrice);
  const maximumSafeDiscountRate = unitPrice > 0 ? maximumSafeDiscountAmount / unitPrice : null;
  const reasons: string[] = [];
  let status: PricingMarginStatus = 'healthy';

  if (productCost === undefined && costHistory.latestCost !== undefined) {
    status = 'review';
    reasons.push('Falta costo en ficha; se usa ultimo costo historico.');
  }

  if (cost === undefined) {
    status = 'review';
    reasons.push('Falta costo unitario para calcular margen.');
  } else if (unitPrice <= cost) {
    status = 'blocked';
    reasons.push('El precio vende al costo o con perdida.');
  } else if (unitPrice < minAllowedPrice || (marginRate ?? 0) < minMarginRate) {
    status = 'blocked';
    reasons.push(`Margen menor al minimo ${Math.round(minMarginRate * 100)}%.`);
  } else if ((marginRate ?? 0) < minMarginRate + reviewMarginBuffer) {
    status = 'review';
    reasons.push('Margen cerca del minimo, revisar antes de promocionar.');
  }

  if (status === 'healthy' && costHistory.trend === 'up' && (marginRate ?? 0) < minMarginRate + reviewMarginBuffer * 1.5) {
    status = 'review';
    reasons.push('Costo de proveedor viene subiendo y puede consumir margen.');
  }

  return {
    cost,
    costTrend: costHistory.trend,
    historicalCost: costHistory.latestCost,
    lastPurchasedAt: costHistory.lastPurchasedAt,
    lastSupplierName: costHistory.lastSupplierName,
    marginRate,
    maximumSafeDiscountAmount: roundMoney(maximumSafeDiscountAmount),
    maximumSafeDiscountRate,
    minAllowedPrice,
    productId: product.id,
    productName: product.name,
    profit,
    reasons,
    sellAtLossRisk: cost !== undefined && unitPrice <= cost,
    status,
    supplierTrendAmount: costHistory.trendAmount,
    supplierTrendRate: costHistory.trendRate,
    suggestedPrice: roundMoney(suggestedPrice),
    unitPrice,
  };
};

const comparePricingSignals = (first: ProductPricingSignal, second: ProductPricingSignal) => {
  const statusRank: Record<PricingMarginStatus, number> = { blocked: 0, review: 1, healthy: 2 };

  if (statusRank[first.status] !== statusRank[second.status]) {
    return statusRank[first.status] - statusRank[second.status];
  }

  return (first.marginRate ?? -1) - (second.marginRate ?? -1);
};

export const buildPricingGuardReport = (
  products: Product[],
  options: ProductPricingOptions = {},
): PricingGuardReport => {
  const lines = products.map((product) => evaluateProductPricing(product, options)).sort(comparePricingSignals);
  const pricedLines = lines.filter((line) => line.marginRate !== null);
  const totalMargin = pricedLines.reduce((total, line) => total + (line.marginRate ?? 0), 0);

  return {
    lines,
    summary: {
      averageMarginRate: pricedLines.length > 0 ? totalMargin / pricedLines.length : 0,
      blockedCount: lines.filter((line) => line.status === 'blocked').length,
      healthyCount: lines.filter((line) => line.status === 'healthy').length,
      historicalCostCoverageCount: lines.filter((line) => line.historicalCost !== undefined).length,
      missingCostCount: lines.filter((line) => line.cost === undefined).length,
      minMarginRate: options?.minMarginRate ?? DEFAULT_MIN_MARGIN_RATE,
      reviewCount: lines.filter((line) => line.status === 'review').length,
      sellAtLossRiskCount: lines.filter((line) => line.sellAtLossRisk).length,
      supplierCostUpCount: lines.filter((line) => line.costTrend === 'up').length,
      totalProducts: lines.length,
    },
  };
};

export const evaluateComboMarginGuard = (
  combo: PromoCombo,
  products: Product[],
  options: ProductPricingOptions = {},
): PromotionMarginGuardLine => {
  const productById = new Map(products.map((product) => [product.id, product]));
  const comboProducts = combo.productIds.map((productId) => productById.get(productId)).filter(Boolean) as Product[];
  const comboSignals = comboProducts.map((product) => evaluateProductPricing(product, options));
  const cost = comboSignals.reduce((total, signal) => total + normalizePositiveNumber(signal.cost), 0);
  const missingCostCount = comboSignals.filter((signal) => signal.cost === undefined).length;
  const minMarginRate = options?.minMarginRate ?? DEFAULT_MIN_MARGIN_RATE;
  const minAllowedPrice = calculateMinimumPriceForMargin(cost, minMarginRate);
  const suggestedPrice = Math.max(combo.price, calculateSuggestedPriceForMargin(cost, minMarginRate, options?.reviewMarginBuffer));
  const marginRate = comboProducts.length > 0 && missingCostCount === 0 ? calculateMarginRate(combo.price, cost) : null;
  const maximumSafeDiscountAmount = Math.max(0, combo.price - minAllowedPrice);
  const hasSupplierCostUp = comboSignals.some((signal) => signal.costTrend === 'up');
  let status: PricingMarginStatus = 'healthy';
  let reason = 'Margen saludable para activar.';

  if (comboProducts.length !== combo.productIds.length || missingCostCount > 0) {
    status = 'review';
    reason = 'Faltan costos o productos para validar el combo.';
  } else if (combo.price <= cost || combo.price < minAllowedPrice || (marginRate ?? 0) < minMarginRate) {
    status = 'blocked';
    reason = `El combo queda bajo el margen minimo ${Math.round(minMarginRate * 100)}%.`;
  } else if ((marginRate ?? 0) < minMarginRate + (options?.reviewMarginBuffer ?? DEFAULT_REVIEW_MARGIN_BUFFER)) {
    status = 'review';
    reason = 'Combo cerca del margen minimo.';
  } else if (hasSupplierCostUp) {
    status = 'review';
    reason = 'Combo con costo de proveedor al alza.';
  }

  return {
    cost: roundMoney(cost),
    costTrend: hasSupplierCostUp ? 'up' : comboSignals.some((signal) => signal.costTrend === 'down') ? 'down' : 'flat',
    historicalCost: roundMoney(comboSignals.reduce((total, signal) => total + normalizePositiveNumber(signal.historicalCost), 0)),
    id: combo.id,
    label: combo.name,
    lastSupplierName: comboSignals.find((signal) => signal.lastSupplierName)?.lastSupplierName,
    marginRate,
    maximumSafeDiscountAmount: roundMoney(maximumSafeDiscountAmount),
    minAllowedPrice,
    reason,
    sellAtLossRisk: combo.price <= cost,
    status,
    suggestedPrice: roundMoney(suggestedPrice),
    type: 'combo',
    unitPrice: combo.price,
  };
};

export const evaluatePromotionMarginGuard = (
  settings: PromotionSettings,
  products: Product[],
  options: ProductPricingOptions = {},
): PromotionMarginGuardReport => {
  const productById = new Map(products.map((product) => [product.id, product]));
  const minMarginRate = options?.minMarginRate ?? DEFAULT_MIN_MARGIN_RATE;
  const productSignals = settings.offerProductIds
    .map((productId) => productById.get(productId))
    .filter(Boolean)
    .map((product) => evaluateProductPricing(product as Product, options))
    .filter((signal) => signal.status !== 'healthy')
    .map<PromotionMarginGuardLine>((signal) => ({
      cost: signal.cost ?? 0,
      costTrend: signal.costTrend,
      historicalCost: signal.historicalCost,
      id: signal.productId,
      label: signal.productName,
      lastSupplierName: signal.lastSupplierName,
      marginRate: signal.marginRate,
      maximumSafeDiscountAmount: signal.maximumSafeDiscountAmount,
      minAllowedPrice: signal.minAllowedPrice,
      reason: signal.reasons[0] ?? 'Producto necesita revision de margen.',
      sellAtLossRisk: signal.sellAtLossRisk,
      status: signal.status,
      suggestedPrice: signal.suggestedPrice,
      type: 'offer_product',
      unitPrice: signal.unitPrice,
    }));
  const comboLines = settings.combos
    .filter((combo) => combo.active)
    .map((combo) => evaluateComboMarginGuard(combo, products, options))
    .filter((line) => line.status !== 'healthy');
  const pricedProducts = products
    .map((product) => evaluateProductPricing(product, options))
    .filter((signal) => signal.marginRate !== null);
  const averageMarginRate =
    pricedProducts.length > 0
      ? pricedProducts.reduce((total, signal) => total + (signal.marginRate ?? 0), 0) / pricedProducts.length
      : 0;
  const couponDiscountRate =
    settings.coupon.active && settings.coupon.minAmount > 0
      ? settings.coupon.discountAmount / settings.coupon.minAmount
      : 0;
  const couponStatus: PricingMarginStatus =
    !settings.coupon.active || couponDiscountRate <= 0
      ? 'healthy'
      : settings.coupon.discountAmount >= settings.coupon.minAmount || couponDiscountRate >= averageMarginRate
        ? 'blocked'
        : couponDiscountRate >= Math.max(0, averageMarginRate - minMarginRate)
          ? 'review'
          : 'healthy';
  const couponLine: PromotionMarginGuardLine[] = couponStatus === 'healthy'
    ? []
    : [{
        cost: 0,
        costTrend: 'missing',
        id: settings.coupon.code || 'coupon',
        label: settings.coupon.code || 'Cupon activo',
        marginRate: averageMarginRate,
        maximumSafeDiscountAmount: Math.max(0, settings.coupon.minAmount - settings.coupon.discountAmount),
        minAllowedPrice: 0,
        reason: couponStatus === 'blocked'
          ? 'El descuento puede absorber el margen promedio.'
          : 'El descuento queda cerca del margen promedio del catalogo.',
        sellAtLossRisk: couponStatus === 'blocked',
        status: couponStatus,
        suggestedPrice: Math.max(0, settings.coupon.discountAmount),
        type: 'coupon',
        unitPrice: settings.coupon.discountAmount,
      }];
  const lines = [...comboLines, ...productSignals, ...couponLine].sort((first, second) => {
    const statusRank: Record<PricingMarginStatus, number> = { blocked: 0, review: 1, healthy: 2 };

    return statusRank[first.status] - statusRank[second.status];
  });

  return {
    blocksPromotionChanges: lines.some((line) => line.status === 'blocked'),
    lines,
    summary: {
      activeComboCount: settings.combos.filter((combo) => combo.active).length,
      blockedCount: lines.filter((line) => line.status === 'blocked').length,
      couponRisk: couponStatus !== 'healthy',
      minMarginRate,
      offerProductCount: settings.offerProductIds.length,
      reviewCount: lines.filter((line) => line.status === 'review').length,
    },
  };
};
