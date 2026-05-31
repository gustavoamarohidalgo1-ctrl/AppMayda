import type { AdminOrder } from '../services/adminOrderService';
import type { Product } from '../types/shop';
import type { CustomerCrmInsight, CustomerCrmTag } from './customerCrm';
import { getCustomerCrmTagLabel } from './customerCrm';
import type { OrderClaim } from './orderClaims';

export type CustomerProfitabilityRisk = 'green' | 'red' | 'yellow';

export type CustomerProfitabilityLine = {
  averageTicket: number;
  claimCost: number;
  claimCount: number;
  deliveryCost: number;
  discountAmount: number;
  favoriteProducts: string[];
  frequencyLabel: string;
  futureValueEstimate: number;
  grossMargin: number;
  name: string;
  orderCount: number;
  phone: string;
  productCost: number;
  realMargin: number;
  realMarginRate: number;
  recommendation: string;
  revenue: number;
  risk: CustomerProfitabilityRisk;
  segment: CustomerCrmTag;
  segmentLabel: string;
  usedDiscountCount: number;
};

export type CustomerProfitabilitySegment = {
  averageTicket: number;
  claimCost: number;
  customerCount: number;
  discountAmount: number;
  futureValueEstimate: number;
  marginRate: number;
  realMargin: number;
  revenue: number;
  segment: CustomerCrmTag;
  segmentLabel: string;
};

export type CustomerProfitabilityReport = {
  customers: CustomerProfitabilityLine[];
  segments: CustomerProfitabilitySegment[];
  summary: {
    atRiskCustomerCount: number;
    averageMarginRate: number;
    customerCount: number;
    deliveryCost: number;
    discountAmount: number;
    futureValueEstimate: number;
    profitableCustomerCount: number;
    topSegmentLabel?: string;
    totalRealMargin: number;
    totalRevenue: number;
  };
};

const roundMoney = (value: number) => Math.round(value * 100) / 100;

const clampRate = (value: number) => Math.max(0, Math.min(1, value));

const getOrderSubtotal = (order: AdminOrder) =>
  order.subtotal ?? order.items.reduce((total, item) => total + Math.max(0, item.price) * Math.max(0, item.quantity), 0);

const getOrderDiscount = (order: AdminOrder) =>
  Math.max(0, order.discount ?? getOrderSubtotal(order) + (order.deliveryFee ?? 0) - order.total);

const getProductCost = (productsById: Map<string, Product>, item: AdminOrder['items'][number], fallbackMargin: number) => {
  const productCost = productsById.get(item.productId)?.cost;

  if (typeof productCost === 'number' && productCost >= 0) {
    return productCost * Math.max(0, item.quantity);
  }

  return item.price * Math.max(0, item.quantity) * (1 - clampRate(fallbackMargin));
};

const getClaimCost = (claims: OrderClaim[]) =>
  claims
    .filter((claim) => claim.status !== 'rejected')
    .reduce((total, claim) => total + (claim.compensation?.amount ?? Math.round(claim.total * 0.05 * 100) / 100), 0);

const getRecommendation = ({
  futureValueEstimate,
  realMarginRate,
  segment,
}: {
  futureValueEstimate: number;
  realMarginRate: number;
  segment: CustomerCrmTag;
}) => {
  if (realMarginRate < 0.12) {
    return 'Revisar descuentos, delivery y costo antes de volver a incentivar.';
  }

  if (segment === 'inactivo' && realMarginRate >= 0.2) {
    return 'Recuperar con campana limitada y margen protegido.';
  }

  if (futureValueEstimate >= 150 && realMarginRate >= 0.25) {
    return 'Fidelizar con beneficios sin erosionar margen.';
  }

  if (segment === 'frecuente') {
    return 'Mantener recompra con combos rentables.';
  }

  return 'Seguir midiendo margen antes de ofrecer descuentos.';
};

export const buildCustomerProfitabilityReport = ({
  claims,
  customers,
  fallbackMargin = 0.3,
  products,
}: {
  claims: OrderClaim[];
  customers: CustomerCrmInsight<AdminOrder>[];
  fallbackMargin?: number;
  products: Product[];
}): CustomerProfitabilityReport => {
  const productsById = new Map(products.map((product) => [product.id, product]));
  const claimsByPhone = claims.reduce<Map<string, OrderClaim[]>>((groups, claim) => {
    const phone = claim.customerPhone.replace(/\D/g, '') || claim.customerPhone;
    groups.set(phone, [...(groups.get(phone) ?? []), claim]);
    return groups;
  }, new Map());
  const customerLines = customers.map<CustomerProfitabilityLine>((customer) => {
    const revenue = customer.orders.reduce((total, order) => total + Math.max(0, order.total), 0);
    const productCost = customer.orders.reduce(
      (total, order) => total + order.items.reduce((itemTotal, item) => itemTotal + getProductCost(productsById, item, fallbackMargin), 0),
      0,
    );
    const discountAmount = customer.orders.reduce((total, order) => total + getOrderDiscount(order), 0);
    const deliveryCost = customer.orders.reduce(
      (total, order) => total + (order.deliveryMethod === 'delivery' ? Math.max(0, order.deliveryFee ?? order.total * 0.08) * 0.6 : 0),
      0,
    );
    const customerClaims = claimsByPhone.get(customer.phone) ?? [];
    const claimCost = getClaimCost(customerClaims);
    const grossMargin = revenue - productCost;
    const realMargin = grossMargin - discountAmount - deliveryCost - claimCost;
    const realMarginRate = revenue > 0 ? realMargin / revenue : 0;
    const averageTicket = customer.orderCount > 0 ? revenue / customer.orderCount : 0;
    const projectedOrders90Days = customer.averageDaysBetweenOrders
      ? Math.max(1, Math.min(12, Math.round(90 / customer.averageDaysBetweenOrders)))
      : customer.segment === 'nuevo'
        ? 2
        : 3;
    const marginPerOrder = customer.orderCount > 0 ? realMargin / customer.orderCount : realMargin;
    const futureValueEstimate = Math.max(0, marginPerOrder * projectedOrders90Days);
    const risk: CustomerProfitabilityRisk =
      realMarginRate < 0.12 || realMargin < 0
        ? 'red'
        : claimCost > revenue * 0.08 || discountAmount > revenue * 0.15
          ? 'yellow'
          : 'green';

    return {
      averageTicket: roundMoney(averageTicket),
      claimCost: roundMoney(claimCost),
      claimCount: customerClaims.length,
      deliveryCost: roundMoney(deliveryCost),
      discountAmount: roundMoney(discountAmount),
      favoriteProducts: customer.favoriteProducts.map((product) => product.name),
      frequencyLabel: customer.frequencyLabel,
      futureValueEstimate: roundMoney(futureValueEstimate),
      grossMargin: roundMoney(grossMargin),
      name: customer.name,
      orderCount: customer.orderCount,
      phone: customer.phone,
      productCost: roundMoney(productCost),
      realMargin: roundMoney(realMargin),
      realMarginRate,
      recommendation: getRecommendation({ futureValueEstimate, realMarginRate, segment: customer.segment }),
      revenue: roundMoney(revenue),
      risk,
      segment: customer.segment,
      segmentLabel: getCustomerCrmTagLabel(customer.segment),
      usedDiscountCount: customer.orders.filter((order) => getOrderDiscount(order) > 0).length,
    };
  }).sort((first, second) =>
    second.realMargin - first.realMargin ||
    second.futureValueEstimate - first.futureValueEstimate ||
    first.name.localeCompare(second.name),
  );

  const segmentMap = customerLines.reduce<Map<CustomerCrmTag, CustomerProfitabilitySegment>>((segments, customer) => {
    const current = segments.get(customer.segment) ?? {
      averageTicket: 0,
      claimCost: 0,
      customerCount: 0,
      discountAmount: 0,
      futureValueEstimate: 0,
      marginRate: 0,
      realMargin: 0,
      revenue: 0,
      segment: customer.segment,
      segmentLabel: customer.segmentLabel,
    };

    segments.set(customer.segment, {
      ...current,
      claimCost: current.claimCost + customer.claimCost,
      customerCount: current.customerCount + 1,
      discountAmount: current.discountAmount + customer.discountAmount,
      futureValueEstimate: current.futureValueEstimate + customer.futureValueEstimate,
      realMargin: current.realMargin + customer.realMargin,
      revenue: current.revenue + customer.revenue,
    });

    return segments;
  }, new Map());
  const segments = [...segmentMap.values()]
    .map((segment) => ({
      ...segment,
      averageTicket: roundMoney(segment.customerCount > 0 ? segment.revenue / segment.customerCount : 0),
      claimCost: roundMoney(segment.claimCost),
      discountAmount: roundMoney(segment.discountAmount),
      futureValueEstimate: roundMoney(segment.futureValueEstimate),
      marginRate: segment.revenue > 0 ? segment.realMargin / segment.revenue : 0,
      realMargin: roundMoney(segment.realMargin),
      revenue: roundMoney(segment.revenue),
    }))
    .sort((first, second) => second.realMargin - first.realMargin || first.segmentLabel.localeCompare(second.segmentLabel));
  const totalRevenue = customerLines.reduce((total, customer) => total + customer.revenue, 0);
  const totalRealMargin = customerLines.reduce((total, customer) => total + customer.realMargin, 0);

  return {
    customers: customerLines,
    segments,
    summary: {
      atRiskCustomerCount: customerLines.filter((customer) => customer.risk === 'red').length,
      averageMarginRate: totalRevenue > 0 ? totalRealMargin / totalRevenue : 0,
      customerCount: customerLines.length,
      deliveryCost: roundMoney(customerLines.reduce((total, customer) => total + customer.deliveryCost, 0)),
      discountAmount: roundMoney(customerLines.reduce((total, customer) => total + customer.discountAmount, 0)),
      futureValueEstimate: roundMoney(customerLines.reduce((total, customer) => total + customer.futureValueEstimate, 0)),
      profitableCustomerCount: customerLines.filter((customer) => customer.realMargin > 0).length,
      topSegmentLabel: segments[0]?.segmentLabel,
      totalRealMargin: roundMoney(totalRealMargin),
      totalRevenue: roundMoney(totalRevenue),
    },
  };
};
