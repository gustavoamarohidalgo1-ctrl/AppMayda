import type { AdminOrder } from '../services/adminOrderService';
import type { Product } from '../types/shop';
import {
  calculateMarginRate,
  calculateMinimumPriceForMargin,
  DEFAULT_MIN_MARGIN_RATE,
} from './pricingMargin';

export type CompetitorPriceObservation = {
  competitorName: string;
  observedAt?: string;
  productId: string;
  price: number;
};

export type CompetitivePricingAction = 'build_combo' | 'hold' | 'lower' | 'pause_promo' | 'raise';
export type CompetitivePricingRisk = 'high' | 'low' | 'medium';
export type CompetitivePricingObservationSource = 'manual' | 'missing' | 'reference_price';

export type CompetitivePricingLine = {
  action: CompetitivePricingAction;
  competitorAveragePrice: number | null;
  competitorLowestPrice: number | null;
  cost: number | null;
  detail: string;
  marginRate: number | null;
  minAllowedPrice: number;
  observationCount: number;
  observationSource: CompetitivePricingObservationSource;
  price: number;
  priceGapRate: number | null;
  productId: string;
  productName: string;
  risk: CompetitivePricingRisk;
  rotation: number;
  stock: number;
  suggestedPrice: number;
};

export type CompetitivePricingReport = {
  generatedAt: string;
  lines: CompetitivePricingLine[];
  summary: {
    averagePriceGapRate: number;
    buildComboCount: number;
    holdCount: number;
    lowerCount: number;
    missingObservationCount: number;
    pausePromoCount: number;
    productCount: number;
    raiseCount: number;
  };
};

const roundMoney = (value: number) => Math.round(value * 100) / 100;
const roundRate = (value: number) => Math.round(value * 1000) / 1000;

const getProductRotation = (product: Product, orders: AdminOrder[]) => {
  const soldFromOrders = orders.reduce((total, order) => {
    if (order.status === 'cancelled') {
      return total;
    }

    return total + order.items
      .filter((item) => item.productId === product.id)
      .reduce((itemTotal, item) => itemTotal + Math.max(0, item.quantity), 0);
  }, 0);

  return Math.max(soldFromOrders, product.soldCount ?? 0);
};

const getObservationsForProduct = (
  product: Product,
  observations: CompetitorPriceObservation[],
) => {
  const manualObservations = observations.filter((observation) => (
    observation.productId === product.id &&
    Number.isFinite(observation.price) &&
    observation.price > 0
  ));

  if (manualObservations.length > 0) {
    return {
      observations: manualObservations,
      source: 'manual' as const,
    };
  }

  if (product.oldPrice !== undefined && product.oldPrice > 0) {
    return {
      observations: [
        {
          competitorName: 'Referencia mercado',
          observedAt: product.updatedAt,
          price: product.oldPrice,
          productId: product.id,
        },
      ],
      source: 'reference_price' as const,
    };
  }

  return {
    observations: [],
    source: 'missing' as const,
  };
};

const getActionDetail = (action: CompetitivePricingAction) => {
  const details: Record<CompetitivePricingAction, string> = {
    build_combo: 'Competidor presiona precio; conviene proteger margen con combo o valor agregado.',
    hold: 'Mantener precio hasta tener mejor senal de competencia, stock o rotacion.',
    lower: 'Bajar con piso de margen y revisar quiebre antes de activar masivamente.',
    pause_promo: 'Pausar promo o descuento: el margen minimo quedaria comprometido.',
    raise: 'Subir gradualmente: hay espacio frente a competencia y margen saludable.',
  };

  return details[action];
};

const getCompetitiveAction = ({
  averagePrice,
  lowestPrice,
  marginRate,
  minMarginRate,
  minAllowedPrice,
  price,
  rotation,
  stock,
}: {
  averagePrice: number | null;
  lowestPrice: number | null;
  marginRate: number | null;
  minMarginRate: number;
  minAllowedPrice: number;
  price: number;
  rotation: number;
  stock: number;
}): { action: CompetitivePricingAction; suggestedPrice: number } => {
  if (marginRate !== null && marginRate < minMarginRate) {
    return { action: 'pause_promo', suggestedPrice: Math.max(price, minAllowedPrice) };
  }

  if (lowestPrice === null || averagePrice === null) {
    return { action: 'hold', suggestedPrice: price };
  }

  const competitorCheaper = lowestPrice < price * 0.95;
  const competitorHigher = averagePrice > price * 1.07;
  const stockHealthy = stock > 3;

  if (competitorCheaper && lowestPrice < minAllowedPrice) {
    return { action: 'build_combo', suggestedPrice: Math.max(price, minAllowedPrice) };
  }

  if (competitorCheaper && stockHealthy && rotation > 0) {
    return { action: 'lower', suggestedPrice: Math.max(minAllowedPrice, lowestPrice) };
  }

  if (competitorHigher && stockHealthy && (marginRate ?? 0) >= minMarginRate + 0.08) {
    return { action: 'raise', suggestedPrice: Math.min(averagePrice * 0.98, price * 1.08) };
  }

  return { action: 'hold', suggestedPrice: price };
};

const getCompetitiveRisk = ({
  action,
  marginRate,
  minMarginRate,
  priceGapRate,
}: {
  action: CompetitivePricingAction;
  marginRate: number | null;
  minMarginRate: number;
  priceGapRate: number | null;
}): CompetitivePricingRisk => {
  if (action === 'pause_promo' || marginRate === null || marginRate < minMarginRate) {
    return 'high';
  }

  if (action === 'build_combo' || action === 'lower' || Math.abs(priceGapRate ?? 0) >= 0.08) {
    return 'medium';
  }

  return 'low';
};

const buildCompetitiveLine = ({
  minMarginRate,
  observations,
  orders,
  product,
}: {
  minMarginRate: number;
  observations: CompetitorPriceObservation[];
  orders: AdminOrder[];
  product: Product;
}): CompetitivePricingLine => {
  const observationResult = getObservationsForProduct(product, observations);
  const prices = observationResult.observations.map((observation) => observation.price);
  const lowestPrice = prices.length > 0 ? Math.min(...prices) : null;
  const averagePrice = prices.length > 0
    ? roundMoney(prices.reduce((total, price) => total + price, 0) / prices.length)
    : null;
  const cost = product.cost ?? null;
  const marginRate = cost === null ? null : calculateMarginRate(product.price, cost);
  const minAllowedPrice = calculateMinimumPriceForMargin(product.cost, minMarginRate);
  const rotation = getProductRotation(product, orders);
  const priceGapRate = averagePrice !== null && averagePrice > 0
    ? roundRate((product.price - averagePrice) / averagePrice)
    : null;
  const { action, suggestedPrice } = getCompetitiveAction({
    averagePrice,
    lowestPrice,
    marginRate,
    minMarginRate,
    minAllowedPrice,
    price: product.price,
    rotation,
    stock: product.stock,
  });
  const risk = getCompetitiveRisk({ action, marginRate, minMarginRate, priceGapRate });

  return {
    action,
    competitorAveragePrice: averagePrice,
    competitorLowestPrice: lowestPrice,
    cost,
    detail: getActionDetail(action),
    marginRate,
    minAllowedPrice,
    observationCount: observationResult.observations.length,
    observationSource: observationResult.source,
    price: product.price,
    priceGapRate,
    productId: product.id,
    productName: product.name,
    risk,
    rotation,
    stock: product.stock,
    suggestedPrice: roundMoney(suggestedPrice),
  };
};

const compareCompetitiveLines = (first: CompetitivePricingLine, second: CompetitivePricingLine) => {
  const riskRank: Record<CompetitivePricingRisk, number> = { high: 0, medium: 1, low: 2 };

  if (riskRank[first.risk] !== riskRank[second.risk]) {
    return riskRank[first.risk] - riskRank[second.risk];
  }

  return second.rotation - first.rotation || first.productName.localeCompare(second.productName);
};

export const buildCompetitivePricingReport = ({
  minMarginRate = DEFAULT_MIN_MARGIN_RATE,
  now = new Date(),
  observations = [],
  orders,
  products,
}: {
  minMarginRate?: number;
  now?: Date;
  observations?: CompetitorPriceObservation[];
  orders: AdminOrder[];
  products: Product[];
}): CompetitivePricingReport => {
  const lines = products
    .filter((product) => product.active)
    .map((product) => buildCompetitiveLine({ minMarginRate, observations, orders, product }))
    .sort(compareCompetitiveLines);
  const pricedGapLines = lines.filter((line) => line.priceGapRate !== null);

  return {
    generatedAt: now.toISOString(),
    lines,
    summary: {
      averagePriceGapRate: pricedGapLines.length > 0
        ? roundRate(pricedGapLines.reduce((total, line) => total + (line.priceGapRate ?? 0), 0) / pricedGapLines.length)
        : 0,
      buildComboCount: lines.filter((line) => line.action === 'build_combo').length,
      holdCount: lines.filter((line) => line.action === 'hold').length,
      lowerCount: lines.filter((line) => line.action === 'lower').length,
      missingObservationCount: lines.filter((line) => line.observationSource === 'missing').length,
      pausePromoCount: lines.filter((line) => line.action === 'pause_promo').length,
      productCount: lines.length,
      raiseCount: lines.filter((line) => line.action === 'raise').length,
    },
  };
};
