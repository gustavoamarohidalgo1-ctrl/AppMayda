import type { AdminOrder } from '../services/adminOrderService';
import type { AuditEvent } from '../services/auditService';
import type { Product } from '../types/shop';
import type { CampaignAttributionReport } from './campaignAttribution';
import type { CustomerCrmInsight } from './customerCrm';
import type { OrderClaim } from './orderClaims';
import type { PaymentReconciliationReport } from './paymentReconciliation';

export type ChannelCostType =
  | 'campaign'
  | 'delivery'
  | 'new_customer'
  | 'pickup'
  | 'recurrent_customer'
  | 'store'
  | 'whatsapp';

export type ChannelCostRisk = 'green' | 'red' | 'yellow';

export type ChannelCostLine = {
  channel: ChannelCostType;
  claimCost: number;
  deliveryCost: number;
  discountCost: number;
  grossProfit: number;
  label: string;
  marginRate: number;
  netProfit: number;
  operationalCost: number;
  orderCount: number;
  paymentIssueCost: number;
  productCost: number;
  recommendation: string;
  repurchaseCount: number;
  revenue: number;
  risk: ChannelCostRisk;
};

export type ChannelCostCenterReport = {
  generatedAt: string;
  lines: ChannelCostLine[];
  summary: {
    averageMarginRate: number;
    bestChannelLabel?: string;
    campaignRevenue: number;
    channelCount: number;
    negativeChannelCount: number;
    netProfit: number;
    revenue: number;
    whatsappMessageCount: number;
    worstChannelLabel?: string;
  };
};

const roundMoney = (value: number) => Math.round(value * 100) / 100;
const roundRate = (value: number) => Math.round(value * 1000) / 1000;
const normalizePhone = (value: string) => value.replace(/\D/g, '') || value;

const whatsappAuditActions = new Set([
  'customer_birthday_promotion_opened',
  'customer_campaign_opened',
  'customer_referral_whatsapp_opened',
  'customer_whatsapp_opened',
  'marketing_segment_campaign_opened',
]);

const channelLabels: Record<ChannelCostType, string> = {
  campaign: 'Campanas y cupones',
  delivery: 'Delivery',
  new_customer: 'Clientes nuevos',
  pickup: 'Pickup',
  recurrent_customer: 'Clientes recurrentes',
  store: 'Tienda total',
  whatsapp: 'WhatsApp',
};

const getOrderSubtotal = (order: AdminOrder) =>
  order.subtotal ?? order.items.reduce((total, item) => total + item.price * item.quantity, 0);

const getOrderDiscount = (order: AdminOrder) =>
  Math.max(0, order.discount ?? getOrderSubtotal(order) - order.total);

const getOrderProductCost = (order: AdminOrder, productsById: Map<string, Product>, fallbackMargin: number) =>
  order.items.reduce((total, item) => {
    const product = productsById.get(item.productId);
    const unitCost = product?.cost ?? item.price * Math.max(0, 1 - fallbackMargin);

    return total + unitCost * Math.max(0, item.quantity);
  }, 0);

const buildPhoneOrderCounts = (orders: AdminOrder[], customerInsights: CustomerCrmInsight<AdminOrder>[]) => {
  const counts = new Map<string, number>();

  customerInsights.forEach((customer) => {
    counts.set(normalizePhone(customer.phone), customer.orderCount);
  });

  orders.forEach((order) => {
    const phone = normalizePhone(order.customerPhone);

    if (!counts.has(phone)) {
      counts.set(phone, (counts.get(phone) ?? 0) + 1);
    }
  });

  return counts;
};

const buildWhatsAppPhones = (auditEvents: AuditEvent[], customerInsights: CustomerCrmInsight<AdminOrder>[]) => {
  const phones = new Set<string>();

  auditEvents.forEach((event) => {
    const text = `${event.action} ${event.detail}`.toLowerCase();

    if (!whatsappAuditActions.has(event.action) && !text.includes('whatsapp')) {
      return;
    }

    const phone = normalizePhone(event.entityId);

    if (phone.length >= 6) {
      phones.add(phone);
    }
  });

  customerInsights
    .filter((customer) => customer.campaignEligible || customer.daysSinceLastContact !== null)
    .forEach((customer) => phones.add(normalizePhone(customer.phone)));

  return phones;
};

const getClaimCostByOrderId = (claims: OrderClaim[]) =>
  claims.reduce<Map<string, number>>((costs, claim) => {
    if (claim.status === 'rejected') {
      return costs;
    }

    const amount = claim.compensation?.amount ?? Math.max(3, claim.total * 0.06);
    costs.set(claim.orderId, (costs.get(claim.orderId) ?? 0) + amount);
    return costs;
  }, new Map<string, number>());

const getPaymentIssueCostByOrderId = (report: PaymentReconciliationReport) =>
  report.issues.reduce<Map<string, number>>((costs, issue) => {
    const amount = issue.severity === 'high' ? 6 : issue.severity === 'medium' ? 3 : 1.5;
    costs.set(issue.orderId, (costs.get(issue.orderId) ?? 0) + amount);
    return costs;
  }, new Map<string, number>());

const getChannelRisk = (netProfit: number, marginRate: number, orderCount: number, claimCost: number): ChannelCostRisk => {
  if (netProfit < 0 || marginRate < 0.1 || claimCost > orderCount * 8) {
    return 'red';
  }

  if (marginRate < 0.22 || claimCost > orderCount * 4) {
    return 'yellow';
  }

  return 'green';
};

const getRecommendation = (risk: ChannelCostRisk, channel: ChannelCostType, marginRate: number) => {
  if (risk === 'red') {
    return 'Revisar costo operativo, descuentos y reclamos antes de empujar este canal.';
  }

  if (risk === 'yellow') {
    return 'Mantener controlado y subir muestra antes de invertir mas.';
  }

  if (channel === 'whatsapp' || channel === 'campaign') {
    return 'Puede escalarse con limite de descuento y seguimiento de recompra.';
  }

  if (marginRate >= 0.32) {
    return 'Canal sano: priorizar disponibilidad y velocidad operativa.';
  }

  return 'Canal util, mantener seguimiento de margen neto.';
};

const getRepurchaseCount = (orders: AdminOrder[]) => {
  const counts = orders.reduce<Map<string, number>>((groups, order) => {
    const phone = normalizePhone(order.customerPhone);
    groups.set(phone, (groups.get(phone) ?? 0) + 1);
    return groups;
  }, new Map<string, number>());

  return [...counts.values()].filter((count) => count > 1).length;
};

const buildLine = ({
  channel,
  claimCostByOrderId,
  fallbackMargin,
  messageCount = 0,
  orders,
  paymentIssueCostByOrderId,
  productsById,
}: {
  channel: ChannelCostType;
  claimCostByOrderId: Map<string, number>;
  fallbackMargin: number;
  messageCount?: number;
  orders: AdminOrder[];
  paymentIssueCostByOrderId: Map<string, number>;
  productsById: Map<string, Product>;
}): ChannelCostLine => {
  const revenue = orders.reduce((total, order) => total + Math.max(0, order.total), 0);
  const productCost = orders.reduce((total, order) => total + getOrderProductCost(order, productsById, fallbackMargin), 0);
  const deliveryCost = orders.reduce((total, order) => {
    if (order.deliveryMethod !== 'delivery') {
      return total;
    }

    const internalDeliveryCost = Math.max(order.deliveryFee ?? 0, order.total * 0.08) * 0.6;
    return total + internalDeliveryCost;
  }, 0);
  const discountCost = orders.reduce((total, order) => total + getOrderDiscount(order), 0);
  const claimCost = orders.reduce((total, order) => total + (claimCostByOrderId.get(order.id) ?? 0), 0);
  const paymentIssueCost = orders.reduce((total, order) => total + (paymentIssueCostByOrderId.get(order.id) ?? 0), 0);
  const operationalCost = orders.reduce(
    (total, order) => total + 1 + order.items.reduce((count, item) => count + Math.max(0, item.quantity) * 0.25, 0),
    messageCount * 0.25,
  );
  const grossProfit = revenue - productCost;
  const netProfit = grossProfit - deliveryCost - claimCost - paymentIssueCost - operationalCost;
  const marginRate = revenue > 0 ? roundRate(netProfit / revenue) : 0;
  const risk = getChannelRisk(netProfit, marginRate, orders.length, claimCost);

  return {
    channel,
    claimCost: roundMoney(claimCost),
    deliveryCost: roundMoney(deliveryCost),
    discountCost: roundMoney(discountCost),
    grossProfit: roundMoney(grossProfit),
    label: channelLabels[channel],
    marginRate,
    netProfit: roundMoney(netProfit),
    operationalCost: roundMoney(operationalCost),
    orderCount: orders.length,
    paymentIssueCost: roundMoney(paymentIssueCost),
    productCost: roundMoney(productCost),
    recommendation: getRecommendation(risk, channel, marginRate),
    repurchaseCount: getRepurchaseCount(orders),
    revenue: roundMoney(revenue),
    risk,
  };
};

const compareLines = (first: ChannelCostLine, second: ChannelCostLine) => {
  const riskRank: Record<ChannelCostRisk, number> = { red: 0, yellow: 1, green: 2 };

  return riskRank[first.risk] - riskRank[second.risk] ||
    first.marginRate - second.marginRate ||
    second.revenue - first.revenue;
};

export const buildChannelCostCenterReport = ({
  auditEvents = [],
  campaignAttributionReport,
  claims = [],
  customerInsights = [],
  fallbackMargin = 0.3,
  now = new Date(),
  orders,
  paymentReconciliationReport,
  products,
}: {
  auditEvents?: AuditEvent[];
  campaignAttributionReport?: CampaignAttributionReport;
  claims?: OrderClaim[];
  customerInsights?: CustomerCrmInsight<AdminOrder>[];
  fallbackMargin?: number;
  now?: Date;
  orders: AdminOrder[];
  paymentReconciliationReport: PaymentReconciliationReport;
  products: Product[];
}): ChannelCostCenterReport => {
  const activeOrders = orders.filter((order) => order.status !== 'cancelled');
  const productsById = new Map(products.map((product) => [product.id, product]));
  const claimCostByOrderId = getClaimCostByOrderId(claims);
  const paymentIssueCostByOrderId = getPaymentIssueCostByOrderId(paymentReconciliationReport);
  const phoneOrderCounts = buildPhoneOrderCounts(activeOrders, customerInsights);
  const whatsappPhones = buildWhatsAppPhones(auditEvents, customerInsights);
  const whatsappMessageCount = auditEvents.filter((event) => {
    const text = `${event.action} ${event.detail}`.toLowerCase();

    return whatsappAuditActions.has(event.action) || text.includes('whatsapp');
  }).length;
  const campaignOrders = activeOrders.filter((order) => getOrderDiscount(order) > 0);
  const recurrentOrders = activeOrders.filter((order) => (phoneOrderCounts.get(normalizePhone(order.customerPhone)) ?? 0) > 1);
  const newCustomerOrders = activeOrders.filter((order) => (phoneOrderCounts.get(normalizePhone(order.customerPhone)) ?? 0) <= 1);
  const channelOrders: Record<ChannelCostType, AdminOrder[]> = {
    campaign: campaignOrders,
    delivery: activeOrders.filter((order) => order.deliveryMethod === 'delivery'),
    new_customer: newCustomerOrders,
    pickup: activeOrders.filter((order) => order.deliveryMethod === 'pickup'),
    recurrent_customer: recurrentOrders,
    store: activeOrders,
    whatsapp: activeOrders.filter((order) => whatsappPhones.has(normalizePhone(order.customerPhone))),
  };
  const lines = (Object.keys(channelOrders) as ChannelCostType[])
    .map((channel) =>
      buildLine({
        channel,
        claimCostByOrderId,
        fallbackMargin,
        messageCount: channel === 'whatsapp' || channel === 'campaign' ? whatsappMessageCount : 0,
        orders: channelOrders[channel],
        paymentIssueCostByOrderId,
        productsById,
      }),
    )
    .sort(compareLines);
  const profitableLines = lines.filter((line) => line.orderCount > 0).sort((first, second) => second.marginRate - first.marginRate);
  const revenue = lines.find((line) => line.channel === 'store')?.revenue ?? activeOrders.reduce((total, order) => total + order.total, 0);
  const netProfit = lines.find((line) => line.channel === 'store')?.netProfit ?? 0;

  return {
    generatedAt: now.toISOString(),
    lines,
    summary: {
      averageMarginRate: lines.length > 0 ? roundRate(lines.reduce((total, line) => total + line.marginRate, 0) / lines.length) : 0,
      bestChannelLabel: profitableLines[0]?.label,
      campaignRevenue: roundMoney(campaignAttributionReport?.summary.attributedRevenue ?? campaignOrders.reduce((total, order) => total + order.total, 0)),
      channelCount: lines.length,
      negativeChannelCount: lines.filter((line) => line.netProfit < 0).length,
      netProfit: roundMoney(netProfit),
      revenue: roundMoney(revenue),
      whatsappMessageCount,
      worstChannelLabel: profitableLines.at(-1)?.label,
    },
  };
};
