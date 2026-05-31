import type { AdminOrder } from '../services/adminOrderService';
import type { Product } from '../types/shop';
import type { AdminTab } from './adminPermissions';
import type { CustomerLoyaltyActionReport } from './customerLoyaltyEngine';
import type { InventoryBatchExpiryReport } from './inventoryBatchExpiry';
import type { PaymentReconciliationReport } from './paymentReconciliation';
import type { SmartPurchasePlan } from './purchaseIntelligence';

export type TodayActionDomain = 'customers' | 'expiry' | 'orders' | 'payments' | 'purchases' | 'stock';
export type TodayActionPriority = 'critical' | 'high' | 'low' | 'medium';

export type TodayActionLine = {
  actionLabel: string;
  detail: string;
  domain: TodayActionDomain;
  entityId?: string;
  entityName?: string;
  id: string;
  impactAmount: number;
  priority: TodayActionPriority;
  score: number;
  targetTab: AdminTab;
  title: string;
};

export type TodayActionCenterReport = {
  actions: TodayActionLine[];
  generatedAt: string;
  summary: {
    actionCount: number;
    criticalCount: number;
    customerActionCount: number;
    estimatedCashImpact: number;
    expiryActionCount: number;
    highCount: number;
    orderActionCount: number;
    paymentActionCount: number;
    purchaseActionCount: number;
    stockActionCount: number;
  };
};

type BuildTodayActionCenterReportInput = {
  customerLoyaltyActionReport: CustomerLoyaltyActionReport;
  delayedOrders: AdminOrder[];
  inventoryBatchExpiryReport: InventoryBatchExpiryReport;
  lowStockProducts: Product[];
  now?: Date;
  orders: AdminOrder[];
  paymentReconciliationReport: PaymentReconciliationReport;
  smartPurchasePlan: SmartPurchasePlan;
  stockRiskProducts: Product[];
};

const MAX_ACTIONS_PER_DOMAIN = 5;

const priorityRank: Record<TodayActionPriority, number> = {
  critical: 4,
  high: 3,
  medium: 2,
  low: 1,
};

const roundMoney = (value: number) => Math.round(value * 100) / 100;

const parseTime = (value?: string) => {
  const parsed = Date.parse(value ?? '');

  return Number.isNaN(parsed) ? 0 : parsed;
};

const getAgeMinutes = (value: string, now: Date) => {
  const timestamp = parseTime(value);

  return timestamp > 0 ? Math.max(0, Math.floor((now.getTime() - timestamp) / 60000)) : 0;
};

const getProductMinStock = (product: Product) => Math.max(1, product.minStock ?? 5);

const uniqueProducts = (products: Product[]) => {
  const productsById = new Map<string, Product>();

  products.forEach((product) => {
    productsById.set(product.id, product);
  });

  return [...productsById.values()];
};

export const buildTodayActionCenterReport = ({
  customerLoyaltyActionReport,
  delayedOrders,
  inventoryBatchExpiryReport,
  lowStockProducts,
  now = new Date(),
  orders,
  paymentReconciliationReport,
  smartPurchasePlan,
  stockRiskProducts,
}: BuildTodayActionCenterReportInput): TodayActionCenterReport => {
  const ordersById = new Map(orders.map((order) => [order.id, order]));
  const actions: TodayActionLine[] = [];

  delayedOrders.slice(0, MAX_ACTIONS_PER_DOMAIN).forEach((order) => {
    const ageMinutes = getAgeMinutes(order.createdAt, now);
    const priority: TodayActionPriority = ageMinutes >= 120 || order.status === 'pending' ? 'critical' : 'high';

    actions.push({
      actionLabel: order.status === 'pending' ? 'Confirmar pedido' : 'Resolver pedido',
      detail: `${order.id} · ${order.customerName} · ${order.status} · S/ ${order.total.toFixed(2)}`,
      domain: 'orders',
      entityId: order.id,
      entityName: order.customerName,
      id: `order-${order.id}`,
      impactAmount: roundMoney(order.total),
      priority,
      score: 120 + ageMinutes + order.total / 10,
      targetTab: 'orders',
      title: 'Pedido atrasado',
    });
  });

  paymentReconciliationReport.issues.slice(0, MAX_ACTIONS_PER_DOMAIN).forEach((issue) => {
    const order = ordersById.get(issue.orderId);
    const priority: TodayActionPriority = issue.severity === 'high' ? 'critical' : issue.severity === 'medium' ? 'high' : 'medium';

    actions.push({
      actionLabel: 'Revisar pago',
      detail: `${issue.orderId} · ${issue.method} · ${issue.detail}`,
      domain: 'payments',
      entityId: issue.orderId,
      entityName: order?.customerName,
      id: `payment-${issue.id}`,
      impactAmount: roundMoney(order?.total ?? 0),
      priority,
      score: issue.severity === 'high' ? 115 : issue.severity === 'medium' ? 90 : 60,
      targetTab: 'orders',
      title: issue.title,
    });
  });

  inventoryBatchExpiryReport.batches
    .filter((batch) => batch.risk !== 'green')
    .slice(0, MAX_ACTIONS_PER_DOMAIN)
    .forEach((batch) => {
      const priority: TodayActionPriority =
        batch.status === 'blocked' ? 'critical' : batch.status === 'sell_first' ? 'high' : 'medium';
      const actionLabel =
        batch.status === 'blocked'
          ? 'Bloquear venta'
          : batch.status === 'sell_first'
            ? 'Promocion rapida'
            : 'Vender primero';

      actions.push({
        actionLabel,
        detail: `${batch.productName} · lote ${batch.batchCode} · vence ${batch.expirationDate} · quedan ${batch.remainingQuantity}`,
        domain: 'expiry',
        entityId: batch.productId,
        entityName: batch.productName,
        id: `expiry-${batch.id}`,
        impactAmount: roundMoney(batch.cashTied),
        priority,
        score: 110 - Math.min(60, batch.daysToExpire * 2) + batch.cashTied / 10,
        targetTab: 'products',
        title: 'Lote por vencer',
      });
    });

  uniqueProducts([...stockRiskProducts, ...lowStockProducts])
    .slice(0, MAX_ACTIONS_PER_DOMAIN)
    .forEach((product) => {
      const minStock = getProductMinStock(product);
      const suggestedQuantity = Math.max(0, minStock * 2 - product.stock);
      const priority: TodayActionPriority = product.stock <= Math.max(1, Math.floor(minStock / 2)) ? 'critical' : 'high';

      actions.push({
        actionLabel: 'Reponer stock',
        detail: `${product.name} · stock ${product.stock} · minimo ${minStock} · sugerido +${suggestedQuantity}`,
        domain: 'stock',
        entityId: product.id,
        entityName: product.name,
        id: `stock-${product.id}`,
        impactAmount: roundMoney(suggestedQuantity * (product.cost ?? product.price * 0.7)),
        priority,
        score: 100 + Math.max(0, minStock - product.stock) * 10,
        targetTab: 'purchases',
        title: 'Stock critico',
      });
    });

  smartPurchasePlan.lines
    .filter((line) => line.suggestedQuantity > 0)
    .slice(0, MAX_ACTIONS_PER_DOMAIN)
    .forEach((line) => {
      actions.push({
        actionLabel: 'Crear compra',
        detail: `${line.productName} · comprar ${line.suggestedQuantity} · demanda semanal ${line.projectedWeeklyDemand} · ${line.recommendedSupplier}`,
        domain: 'purchases',
        entityId: line.productId,
        entityName: line.productName,
        id: `purchase-${line.productId}`,
        impactAmount: roundMoney(line.suggestedQuantity * (line.lastUnitCost ?? 0)),
        priority: line.currentStock <= Math.max(1, Math.floor(line.minStock / 2)) ? 'critical' : 'high',
        score: 95 + line.priorityScore,
        targetTab: 'purchases',
        title: 'Compra recomendada',
      });
    });

  customerLoyaltyActionReport.actions.slice(0, MAX_ACTIONS_PER_DOMAIN).forEach((action) => {
    actions.push({
      actionLabel: 'Contactar',
      detail: `${action.name} · ${action.detail}${action.couponCode ? ` · cupon ${action.couponCode}` : ''}`,
      domain: 'customers',
      entityId: action.phone,
      entityName: action.name,
      id: `customer-${action.phone}-${action.actionType}`,
      impactAmount: 0,
      priority: action.priority >= 95 ? 'high' : action.priority >= 75 ? 'medium' : 'low',
      score: action.priority,
      targetTab: 'customers',
      title: action.title,
    });
  });

  const sortedActions = actions.sort((first, second) => {
    if (priorityRank[first.priority] !== priorityRank[second.priority]) {
      return priorityRank[second.priority] - priorityRank[first.priority];
    }

    if (first.score !== second.score) {
      return second.score - first.score;
    }

    return first.title.localeCompare(second.title);
  });

  return {
    actions: sortedActions,
    generatedAt: now.toISOString(),
    summary: {
      actionCount: sortedActions.length,
      criticalCount: sortedActions.filter((action) => action.priority === 'critical').length,
      customerActionCount: sortedActions.filter((action) => action.domain === 'customers').length,
      estimatedCashImpact: roundMoney(sortedActions.reduce((total, action) => total + action.impactAmount, 0)),
      expiryActionCount: sortedActions.filter((action) => action.domain === 'expiry').length,
      highCount: sortedActions.filter((action) => action.priority === 'high').length,
      orderActionCount: sortedActions.filter((action) => action.domain === 'orders').length,
      paymentActionCount: sortedActions.filter((action) => action.domain === 'payments').length,
      purchaseActionCount: sortedActions.filter((action) => action.domain === 'purchases').length,
      stockActionCount: sortedActions.filter((action) => action.domain === 'stock').length,
    },
  };
};
