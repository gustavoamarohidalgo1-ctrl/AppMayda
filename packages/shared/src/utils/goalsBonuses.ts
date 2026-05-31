import type { AdminOrder } from '../services/adminOrderService';
import type { AdminRole } from '../services/adminAuthService';
import type { AdminTeamMember } from '../services/adminTeamService';
import type { CashClosure } from '../services/cashCloseService';
import type { Product } from '../types/shop';
import { normalizeStoreId } from './multiStore';
import type { CustomerCrmInsight } from './customerCrm';
import type { AdvancedOrderQualityReport } from './orderQualityControl';
import type { OperationalSlaReport } from './operationalSla';

export type GoalBonusMetric = {
  current: number;
  label: string;
  progress: number;
  target: number;
};

export type GoalBonusLine = {
  bonusAmount: number;
  blockers: string[];
  cashBalanced: GoalBonusMetric;
  email: string;
  margin: GoalBonusMetric;
  punctuality: GoalBonusMetric;
  quality: GoalBonusMetric;
  recommendation: string;
  recovery: GoalBonusMetric;
  role: AdminRole;
  sales: GoalBonusMetric;
  score: number;
  storeId: string;
};

export type GoalsBonusesReport = {
  generatedAt: string;
  lines: GoalBonusLine[];
  summary: {
    bonusPool: number;
    eligibleCount: number;
    goalCount: number;
    highestScore: number;
    memberCount: number;
    topMemberEmail?: string;
  };
};

const roundMoney = (value: number) => Math.round(value * 100) / 100;

const clampProgress = (value: number) => Math.max(0, Math.min(1.2, value));

const createMetric = (label: string, current: number, target: number): GoalBonusMetric => ({
  current: roundMoney(current),
  label,
  progress: target > 0 ? clampProgress(current / target) : current > 0 ? 1 : 0,
  target: roundMoney(target),
});

const roleSalesTarget: Record<AdminRole, number> = {
  accountant: 0,
  cashier: 500,
  courier: 350,
  owner: 1200,
  seller: 800,
};

const roleBonusBase: Record<AdminRole, number> = {
  accountant: 80,
  cashier: 100,
  courier: 90,
  owner: 0,
  seller: 120,
};

const getProductUnitCost = (productsById: Map<string, Product>, productId: string, unitPrice: number, fallbackMargin: number) => {
  const productCost = productsById.get(productId)?.cost;

  return productCost !== undefined ? productCost : unitPrice * (1 - fallbackMargin);
};

const getStoreRevenueAndMargin = ({
  fallbackMargin,
  orders,
  products,
  storeId,
}: {
  fallbackMargin: number;
  orders: AdminOrder[];
  products: Product[];
  storeId: string;
}) => {
  const productsById = new Map(products.map((product) => [product.id, product]));
  const storeOrders = orders.filter((order) => normalizeStoreId(order.storeId) === storeId && order.status !== 'cancelled');
  const revenue = storeOrders.reduce((total, order) => total + order.total, 0);
  const cost = storeOrders.reduce(
    (total, order) =>
      total + order.items.reduce(
        (itemTotal, item) => itemTotal + getProductUnitCost(productsById, item.productId, item.price, fallbackMargin) * item.quantity,
        0,
      ),
    0,
  );

  return {
    marginRate: revenue > 0 ? (revenue - cost) / revenue : 0,
    revenue,
  };
};

const getRecoveredCustomerCount = (customers: CustomerCrmInsight<AdminOrder>[], storeId: string) =>
  customers.filter((customer) =>
    customer.lastContactedAt &&
    Date.parse(customer.lastOrderAt) > Date.parse(customer.lastContactedAt) &&
    customer.orders.some((order) => normalizeStoreId(order.storeId) === storeId),
  ).length;

export const buildGoalsBonusesReport = ({
  cashClosures,
  customers,
  fallbackMargin = 0.3,
  now = new Date(),
  orderQualityReport,
  orders,
  operationalSlaReport,
  products,
  teamMembers,
}: {
  cashClosures: CashClosure[];
  customers: CustomerCrmInsight<AdminOrder>[];
  fallbackMargin?: number;
  now?: Date;
  orderQualityReport: AdvancedOrderQualityReport;
  orders: AdminOrder[];
  operationalSlaReport: OperationalSlaReport;
  products: Product[];
  teamMembers: AdminTeamMember[];
}): GoalsBonusesReport => {
  const qualityIssuesByStore = orderQualityReport.issues.reduce<Record<string, number>>((counts, issue) => {
    const order = orders.find((candidate) => candidate.id === issue.orderId);
    const storeId = normalizeStoreId(order?.storeId);

    counts[storeId] = (counts[storeId] ?? 0) + 1;
    return counts;
  }, {});
  const slaBreachesByStore = operationalSlaReport.lines.reduce<Record<string, number>>((counts, line) => {
    const order = orders.find((candidate) => candidate.id === line.entityId);
    const storeId = normalizeStoreId(order?.storeId);

    counts[storeId] = (counts[storeId] ?? 0) + (line.status === 'breached' ? 1 : 0);
    return counts;
  }, {});
  const cashBalancedByStore = cashClosures.reduce<Record<string, { balanced: number; total: number }>>((counts, closure) => {
    const storeId = normalizeStoreId(closure.storeId);
    const current = counts[storeId] ?? { balanced: 0, total: 0 };

    counts[storeId] = {
      balanced: current.balanced + (Math.abs(closure.difference) < 1 ? 1 : 0),
      total: current.total + 1,
    };
    return counts;
  }, {});

  const lines = teamMembers.map<GoalBonusLine>((member) => {
    const storeId = normalizeStoreId(member.storeId);
    const { marginRate, revenue } = getStoreRevenueAndMargin({ fallbackMargin, orders, products, storeId });
    const storeOrderCount = orders.filter((order) => normalizeStoreId(order.storeId) === storeId && order.status !== 'cancelled').length;
    const qualityIssueCount = qualityIssuesByStore[storeId] ?? 0;
    const slaBreachCount = slaBreachesByStore[storeId] ?? 0;
    const recoveredCustomers = getRecoveredCustomerCount(customers, storeId);
    const cashBalanced = cashBalancedByStore[storeId];
    const cashBalanceRate = cashBalanced && cashBalanced.total > 0 ? cashBalanced.balanced / cashBalanced.total : 0;
    const sales = createMetric('Ventas', revenue, roleSalesTarget[member.role]);
    const margin = createMetric('Margen', marginRate, 0.28);
    const quality = createMetric('Calidad', Math.max(0, storeOrderCount - qualityIssueCount), Math.max(1, storeOrderCount));
    const punctuality = createMetric('Puntualidad', Math.max(0, storeOrderCount - slaBreachCount), Math.max(1, storeOrderCount));
    const recovery = createMetric('Recuperacion', recoveredCustomers, member.role === 'seller' || member.role === 'owner' ? 3 : 1);
    const cashMetric = createMetric('Caja cuadrada', cashBalanceRate, 1);
    const weights: Record<AdminRole, Array<[GoalBonusMetric, number]>> = {
      accountant: [[cashMetric, 0.45], [margin, 0.2], [quality, 0.2], [punctuality, 0.15]],
      cashier: [[cashMetric, 0.4], [sales, 0.2], [quality, 0.2], [punctuality, 0.2]],
      courier: [[punctuality, 0.45], [quality, 0.3], [sales, 0.15], [cashMetric, 0.1]],
      owner: [[sales, 0.25], [margin, 0.25], [quality, 0.2], [punctuality, 0.2], [recovery, 0.1]],
      seller: [[sales, 0.3], [margin, 0.2], [quality, 0.2], [punctuality, 0.15], [recovery, 0.15]],
    };
    const score = Math.round(weights[member.role].reduce((total, [metric, weight]) => total + Math.min(1, metric.progress) * weight, 0) * 100);
    const blockers = [
      qualityIssueCount > 0 ? `${qualityIssueCount} error(es) de calidad` : '',
      slaBreachCount > 0 ? `${slaBreachCount} SLA vencido(s)` : '',
      cashMetric.progress < 0.9 && (member.role === 'cashier' || member.role === 'accountant') ? 'Caja no cuadrada' : '',
      margin.progress < 0.8 ? 'Margen bajo meta' : '',
    ].filter(Boolean);

    return {
      bonusAmount: score >= 85 ? roundMoney(roleBonusBase[member.role] * Math.min(1.2, score / 100)) : 0,
      blockers,
      cashBalanced: cashMetric,
      email: member.email,
      margin,
      punctuality,
      quality,
      recommendation:
        score >= 85
          ? 'Elegible para bono operativo.'
          : blockers[0] ?? 'Subir ventas y mantener calidad para activar bono.',
      recovery,
      role: member.role,
      sales,
      score,
      storeId,
    };
  }).sort((first, second) => second.score - first.score || first.email.localeCompare(second.email));

  return {
    generatedAt: now.toISOString(),
    lines,
    summary: {
      bonusPool: roundMoney(lines.reduce((total, line) => total + line.bonusAmount, 0)),
      eligibleCount: lines.filter((line) => line.bonusAmount > 0).length,
      goalCount: 6,
      highestScore: lines[0]?.score ?? 0,
      memberCount: lines.length,
      topMemberEmail: lines[0]?.email,
    },
  };
};
