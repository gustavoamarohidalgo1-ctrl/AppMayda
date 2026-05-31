import type { AdminOrder } from '../services/adminOrderService';
import type { AuditEvent } from '../services/auditService';
import type { PromotionSettings } from '../services/promotionService';
import type { Product } from '../types/shop';
import type { CustomerCrmInsight, CustomerCrmTag } from './customerCrm';
import { getCustomerCrmTagLabel } from './customerCrm';
import type { OrderClaim } from './orderClaims';

export type CampaignAttributionScope = 'combo' | 'coupon' | 'featured' | 'offer' | 'segment_whatsapp';
export type CampaignAttributionStatus = 'pause' | 'scale' | 'watch';

export type CampaignAttributionLine = {
  claimCount: number;
  couponOrderCount: number;
  id: string;
  label: string;
  marginRate: number;
  messageCount: number;
  orderCount: number;
  recommendation: string;
  repurchaseCount: number;
  revenue: number;
  scope: CampaignAttributionScope;
  status: CampaignAttributionStatus;
};

export type CampaignAttributionReport = {
  generatedAt: string;
  lines: CampaignAttributionLine[];
  summary: {
    attributedRevenue: number;
    claimCount: number;
    messageCount: number;
    orderCount: number;
    pauseCount: number;
    repurchaseCount: number;
    scaleCount: number;
    topCampaignLabel?: string;
    watchCount: number;
  };
};

type CampaignDefinition = {
  id: string;
  label: string;
  productIds?: string[];
  scope: CampaignAttributionScope;
  segment?: CustomerCrmTag;
  targetPhones?: Set<string>;
};

const roundMoney = (value: number) => Math.round(value * 100) / 100;
const roundRate = (value: number) => Math.round(value * 1000) / 1000;

const campaignAuditActions = new Set([
  'customer_birthday_promotion_opened',
  'customer_campaign_opened',
  'customer_referral_whatsapp_opened',
  'customer_whatsapp_opened',
  'marketing_segment_campaign_opened',
]);

const normalizePhone = (value: string) => value.replace(/\D/g, '') || value;

const getOrderDiscount = (order: AdminOrder) =>
  Math.max(0, order.discount ?? (order.subtotal ?? order.items.reduce((total, item) => total + item.price * item.quantity, 0)) - order.total);

const getOrderCost = (order: AdminOrder, productsById: Map<string, Product>, fallbackMargin: number) =>
  order.items.reduce((total, item) => {
    const product = productsById.get(item.productId);
    const unitCost = product?.cost ?? item.price * Math.max(0, 1 - fallbackMargin);

    return total + unitCost * Math.max(0, item.quantity);
  }, 0);

const orderMatchesDefinition = (order: AdminOrder, definition: CampaignDefinition) => {
  if (order.status === 'cancelled') {
    return false;
  }

  if (definition.scope === 'coupon') {
    return getOrderDiscount(order) > 0;
  }

  if (definition.productIds) {
    return definition.productIds.some((productId) => order.items.some((item) => item.productId === productId));
  }

  if (definition.targetPhones) {
    return definition.targetPhones.has(normalizePhone(order.customerPhone));
  }

  return false;
};

const getMessageCount = (definition: CampaignDefinition, auditEvents: AuditEvent[]) =>
  auditEvents.filter((event) => {
    if (!campaignAuditActions.has(event.action)) {
      return false;
    }

    if (definition.scope === 'segment_whatsapp') {
      return event.entityId === definition.segment ||
        (definition.targetPhones?.has(normalizePhone(event.entityId)) ?? false) ||
        event.detail.toLowerCase().includes(definition.label.toLowerCase());
    }

    if (definition.scope === 'coupon') {
      return event.detail.toLowerCase().includes('cupon') || event.detail.toLowerCase().includes('coupon');
    }

    return event.detail.toLowerCase().includes(definition.label.toLowerCase()) || event.entityId === definition.id;
  }).length;

const getRepurchaseCount = (orders: AdminOrder[]) => {
  const ordersByPhone = orders.reduce<Map<string, number>>((groups, order) => {
    const phone = normalizePhone(order.customerPhone);
    groups.set(phone, (groups.get(phone) ?? 0) + 1);
    return groups;
  }, new Map<string, number>());

  return [...ordersByPhone.values()].filter((orderCount) => orderCount > 1).length;
};

const getStatus = ({
  claimCount,
  marginRate,
  messageCount,
  orderCount,
  repurchaseCount,
}: Pick<CampaignAttributionLine, 'claimCount' | 'marginRate' | 'messageCount' | 'orderCount' | 'repurchaseCount'>): CampaignAttributionStatus => {
  if (orderCount > 0 && (marginRate < 0.16 || claimCount > orderCount * 0.3)) {
    return 'pause';
  }

  if (orderCount >= 2 && marginRate >= 0.28 && repurchaseCount > 0) {
    return 'scale';
  }

  if (messageCount >= 3 && orderCount === 0) {
    return 'pause';
  }

  return 'watch';
};

const getRecommendation = (status: CampaignAttributionStatus) => {
  if (status === 'scale') {
    return 'Escalar campana: vende con margen y recompra medible.';
  }

  if (status === 'pause') {
    return 'Pausar o ajustar: no convierte con margen suficiente o genera reclamos.';
  }

  return 'Mantener en observacion hasta tener mas muestra atribuida.';
};

const buildDefinitions = ({
  customerInsights,
  products,
  promotions,
}: {
  customerInsights: CustomerCrmInsight<AdminOrder>[];
  products: Product[];
  promotions?: PromotionSettings | null;
}) => {
  if (!promotions) {
    return [] as CampaignDefinition[];
  }

  const definitions: CampaignDefinition[] = [];

  if (promotions.coupon.active) {
    definitions.push({
      id: 'coupon-active',
      label: `Cupon ${promotions.coupon.code || 'activo'}`,
      scope: 'coupon',
    });
  }

  if (promotions.offerProductIds.length > 0) {
    definitions.push({
      id: 'offer-products',
      label: 'Ofertas activas',
      productIds: promotions.offerProductIds,
      scope: 'offer',
    });
  }

  if (promotions.featuredProductIds.length > 0) {
    definitions.push({
      id: 'featured-products',
      label: 'Productos destacados',
      productIds: promotions.featuredProductIds,
      scope: 'featured',
    });
  }

  promotions.combos
    .filter((combo) => combo.active)
    .forEach((combo) => {
      definitions.push({
        id: combo.id,
        label: combo.name,
        productIds: combo.productIds,
        scope: 'combo',
      });
    });

  (['alto_valor', 'frecuente', 'inactivo', 'nuevo'] as CustomerCrmTag[]).forEach((segment) => {
    const targetPhones = new Set(
      customerInsights
        .filter((customer) => customer.segment === segment || customer.tags.includes(segment))
        .map((customer) => normalizePhone(customer.phone)),
    );

    if (targetPhones.size === 0) {
      return;
    }

    definitions.push({
      id: `segment-${segment}`,
      label: `WhatsApp ${getCustomerCrmTagLabel(segment)}`,
      scope: 'segment_whatsapp',
      segment,
      targetPhones,
    });
  });

  return definitions.filter((definition) =>
    definition.scope === 'segment_whatsapp' ||
    definition.scope === 'coupon' ||
    (definition.productIds ?? []).some((productId) => products.some((product) => product.id === productId)),
  );
};

const compareLines = (first: CampaignAttributionLine, second: CampaignAttributionLine) => {
  const rank: Record<CampaignAttributionStatus, number> = { pause: 0, scale: 1, watch: 2 };

  return rank[first.status] - rank[second.status] ||
    second.revenue - first.revenue ||
    first.label.localeCompare(second.label);
};

export const buildCampaignAttributionReport = ({
  auditEvents = [],
  claims = [],
  customerInsights = [],
  fallbackMargin = 0.3,
  now = new Date(),
  orders,
  products,
  promotions,
}: {
  auditEvents?: AuditEvent[];
  claims?: OrderClaim[];
  customerInsights?: CustomerCrmInsight<AdminOrder>[];
  fallbackMargin?: number;
  now?: Date;
  orders: AdminOrder[];
  products: Product[];
  promotions?: PromotionSettings | null;
}): CampaignAttributionReport => {
  const productsById = new Map(products.map((product) => [product.id, product]));
  const definitions = buildDefinitions({ customerInsights, products, promotions });
  const claimsByOrderId = claims.reduce<Map<string, number>>((groups, claim) => {
    if (claim.status === 'rejected') {
      return groups;
    }

    groups.set(claim.orderId, (groups.get(claim.orderId) ?? 0) + 1);
    return groups;
  }, new Map<string, number>());
  const lines = definitions.map<CampaignAttributionLine>((definition) => {
    const matchedOrders = orders.filter((order) => orderMatchesDefinition(order, definition));
    const revenue = matchedOrders.reduce((total, order) => total + Math.max(0, order.total), 0);
    const cost = matchedOrders.reduce((total, order) => total + getOrderCost(order, productsById, fallbackMargin), 0);
    const claimCount = matchedOrders.reduce((total, order) => total + (claimsByOrderId.get(order.id) ?? 0), 0);
    const couponOrderCount = matchedOrders.filter((order) => getOrderDiscount(order) > 0).length;
    const orderCount = matchedOrders.length;
    const repurchaseCount = getRepurchaseCount(matchedOrders);
    const messageCount = getMessageCount(definition, auditEvents);
    const marginRate = revenue > 0 ? roundRate((revenue - cost) / revenue) : 0;
    const status = getStatus({ claimCount, marginRate, messageCount, orderCount, repurchaseCount });

    return {
      claimCount,
      couponOrderCount,
      id: definition.id,
      label: definition.label,
      marginRate,
      messageCount,
      orderCount,
      recommendation: getRecommendation(status),
      repurchaseCount,
      revenue: roundMoney(revenue),
      scope: definition.scope,
      status,
    };
  }).sort(compareLines);

  return {
    generatedAt: now.toISOString(),
    lines,
    summary: {
      attributedRevenue: roundMoney(lines.reduce((total, line) => total + line.revenue, 0)),
      claimCount: lines.reduce((total, line) => total + line.claimCount, 0),
      messageCount: lines.reduce((total, line) => total + line.messageCount, 0),
      orderCount: lines.reduce((total, line) => total + line.orderCount, 0),
      pauseCount: lines.filter((line) => line.status === 'pause').length,
      repurchaseCount: lines.reduce((total, line) => total + line.repurchaseCount, 0),
      scaleCount: lines.filter((line) => line.status === 'scale').length,
      topCampaignLabel: [...lines].sort((first, second) => second.revenue - first.revenue)[0]?.label,
      watchCount: lines.filter((line) => line.status === 'watch').length,
    },
  };
};
