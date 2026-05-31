import type { AdminOrder } from '../services/adminOrderService';
import type { Product } from '../types/shop';
import {
  buildCompetitivePricingReport,
  type CompetitivePricingLine,
  type CompetitivePricingReport,
  type CompetitorPriceObservation,
} from './competitivePricing';
import type { CustomerCrmInsight } from './customerCrm';
import type { CustomerProfitabilityReport } from './customerProfitability';
import type { DemandForecastReport } from './demandForecast';
import { normalizeStoreId } from './multiStore';
import type { OrderClaim } from './orderClaims';
import type { PaymentReconciliationReport } from './paymentReconciliation';
import { calculateMarginRate } from './pricingMargin';
import type { ProjectedCashFlowReport } from './projectedCashFlow';

export type DynamicPricingAction = 'bundle' | 'hold' | 'lower' | 'protect_margin' | 'raise';
export type OptimizationRisk = 'green' | 'red' | 'yellow';
export type DynamicPricingDemandSignal = 'cold' | 'hot' | 'normal';
export type DynamicPricingStockSignal = 'healthy' | 'low' | 'out_of_stock' | 'overstock';
export type DynamicPricingDateSignal = 'campaign' | 'fortnight' | 'normal' | 'weekend';

export type DynamicPricingLine = {
  action: DynamicPricingAction;
  competitorAction: CompetitivePricingLine['action'];
  currentMarginRate: number | null;
  currentPrice: number;
  dateSignal: DynamicPricingDateSignal;
  demandSignal: DynamicPricingDemandSignal;
  expectedDemandUnits: number;
  expectedMarginRate: number | null;
  id: string;
  minAllowedPrice: number;
  productId: string;
  productName: string;
  reasons: string[];
  risk: OptimizationRisk;
  stock: number;
  stockSignal: DynamicPricingStockSignal;
  storeId: string;
  suggestedPrice: number;
  suggestedPriceChangeRate: number;
};

export type DynamicPricingReport = {
  generatedAt: string;
  lines: DynamicPricingLine[];
  summary: {
    averageSuggestedPriceChangeRate: number;
    bundleCount: number;
    holdCount: number;
    lowerCount: number;
    productCount: number;
    protectMarginCount: number;
    raiseCount: number;
    redRiskCount: number;
    yellowRiskCount: number;
  };
};

export type OrderRiskAreaScore = {
  detail: string;
  score: number;
};

export type OrderRiskScoreLine = {
  customerName: string;
  customerPhone: string;
  deliveryRisk: OrderRiskAreaScore;
  fraudRisk: OrderRiskAreaScore;
  id: string;
  orderId: string;
  paymentRisk: OrderRiskAreaScore;
  reasons: string[];
  risk: OptimizationRisk;
  score: number;
  statusRisk: OrderRiskAreaScore;
  storeId: string;
  total: number;
};

export type OrderRiskScoreReport = {
  generatedAt: string;
  lines: OrderRiskScoreLine[];
  summary: {
    averageRiskScore: number;
    highValueRiskCount: number;
    orderCount: number;
    redRiskCount: number;
    reviewBeforeDispatchCount: number;
    yellowRiskCount: number;
  };
};

export type CustomerAtRiskAction = 'pause_discounts' | 'recover' | 'recover_margin_safe' | 'vip_save' | 'watch';

export type CustomerAtRiskLine = {
  action: CustomerAtRiskAction;
  customerName: string;
  daysSinceLastContact: number | null;
  daysSinceLastOrder: number;
  futureValueEstimate: number;
  id: string;
  phone: string;
  reasons: string[];
  realMarginRate: number | null;
  risk: OptimizationRisk;
  score: number;
  segment: CustomerCrmInsight['segment'];
  suggestedMessage: string;
};

export type CustomerAtRiskReport = {
  generatedAt: string;
  lines: CustomerAtRiskLine[];
  summary: {
    customerCount: number;
    marginRiskCount: number;
    recoveryCandidateCount: number;
    redRiskCount: number;
    totalFutureValueAtRisk: number;
    vipAtRiskCount: number;
    yellowRiskCount: number;
  };
};

export type WeeklyBudgetBucketKey =
  | 'critical_purchases'
  | 'delivery'
  | 'emergency'
  | 'free_cash'
  | 'operating_expenses'
  | 'promotions'
  | 'refunds'
  | 'supplier_payables';

export type WeeklyOperatingBudgetBucket = {
  amount: number;
  detail: string;
  key: WeeklyBudgetBucketKey;
  label: string;
  locked: boolean;
  risk: OptimizationRisk;
};

export type WeeklyOperatingBudgetReport = {
  buckets: WeeklyOperatingBudgetBucket[];
  generatedAt: string;
  summary: {
    availableCash: number;
    coreCommittedAmount: number;
    forecastDays: number;
    freeCash: number;
    minimumCash: number;
    recommendedAction: string;
    risk: OptimizationRisk;
    safetyCashBuffer: number;
    totalBudgetedAmount: number;
  };
};

export type AdminOptimizationSnapshotKind =
  | 'catalog_quality'
  | 'courier_route_plan'
  | 'customer_risk'
  | 'dynamic_pricing'
  | 'order_risk_score'
  | 'promotion_experiment'
  | 'supplier_360'
  | 'weekly_operating_budget';

export type AdminOptimizationSnapshot = {
  generatedAt: string;
  id: string;
  kind: AdminOptimizationSnapshotKind;
  lines: unknown[];
  metadata: Record<string, unknown>;
  storeId: string;
  summary: Record<string, unknown>;
};

const roundMoney = (value: number) => Math.round(value * 100) / 100;
const roundRate = (value: number) => Math.round(value * 1000) / 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

const clampScore = (value: number) => Math.max(0, Math.min(100, Math.round(value)));

const getRiskFromScore = (score: number): OptimizationRisk => {
  if (score >= 70) {
    return 'red';
  }

  if (score >= 40) {
    return 'yellow';
  }

  return 'green';
};

const parseTime = (value?: string) => {
  const parsed = Date.parse(value ?? '');

  return Number.isNaN(parsed) ? 0 : parsed;
};

const getAgeMinutes = (value: string | undefined, now: Date) => {
  const timestamp = parseTime(value);

  return timestamp > 0 ? Math.max(0, Math.floor((now.getTime() - timestamp) / 60000)) : 0;
};

const getProductDemandById = (forecast?: DemandForecastReport) =>
  forecast?.lines.reduce<Map<string, number>>((totals, line) => {
    totals.set(line.productId, (totals.get(line.productId) ?? 0) + line.expectedDemand);
    return totals;
  }, new Map()) ?? new Map<string, number>();

const getProductDateSignal = (
  productId: string,
  forecast: DemandForecastReport | undefined,
  now: Date,
): DynamicPricingDateSignal => {
  const productLines = forecast?.lines.filter((line) => line.productId === productId) ?? [];

  if (productLines.some((line) => line.factors.some((factor) => /campana|promo|campaign/i.test(factor)))) {
    return 'campaign';
  }

  const day = now.getDate();

  if ((day >= 14 && day <= 16) || day >= 28) {
    return 'fortnight';
  }

  if (now.getDay() === 0 || now.getDay() === 6) {
    return 'weekend';
  }

  return 'normal';
};

const getDemandSignal = (expectedDemandUnits: number, minStock: number): DynamicPricingDemandSignal => {
  if (expectedDemandUnits <= 0) {
    return 'cold';
  }

  if (expectedDemandUnits >= Math.max(4, minStock * 2)) {
    return 'hot';
  }

  return 'normal';
};

const getStockSignal = (product: Product, expectedDemandUnits: number): DynamicPricingStockSignal => {
  const minStock = Math.max(1, product.minStock ?? 5);

  if (product.stock <= 0) {
    return 'out_of_stock';
  }

  if (product.stock <= minStock) {
    return 'low';
  }

  if (product.stock >= Math.max(minStock * 4, expectedDemandUnits * 3, 20)) {
    return 'overstock';
  }

  return 'healthy';
};

const mapCompetitiveAction = (action: CompetitivePricingLine['action']): DynamicPricingAction => {
  if (action === 'pause_promo') {
    return 'protect_margin';
  }

  if (action === 'build_combo') {
    return 'bundle';
  }

  if (action === 'lower' || action === 'raise') {
    return action;
  }

  return 'hold';
};

const pushReason = (reasons: string[], condition: boolean, reason: string) => {
  if (condition) {
    reasons.push(reason);
  }
};

const buildDynamicPricingLine = ({
  competitiveLine,
  demandForecastReport,
  expectedDemandUnits,
  now,
  product,
}: {
  competitiveLine: CompetitivePricingLine;
  demandForecastReport?: DemandForecastReport;
  expectedDemandUnits: number;
  now: Date;
  product: Product;
}): DynamicPricingLine => {
  const minStock = Math.max(1, product.minStock ?? 5);
  const demandSignal = getDemandSignal(expectedDemandUnits, minStock);
  const stockSignal = getStockSignal(product, expectedDemandUnits);
  const dateSignal = getProductDateSignal(product.id, demandForecastReport, now);
  const currentMarginRate = product.cost !== undefined ? calculateMarginRate(product.price, product.cost) : null;
  let action = mapCompetitiveAction(competitiveLine.action);
  let suggestedPrice = competitiveLine.suggestedPrice;
  const reasons: string[] = [];

  pushReason(reasons, currentMarginRate === null, 'Falta costo confiable para decidir precio.');
  pushReason(reasons, competitiveLine.observationSource === 'manual', 'Tiene observacion manual de competencia.');
  pushReason(reasons, demandSignal === 'hot', 'Demanda proyectada alta.');
  pushReason(reasons, demandSignal === 'cold', 'Demanda proyectada baja o sin senal.');
  pushReason(reasons, stockSignal === 'low' || stockSignal === 'out_of_stock', 'Stock limitado frente a minimo.');
  pushReason(reasons, stockSignal === 'overstock', 'Stock alto frente a demanda esperada.');
  pushReason(reasons, dateSignal === 'campaign', 'Fecha con campana activa.');
  pushReason(reasons, dateSignal === 'fortnight', 'Fecha sensible por quincena o fin de mes.');

  if (currentMarginRate === null || currentMarginRate < 0.18) {
    action = 'protect_margin';
    suggestedPrice = Math.max(product.price, competitiveLine.minAllowedPrice);
  } else if (stockSignal === 'low' && demandSignal === 'hot') {
    action = 'raise';
    suggestedPrice = Math.max(suggestedPrice, product.price * 1.06);
  } else if (stockSignal === 'overstock' && demandSignal === 'cold') {
    action = 'lower';
    suggestedPrice = Math.max(competitiveLine.minAllowedPrice, product.price * 0.95);
  } else if (dateSignal === 'campaign' && competitiveLine.action === 'build_combo') {
    action = 'bundle';
    suggestedPrice = Math.max(product.price, competitiveLine.minAllowedPrice);
  }

  suggestedPrice = roundMoney(Math.max(competitiveLine.minAllowedPrice, suggestedPrice));
  const expectedMarginRate = product.cost !== undefined ? calculateMarginRate(suggestedPrice, product.cost) : null;
  const risk: OptimizationRisk =
    action === 'protect_margin' || expectedMarginRate === null || expectedMarginRate < 0.18
      ? 'red'
      : action === 'lower' || action === 'bundle' || stockSignal === 'low' || stockSignal === 'out_of_stock'
        ? 'yellow'
        : 'green';

  return {
    action,
    competitorAction: competitiveLine.action,
    currentMarginRate,
    currentPrice: product.price,
    dateSignal,
    demandSignal,
    expectedDemandUnits,
    expectedMarginRate,
    id: `dynamic-pricing-${product.id}`,
    minAllowedPrice: competitiveLine.minAllowedPrice,
    productId: product.id,
    productName: product.name,
    reasons: reasons.length > 0 ? reasons : ['Sin senales criticas; mantener seguimiento.'],
    risk,
    stock: product.stock,
    stockSignal,
    storeId: normalizeStoreId(product.storeId),
    suggestedPrice,
    suggestedPriceChangeRate: product.price > 0 ? roundRate((suggestedPrice - product.price) / product.price) : 0,
  };
};

export const buildDynamicPricingReport = ({
  competitorObservations = [],
  demandForecastReport,
  minMarginRate,
  now = new Date(),
  orders,
  products,
}: {
  competitorObservations?: CompetitorPriceObservation[];
  demandForecastReport?: DemandForecastReport;
  minMarginRate?: number;
  now?: Date;
  orders: AdminOrder[];
  products: Product[];
}): DynamicPricingReport => {
  const competitiveReport: CompetitivePricingReport = buildCompetitivePricingReport({
    minMarginRate,
    now,
    observations: competitorObservations,
    orders,
    products,
  });
  const demandByProductId = getProductDemandById(demandForecastReport);
  const activeProductsById = new Map(products.filter((product) => product.active).map((product) => [product.id, product]));
  const lines = competitiveReport.lines
    .map((competitiveLine) => {
      const product = activeProductsById.get(competitiveLine.productId);

      return product
        ? buildDynamicPricingLine({
            competitiveLine,
            demandForecastReport,
            expectedDemandUnits: demandByProductId.get(product.id) ?? product.soldCount ?? 0,
            now,
            product,
          })
        : null;
    })
    .filter((line): line is DynamicPricingLine => Boolean(line))
    .sort((first, second) => {
      const riskRank: Record<OptimizationRisk, number> = { red: 0, yellow: 1, green: 2 };

      return riskRank[first.risk] - riskRank[second.risk] || Math.abs(second.suggestedPriceChangeRate) - Math.abs(first.suggestedPriceChangeRate);
    });

  return {
    generatedAt: now.toISOString(),
    lines,
    summary: {
      averageSuggestedPriceChangeRate: lines.length > 0
        ? roundRate(lines.reduce((total, line) => total + line.suggestedPriceChangeRate, 0) / lines.length)
        : 0,
      bundleCount: lines.filter((line) => line.action === 'bundle').length,
      holdCount: lines.filter((line) => line.action === 'hold').length,
      lowerCount: lines.filter((line) => line.action === 'lower').length,
      productCount: lines.length,
      protectMarginCount: lines.filter((line) => line.action === 'protect_margin').length,
      raiseCount: lines.filter((line) => line.action === 'raise').length,
      redRiskCount: lines.filter((line) => line.risk === 'red').length,
      yellowRiskCount: lines.filter((line) => line.risk === 'yellow').length,
    },
  };
};

const getPaymentRisk = (
  order: AdminOrder,
  paymentIssuesByOrderId: Map<string, number>,
): OrderRiskAreaScore => {
  let score = 0;
  const details: string[] = [];

  if (order.paymentStatus === 'review_required') {
    score += 28;
    details.push('Pago requiere revision.');
  }

  if (order.paymentStatus === 'rejected' || order.paymentStatus === 'refunded') {
    score += 38;
    details.push('Pago rechazado o devuelto.');
  }

  if (order.paymentStatus === 'pending' && order.paymentMethod !== 'Efectivo') {
    score += order.paymentProofImageUrl ? 16 : 28;
    details.push(order.paymentProofImageUrl ? 'Pago digital pendiente.' : 'Pago digital sin comprobante.');
  }

  const issueCount = paymentIssuesByOrderId.get(order.id) ?? 0;

  if (issueCount > 0) {
    score += Math.min(30, issueCount * 18);
    details.push(`${issueCount} alerta(s) de conciliacion.`);
  }

  return {
    detail: details.join(' ') || 'Pago sin alerta.',
    score: clampScore(score),
  };
};

const getDeliveryRisk = (order: AdminOrder, now: Date): OrderRiskAreaScore => {
  const ageMinutes = getAgeMinutes(order.createdAt, now);
  const isDelivery = order.deliveryMethod === 'delivery';
  let score = 0;
  const details: string[] = [];

  if (isDelivery && order.status === 'ready' && !order.courierEmail) {
    score += 18;
    details.push('Listo sin repartidor.');
  }

  if (isDelivery && ageMinutes >= 90 && order.status !== 'delivered') {
    score += 22;
    details.push(`${ageMinutes} min sin entregar.`);
  } else if (ageMinutes >= 45 && order.status === 'pending') {
    score += 12;
    details.push(`${ageMinutes} min pendiente.`);
  }

  return {
    detail: details.join(' ') || 'Entrega sin alerta.',
    score: clampScore(score),
  };
};

const getStatusRisk = (order: AdminOrder): OrderRiskAreaScore => {
  let score = 0;
  const details: string[] = [];

  if (order.status === 'cancelled') {
    score += 20;
    details.push('Pedido anulado.');
  }

  if (order.status === 'pending') {
    score += 10;
    details.push('Aun no confirmado.');
  }

  if (Math.max(0, order.discount ?? 0) >= Math.max(20, (order.subtotal ?? order.total) * 0.18)) {
    score += 18;
    details.push('Descuento alto.');
  }

  if (order.total >= 250) {
    score += 10;
    details.push('Ticket alto.');
  }

  return {
    detail: details.join(' ') || 'Estado normal.',
    score: clampScore(score),
  };
};

const getFraudRisk = (
  order: AdminOrder,
  claimsByPhone: Map<string, OrderClaim[]>,
  cancellationsByPhone: Map<string, number>,
): OrderRiskAreaScore => {
  const claims = claimsByPhone.get(order.customerPhone) ?? [];
  const cancellations = cancellationsByPhone.get(order.customerPhone) ?? 0;
  let score = 0;
  const details: string[] = [];

  if (claims.length >= 2) {
    score += Math.min(28, claims.length * 10);
    details.push(`${claims.length} reclamo(s) previos.`);
  }

  if (cancellations >= 2) {
    score += Math.min(24, cancellations * 8);
    details.push(`${cancellations} anulacion(es) recientes.`);
  }

  if (order.paymentOperationNumber && order.paymentStatus !== 'verified' && order.paymentMethod !== 'Efectivo') {
    score += 8;
    details.push('Operacion registrada sin verificacion final.');
  }

  return {
    detail: details.join(' ') || 'Cliente sin patron riesgoso.',
    score: clampScore(score),
  };
};

export const buildOrderRiskScoreReport = ({
  claims = [],
  now = new Date(),
  orders,
  paymentReconciliationReport,
}: {
  claims?: OrderClaim[];
  now?: Date;
  orders: AdminOrder[];
  paymentReconciliationReport?: PaymentReconciliationReport;
}): OrderRiskScoreReport => {
  const claimsByPhone = claims.reduce<Map<string, OrderClaim[]>>((groups, claim) => {
    groups.set(claim.customerPhone, [...(groups.get(claim.customerPhone) ?? []), claim]);
    return groups;
  }, new Map());
  const cancellationsByPhone = orders.reduce<Map<string, number>>((groups, order) => {
    if (order.status === 'cancelled') {
      groups.set(order.customerPhone, (groups.get(order.customerPhone) ?? 0) + 1);
    }

    return groups;
  }, new Map());
  const paymentIssuesByOrderId = paymentReconciliationReport?.issues.reduce<Map<string, number>>((groups, issue) => {
    groups.set(issue.orderId, (groups.get(issue.orderId) ?? 0) + 1);
    issue.relatedOrderIds.forEach((orderId) => groups.set(orderId, (groups.get(orderId) ?? 0) + 1));
    return groups;
  }, new Map()) ?? new Map<string, number>();
  const lines = orders
    .filter((order) => order.status !== 'delivered')
    .map<OrderRiskScoreLine>((order) => {
      const paymentRisk = getPaymentRisk(order, paymentIssuesByOrderId);
      const deliveryRisk = getDeliveryRisk(order, now);
      const statusRisk = getStatusRisk(order);
      const fraudRisk = getFraudRisk(order, claimsByPhone, cancellationsByPhone);
      const score = clampScore(paymentRisk.score + deliveryRisk.score + statusRisk.score + fraudRisk.score);
      const reasons = [paymentRisk, deliveryRisk, statusRisk, fraudRisk]
        .map((item) => item.detail)
        .filter((detail) => !/sin alerta|normal|sin patron/i.test(detail));

      return {
        customerName: order.customerName,
        customerPhone: order.customerPhone,
        deliveryRisk,
        fraudRisk,
        id: `order-risk-${order.id}`,
        orderId: order.id,
        paymentRisk,
        reasons: reasons.length > 0 ? reasons : ['Pedido operativamente normal.'],
        risk: getRiskFromScore(score),
        score,
        statusRisk,
        storeId: normalizeStoreId(order.storeId),
        total: order.total,
      };
    })
    .sort((first, second) => second.score - first.score || second.total - first.total);

  return {
    generatedAt: now.toISOString(),
    lines,
    summary: {
      averageRiskScore: lines.length > 0 ? Math.round(lines.reduce((total, line) => total + line.score, 0) / lines.length) : 0,
      highValueRiskCount: lines.filter((line) => line.total >= 250 && line.risk !== 'green').length,
      orderCount: lines.length,
      redRiskCount: lines.filter((line) => line.risk === 'red').length,
      reviewBeforeDispatchCount: lines.filter((line) => line.score >= 40 || line.paymentRisk.score >= 25).length,
      yellowRiskCount: lines.filter((line) => line.risk === 'yellow').length,
    },
  };
};

const getCustomerAtRiskAction = ({
  isHighValue,
  marginRisk,
  recoveryRisk,
}: {
  isHighValue: boolean;
  marginRisk: boolean;
  recoveryRisk: boolean;
}): CustomerAtRiskAction => {
  if (marginRisk) {
    return 'pause_discounts';
  }

  if (isHighValue && recoveryRisk) {
    return 'vip_save';
  }

  if (recoveryRisk) {
    return 'recover_margin_safe';
  }

  if (isHighValue) {
    return 'recover';
  }

  return 'watch';
};

const getSuggestedCustomerMessage = (action: CustomerAtRiskAction) => {
  const messages: Record<CustomerAtRiskAction, string> = {
    pause_discounts: 'Contactar sin descuento hasta corregir margen, reclamos o costo de delivery.',
    recover: 'Enviar mensaje de recompra con producto favorito y beneficio ligero.',
    recover_margin_safe: 'Recuperar con oferta limitada y margen protegido.',
    vip_save: 'Contacto personal del dueño con recomendacion de alto valor.',
    watch: 'Mantener observacion antes de incentivar.',
  };

  return messages[action];
};

export const buildCustomerAtRiskReport = ({
  customerProfitabilityReport,
  customers,
  now = new Date(),
}: {
  customerProfitabilityReport?: CustomerProfitabilityReport;
  customers: CustomerCrmInsight<AdminOrder>[];
  now?: Date;
}): CustomerAtRiskReport => {
  const profitabilityByPhone = new Map(customerProfitabilityReport?.customers.map((customer) => [customer.phone, customer]) ?? []);
  const lines = customers.map<CustomerAtRiskLine>((customer) => {
    const profitability = profitabilityByPhone.get(customer.phone);
    const daysSinceLastContact = customer.lastContactedAt
      ? Math.max(0, Math.floor((now.getTime() - parseTime(customer.lastContactedAt)) / DAY_MS))
      : null;
    const marginRisk = profitability ? profitability.risk === 'red' || profitability.realMarginRate < 0.12 : false;
    const recoveryRisk = customer.daysSinceLastOrder >= 21;
    const isHighValue = customer.tags.includes('alto_valor') || customer.segment === 'alto_valor';
    let score = 0;
    const reasons: string[] = [];

    if (customer.daysSinceLastOrder >= 45) {
      score += 35;
      reasons.push(`${customer.daysSinceLastOrder} dias sin compra.`);
    } else if (customer.daysSinceLastOrder >= 21) {
      score += 22;
      reasons.push(`${customer.daysSinceLastOrder} dias sin recompra.`);
    }

    if (isHighValue && customer.daysSinceLastOrder >= 14) {
      score += 18;
      reasons.push('Cliente de alto valor enfriandose.');
    }

    if (daysSinceLastContact === null || daysSinceLastContact >= 30) {
      score += 10;
      reasons.push('Sin contacto reciente.');
    }

    if (marginRisk) {
      score += 30;
      reasons.push('Margen o reclamos vuelven riesgoso incentivar.');
    } else if (profitability?.risk === 'yellow') {
      score += 12;
      reasons.push('Rentabilidad requiere seguimiento.');
    }

    const action = getCustomerAtRiskAction({ isHighValue, marginRisk, recoveryRisk });
    const normalizedScore = clampScore(score);

    return {
      action,
      customerName: customer.name,
      daysSinceLastContact,
      daysSinceLastOrder: customer.daysSinceLastOrder,
      futureValueEstimate: profitability?.futureValueEstimate ?? Math.max(0, customer.totalSpent * 0.15),
      id: `customer-risk-${customer.phone}`,
      phone: customer.phone,
      reasons: reasons.length > 0 ? reasons : ['Cliente activo sin alerta fuerte.'],
      realMarginRate: profitability?.realMarginRate ?? null,
      risk: getRiskFromScore(normalizedScore),
      score: normalizedScore,
      segment: customer.segment,
      suggestedMessage: getSuggestedCustomerMessage(action),
    };
  })
    .filter((line) => line.score > 0 || line.action !== 'watch')
    .sort((first, second) => second.score - first.score || second.futureValueEstimate - first.futureValueEstimate);

  return {
    generatedAt: now.toISOString(),
    lines,
    summary: {
      customerCount: lines.length,
      marginRiskCount: lines.filter((line) => line.action === 'pause_discounts').length,
      recoveryCandidateCount: lines.filter((line) => line.action === 'recover_margin_safe' || line.action === 'recover').length,
      redRiskCount: lines.filter((line) => line.risk === 'red').length,
      totalFutureValueAtRisk: roundMoney(lines.reduce((total, line) => total + line.futureValueEstimate, 0)),
      vipAtRiskCount: lines.filter((line) => line.action === 'vip_save').length,
      yellowRiskCount: lines.filter((line) => line.risk === 'yellow').length,
    },
  };
};

const createBudgetBucket = ({
  amount,
  detail,
  key,
  label,
  locked,
  risk,
}: WeeklyOperatingBudgetBucket): WeeklyOperatingBudgetBucket => ({
  amount: roundMoney(Math.max(0, amount)),
  detail,
  key,
  label,
  locked,
  risk,
});

export const buildWeeklyOperatingBudgetReport = ({
  availableCash,
  emergencyReserveRate = 0.12,
  now = new Date(),
  projectedCashFlowReport,
}: {
  availableCash?: number;
  emergencyReserveRate?: number;
  now?: Date;
  projectedCashFlowReport: ProjectedCashFlowReport;
}): WeeklyOperatingBudgetReport => {
  const summary = projectedCashFlowReport.summary;
  const resolvedAvailableCash = Math.max(0, availableCash ?? Math.max(summary.endingCash, summary.minimumCash, 0));
  const deliveryBudget = summary.totalExpectedSales * 0.04;
  const emergencyReserve = Math.max(summary.safetyCashBuffer, resolvedAvailableCash * emergencyReserveRate);
  const promotionBudget = Math.min(
    Math.max(0, summary.totalCampaignLiftAmount * 0.25),
    Math.max(0, resolvedAvailableCash * 0.08),
  );
  const coreCommittedAmount =
    summary.totalSupplierPayablesDue +
    summary.totalProjectedExpenses +
    summary.totalOwnerPurchaseAmount +
    summary.totalRefundExposure +
    deliveryBudget +
    emergencyReserve +
    promotionBudget;
  const freeCash = Math.max(0, resolvedAvailableCash + summary.totalExpectedSales - coreCommittedAmount);
  const risk: OptimizationRisk =
    summary.minimumCash < 0
      ? 'red'
      : summary.minimumCash < summary.safetyCashBuffer
        ? 'yellow'
        : 'green';
  const buckets: WeeklyOperatingBudgetBucket[] = [
    createBudgetBucket({
      amount: summary.totalSupplierPayablesDue,
      detail: 'Pagos a proveedores con vencimiento dentro del horizonte.',
      key: 'supplier_payables',
      label: 'Proveedores',
      locked: true,
      risk: summary.totalSupplierPayablesDue > resolvedAvailableCash * 0.5 ? 'yellow' : 'green',
    }),
    createBudgetBucket({
      amount: summary.totalProjectedExpenses,
      detail: 'Gastos operativos esperados o promedio reciente.',
      key: 'operating_expenses',
      label: 'Gastos',
      locked: true,
      risk: 'green',
    }),
    createBudgetBucket({
      amount: summary.totalOwnerPurchaseAmount,
      detail: summary.canBuyToday ? 'Compras aprobadas o en revision.' : 'Compras deben recortarse antes de ejecutar.',
      key: 'critical_purchases',
      label: 'Compras',
      locked: !summary.canBuyToday,
      risk: summary.canBuyToday ? 'green' : 'red',
    }),
    createBudgetBucket({
      amount: deliveryBudget,
      detail: 'Reserva estimada para reparto, movilidad e incidencias de entrega.',
      key: 'delivery',
      label: 'Delivery',
      locked: true,
      risk: 'green',
    }),
    createBudgetBucket({
      amount: summary.totalRefundExposure,
      detail: 'Exposicion de devoluciones o reclamos abiertos.',
      key: 'refunds',
      label: 'Devoluciones',
      locked: summary.totalRefundExposure > 0,
      risk: summary.totalRefundExposure > resolvedAvailableCash * 0.15 ? 'yellow' : 'green',
    }),
    createBudgetBucket({
      amount: promotionBudget,
      detail: 'Promociones permitidas sin romper caja semanal.',
      key: 'promotions',
      label: 'Promociones',
      locked: false,
      risk: risk === 'red' ? 'red' : 'green',
    }),
    createBudgetBucket({
      amount: emergencyReserve,
      detail: 'Colchon intocable para caja, pagos y sorpresas operativas.',
      key: 'emergency',
      label: 'Emergencias',
      locked: true,
      risk,
    }),
    createBudgetBucket({
      amount: freeCash,
      detail: 'Caja libre despues de compromisos y reservas.',
      key: 'free_cash',
      label: 'Caja libre',
      locked: false,
      risk: freeCash <= 0 ? 'yellow' : 'green',
    }),
  ];

  return {
    buckets,
    generatedAt: now.toISOString(),
    summary: {
      availableCash: roundMoney(resolvedAvailableCash),
      coreCommittedAmount: roundMoney(coreCommittedAmount),
      forecastDays: summary.forecastDays,
      freeCash: roundMoney(freeCash),
      minimumCash: summary.minimumCash,
      recommendedAction: risk === 'red'
        ? 'Congelar compras y promociones hasta recomponer caja.'
        : risk === 'yellow'
          ? 'Comprar solo criticos y mantener promociones con cupo bajo.'
          : 'Presupuesto semanal ejecutable con reservas completas.',
      risk,
      safetyCashBuffer: summary.safetyCashBuffer,
      totalBudgetedAmount: roundMoney(buckets.reduce((total, bucket) => total + bucket.amount, 0)),
    },
  };
};

const getReportGeneratedAt = (report: { generatedAt?: string }) => report.generatedAt ?? new Date().toISOString();

const getReportLines = (report: Record<string, unknown>) => {
  if (Array.isArray(report.lines)) {
    return report.lines;
  }

  if (Array.isArray(report.buckets)) {
    return report.buckets;
  }

  if (Array.isArray(report.routes)) {
    return report.routes;
  }

  if (Array.isArray(report.suppliers)) {
    return report.suppliers;
  }

  return [];
};

export const createAdminOptimizationSnapshot = ({
  id,
  kind,
  metadata = {},
  report,
  storeId,
}: {
  id?: string;
  kind: AdminOptimizationSnapshotKind;
  metadata?: Record<string, unknown>;
  report: Record<string, unknown> & { generatedAt?: string; summary?: Record<string, unknown> };
  storeId?: string;
}): AdminOptimizationSnapshot => {
  const normalizedStoreId = normalizeStoreId(storeId);
  const generatedAt = getReportGeneratedAt(report);

  return {
    generatedAt,
    id: id ?? `admin-optimization-${kind}-${normalizedStoreId}-${generatedAt.replace(/[^0-9a-zA-Z]+/g, '').slice(0, 20)}`,
    kind,
    lines: getReportLines(report),
    metadata,
    storeId: normalizedStoreId,
    summary: report.summary ?? {},
  };
};
