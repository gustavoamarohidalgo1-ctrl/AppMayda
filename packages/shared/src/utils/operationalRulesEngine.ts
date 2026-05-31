import type { AdminOrder } from '../services/adminOrderService';
import type { Product } from '../types/shop';
import { normalizeStoreId } from './multiStore';

export type OperationalRuleCondition =
  | {
      methods?: Array<'Plin' | 'Yape'>;
      minutes: number;
      type: 'payment_pending_minutes';
    }
  | {
      threshold?: number;
      type: 'stock_below_threshold';
    }
  | {
      minMarginRate: number;
      type: 'discount_margin_below';
    };

export type OperationalRuleActionType = 'create_alert' | 'request_approval' | 'suggest_purchase';
export type OperationalRuleSeverity = 'critical' | 'high' | 'low' | 'medium';

export type OperationalRuleDefinition = {
  actionType: OperationalRuleActionType;
  cooldownMinutes?: number;
  enabled: boolean;
  id: string;
  name: string;
  condition: OperationalRuleCondition;
  severity: OperationalRuleSeverity;
  storeId?: string;
};

export type OperationalRuleEvent = {
  actionType: OperationalRuleActionType;
  detail: string;
  entityId: string;
  entityType: 'order' | 'product';
  id: string;
  metadata: Record<string, unknown>;
  ruleId: string;
  severity: OperationalRuleSeverity;
  storeId: string;
  title: string;
  triggeredAt: string;
};

export type OperationalRulesReport = {
  events: OperationalRuleEvent[];
  generatedAt: string;
  summary: {
    approvalRequestCount: number;
    criticalCount: number;
    eventCount: number;
    purchaseSuggestionCount: number;
    ruleCount: number;
  };
};

const digitalMethods = new Set(['Yape', 'Plin']);

const getMinutesSince = (value: string | undefined, now: Date) => {
  const timestamp = Date.parse(value ?? '');

  return Number.isNaN(timestamp) ? 0 : Math.max(0, Math.floor((now.getTime() - timestamp) / 60000));
};

const getOrderSubtotal = (order: AdminOrder) =>
  order.subtotal ?? order.items.reduce((total, item) => total + item.price * item.quantity, 0);

const getOrderDiscount = (order: AdminOrder) =>
  Math.max(0, order.discount ?? getOrderSubtotal(order) + (order.deliveryFee ?? 0) - order.total);

const getOrderCost = (order: AdminOrder, productsById: Map<string, Product>, fallbackMargin: number) =>
  order.items.reduce((total, item) => {
    const product = productsById.get(item.productId);
    const unitCost = product?.cost ?? item.price * (1 - fallbackMargin);

    return total + unitCost * Math.max(0, item.quantity);
  }, 0);

const shouldSkipForCooldown = ({
  cooldownMinutes,
  entityId,
  now,
  recentEvents,
  ruleId,
}: {
  cooldownMinutes: number;
  entityId: string;
  now: Date;
  recentEvents: OperationalRuleEvent[];
  ruleId: string;
}) =>
  recentEvents.some((event) => {
    if (event.ruleId !== ruleId || event.entityId !== entityId) {
      return false;
    }

    return getMinutesSince(event.triggeredAt, now) < cooldownMinutes;
  });

const createEvent = ({
  detail,
  entityId,
  entityType,
  metadata,
  now,
  rule,
  storeId,
  title,
}: {
  detail: string;
  entityId: string;
  entityType: OperationalRuleEvent['entityType'];
  metadata: Record<string, unknown>;
  now: Date;
  rule: OperationalRuleDefinition;
  storeId: string;
  title: string;
}): OperationalRuleEvent => ({
  actionType: rule.actionType,
  detail,
  entityId,
  entityType,
  id: `rule-${rule.id}-${entityType}-${entityId}`,
  metadata,
  ruleId: rule.id,
  severity: rule.severity,
  storeId,
  title,
  triggeredAt: now.toISOString(),
});

const evaluatePaymentPendingRule = ({
  now,
  orders,
  recentEvents,
  rule,
}: {
  now: Date;
  orders: AdminOrder[];
  recentEvents: OperationalRuleEvent[];
  rule: OperationalRuleDefinition & { condition: Extract<OperationalRuleCondition, { type: 'payment_pending_minutes' }> };
}) =>
  orders
    .filter((order) => {
      const methodAllowed = rule.condition.methods?.length
        ? rule.condition.methods.includes(order.paymentMethod as 'Plin' | 'Yape')
        : digitalMethods.has(order.paymentMethod);

      return methodAllowed && order.paymentStatus !== 'verified' && order.status !== 'cancelled';
    })
    .filter((order) => getMinutesSince(order.paymentProofSubmittedAt ?? order.createdAt, now) >= rule.condition.minutes)
    .filter((order) =>
      !shouldSkipForCooldown({
        cooldownMinutes: rule.cooldownMinutes ?? 0,
        entityId: order.id,
        now,
        recentEvents,
        ruleId: rule.id,
      }),
    )
    .map((order) => createEvent({
      detail: `${order.customerName} lleva ${getMinutesSince(order.paymentProofSubmittedAt ?? order.createdAt, now)} minutos sin pago verificado.`,
      entityId: order.id,
      entityType: 'order',
      metadata: {
        paymentMethod: order.paymentMethod,
        paymentStatus: order.paymentStatus,
        total: order.total,
      },
      now,
      rule,
      storeId: normalizeStoreId(order.storeId ?? rule.storeId),
      title: 'Pago pendiente excede regla',
    }));

const evaluateStockRule = ({
  now,
  products,
  recentEvents,
  rule,
}: {
  now: Date;
  products: Product[];
  recentEvents: OperationalRuleEvent[];
  rule: OperationalRuleDefinition & { condition: Extract<OperationalRuleCondition, { type: 'stock_below_threshold' }> };
}) =>
  products
    .filter((product) => product.active)
    .filter((product) => product.stock <= (rule.condition.threshold ?? product.minStock ?? 5))
    .filter((product) =>
      !shouldSkipForCooldown({
        cooldownMinutes: rule.cooldownMinutes ?? 0,
        entityId: product.id,
        now,
        recentEvents,
        ruleId: rule.id,
      }),
    )
    .map((product) => createEvent({
      detail: `${product.name} tiene stock ${product.stock}; minimo ${rule.condition.threshold ?? product.minStock ?? 5}.`,
      entityId: product.id,
      entityType: 'product',
      metadata: {
        minStock: product.minStock,
        stock: product.stock,
      },
      now,
      rule,
      storeId: normalizeStoreId(product.storeId ?? rule.storeId),
      title: 'Stock bajo por regla',
    }));

const evaluateDiscountMarginRule = ({
  fallbackMargin,
  now,
  orders,
  products,
  recentEvents,
  rule,
}: {
  fallbackMargin: number;
  now: Date;
  orders: AdminOrder[];
  products: Product[];
  recentEvents: OperationalRuleEvent[];
  rule: OperationalRuleDefinition & { condition: Extract<OperationalRuleCondition, { type: 'discount_margin_below' }> };
}) => {
  const productsById = new Map(products.map((product) => [product.id, product]));

  return orders
    .filter((order) => order.status !== 'cancelled' && getOrderDiscount(order) > 0)
    .map((order) => {
      const cost = getOrderCost(order, productsById, fallbackMargin);
      const realMarginRate = order.total > 0 ? (order.total - cost) / order.total : 0;

      return { order, realMarginRate };
    })
    .filter(({ realMarginRate }) => realMarginRate < rule.condition.minMarginRate)
    .filter(({ order }) =>
      !shouldSkipForCooldown({
        cooldownMinutes: rule.cooldownMinutes ?? 0,
        entityId: order.id,
        now,
        recentEvents,
        ruleId: rule.id,
      }),
    )
    .map(({ order, realMarginRate }) => createEvent({
      detail: `${order.id} queda con margen ${(realMarginRate * 100).toFixed(1)}% despues del descuento.`,
      entityId: order.id,
      entityType: 'order',
      metadata: {
        discount: getOrderDiscount(order),
        realMarginRate,
        total: order.total,
      },
      now,
      rule,
      storeId: normalizeStoreId(order.storeId ?? rule.storeId),
      title: 'Descuento bajo margen minimo',
    }));
};

export const evaluateOperationalRules = ({
  fallbackMargin = 0.3,
  now = new Date(),
  orders,
  products,
  recentEvents = [],
  rules,
}: {
  fallbackMargin?: number;
  now?: Date;
  orders: AdminOrder[];
  products: Product[];
  recentEvents?: OperationalRuleEvent[];
  rules: OperationalRuleDefinition[];
}): OperationalRulesReport => {
  const events = rules
    .filter((rule) => rule.enabled)
    .flatMap((rule) => {
      if (rule.condition.type === 'payment_pending_minutes') {
        return evaluatePaymentPendingRule({ now, orders, recentEvents, rule: { ...rule, condition: rule.condition } });
      }

      if (rule.condition.type === 'stock_below_threshold') {
        return evaluateStockRule({ now, products, recentEvents, rule: { ...rule, condition: rule.condition } });
      }

      return evaluateDiscountMarginRule({
        fallbackMargin,
        now,
        orders,
        products,
        recentEvents,
        rule: { ...rule, condition: rule.condition },
      });
    })
    .sort((first, second) => {
      const severityRank: Record<OperationalRuleSeverity, number> = { critical: 0, high: 1, medium: 2, low: 3 };

      return severityRank[first.severity] - severityRank[second.severity] || first.title.localeCompare(second.title);
    });

  return {
    events,
    generatedAt: now.toISOString(),
    summary: {
      approvalRequestCount: events.filter((event) => event.actionType === 'request_approval').length,
      criticalCount: events.filter((event) => event.severity === 'critical').length,
      eventCount: events.length,
      purchaseSuggestionCount: events.filter((event) => event.actionType === 'suggest_purchase').length,
      ruleCount: rules.filter((rule) => rule.enabled).length,
    },
  };
};
