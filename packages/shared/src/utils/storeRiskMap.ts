import type { AdminOrder } from '../services/adminOrderService';
import type { AdminRole } from '../services/adminAuthService';
import type { AdminTeamMember } from '../services/adminTeamService';
import type { CashClosure } from '../services/cashCloseService';
import type { Product } from '../types/shop';
import { getAdminOrderAgeMinutes } from './adminPerformance';
import { DEFAULT_STORE_ID, normalizeStoreId } from './multiStore';
import type { OrderClaim } from './orderClaims';
import type { OutboxEntry } from './outbox';
import type { PaymentReconciliationReport } from './paymentReconciliation';
import type { PurchaseEntry } from './purchasePlanning';

export type StoreRiskTone = 'green' | 'red' | 'yellow';

export type StoreRiskLine = {
  activeOrderCount: number;
  cashDifference: number;
  claimCount: number;
  delayedOrderCount: number;
  paymentIssueCount: number;
  permissionIssueCount: number;
  revenue: number;
  riskScore: number;
  stockRiskCount: number;
  storeId: string;
  supplierIssueCount: number;
  syncIssueCount: number;
  topRisk: string;
  tone: StoreRiskTone;
};

export type StoreRiskMapReport = {
  generatedAt: string;
  stores: StoreRiskLine[];
  summary: {
    averageRiskScore: number;
    highRiskStoreCount: number;
    storeCount: number;
    topRiskStoreId?: string;
    totalOpenIssues: number;
    yellowRiskStoreCount: number;
  };
};

const activeStatuses = new Set<AdminOrder['status']>(['pending', 'confirmed', 'ready']);

const ensureStore = (stores: Map<string, StoreRiskLine>, storeId?: string | null) => {
  const normalizedStoreId = normalizeStoreId(storeId ?? DEFAULT_STORE_ID);
  const current = stores.get(normalizedStoreId) ?? {
    activeOrderCount: 0,
    cashDifference: 0,
    claimCount: 0,
    delayedOrderCount: 0,
    paymentIssueCount: 0,
    permissionIssueCount: 0,
    revenue: 0,
    riskScore: 0,
    stockRiskCount: 0,
    storeId: normalizedStoreId,
    supplierIssueCount: 0,
    syncIssueCount: 0,
    topRisk: 'Sin riesgo dominante',
    tone: 'green' as StoreRiskTone,
  };

  stores.set(normalizedStoreId, current);
  return current;
};

const getPayloadStoreId = (entry: OutboxEntry) => {
  if (typeof entry.payload === 'object' && entry.payload !== null && 'storeId' in entry.payload) {
    return String((entry.payload as { storeId?: unknown }).storeId ?? DEFAULT_STORE_ID);
  }

  return DEFAULT_STORE_ID;
};

const getRoleCounts = (teamMembers: AdminTeamMember[]) =>
  teamMembers.reduce<Partial<Record<AdminRole, number>>>((counts, member) => {
    counts[member.role] = (counts[member.role] ?? 0) + 1;
    return counts;
  }, {});

const getTopRisk = (line: StoreRiskLine) => {
  const risks = [
    { count: line.stockRiskCount, label: 'stock' },
    { count: line.paymentIssueCount, label: 'pagos' },
    { count: line.delayedOrderCount, label: 'pedidos' },
    { count: Math.round(Math.abs(line.cashDifference)), label: 'caja' },
    { count: line.supplierIssueCount, label: 'proveedores' },
    { count: line.claimCount, label: 'reclamos' },
    { count: line.syncIssueCount, label: 'sync' },
    { count: line.permissionIssueCount, label: 'permisos' },
  ].sort((first, second) => second.count - first.count || first.label.localeCompare(second.label));

  return risks[0]?.count > 0 ? risks[0].label : 'Sin riesgo dominante';
};

export const buildStoreRiskMapReport = ({
  cashClosures,
  claims,
  now = new Date(),
  orders,
  outboxEntries,
  paymentReconciliationReport,
  products,
  purchases,
  teamMembers,
}: {
  cashClosures: CashClosure[];
  claims: OrderClaim[];
  now?: Date;
  orders: AdminOrder[];
  outboxEntries: OutboxEntry[];
  paymentReconciliationReport: PaymentReconciliationReport;
  products: Product[];
  purchases: PurchaseEntry[];
  teamMembers: AdminTeamMember[];
}): StoreRiskMapReport => {
  const stores = new Map<string, StoreRiskLine>();
  const orderById = new Map(orders.map((order) => [order.id, order]));
  const teamByStore = teamMembers.reduce<Record<string, AdminTeamMember[]>>((groups, member) => {
    const storeId = normalizeStoreId(member.storeId);
    groups[storeId] = [...(groups[storeId] ?? []), member];
    return groups;
  }, {});

  products.forEach((product) => {
    const line = ensureStore(stores, product.storeId);
    const minStock = Math.max(1, product.minStock ?? 5);

    line.stockRiskCount += product.active !== false && product.stock <= minStock ? 1 : 0;
  });

  orders.forEach((order) => {
    const line = ensureStore(stores, order.storeId);

    line.activeOrderCount += activeStatuses.has(order.status) ? 1 : 0;
    line.delayedOrderCount +=
      order.status === 'pending' || order.status === 'confirmed'
        ? getAdminOrderAgeMinutes(order.createdAt, now.getTime()) >= 120 ? 1 : 0
        : order.status === 'ready' && getAdminOrderAgeMinutes(order.createdAt, now.getTime()) >= 90
          ? 1
          : 0;
    line.revenue += order.status === 'cancelled' ? 0 : Math.max(0, order.total);
  });

  paymentReconciliationReport.issues.forEach((issue) => {
    ensureStore(stores, orderById.get(issue.orderId)?.storeId).paymentIssueCount += 1;
  });

  claims
    .filter((claim) => claim.status === 'open' || claim.status === 'in_review')
    .forEach((claim) => {
      ensureStore(stores, orderById.get(claim.orderId)?.storeId).claimCount += 1;
    });

  cashClosures.forEach((closure) => {
    ensureStore(stores, closure.storeId).cashDifference += closure.difference;
  });

  purchases.forEach((purchase) => {
    if (purchase.status === 'pending' || purchase.supplierInvoiceStatus === 'observed' || (purchase.creditNoteAmount ?? 0) > 0) {
      ensureStore(stores, purchase.storeId).supplierIssueCount += 1;
    }
  });

  outboxEntries
    .filter((entry) => entry.status === 'failed' || entry.status === 'conflict')
    .forEach((entry) => {
      ensureStore(stores, getPayloadStoreId(entry)).syncIssueCount += 1;
    });

  Object.entries(teamByStore).forEach(([storeId, members]) => {
    const line = ensureStore(stores, storeId);
    const roleCounts = getRoleCounts(members);

    line.permissionIssueCount += (roleCounts.owner ?? 0) <= 0 ? 1 : 0;
    line.permissionIssueCount += ((roleCounts.cashier ?? 0) + (roleCounts.accountant ?? 0)) <= 0 ? 1 : 0;
  });

  const lines = [...stores.values()].map((line) => {
    const riskScore = Math.min(100, Math.round(
      line.stockRiskCount * 12 +
      line.paymentIssueCount * 10 +
      line.delayedOrderCount * 9 +
      Math.min(20, Math.abs(line.cashDifference)) +
      line.supplierIssueCount * 8 +
      line.claimCount * 7 +
      line.syncIssueCount * 10 +
      line.permissionIssueCount * 8 -
      Math.min(10, line.revenue / 200),
    ));
    const tone: StoreRiskTone = riskScore >= 65 ? 'red' : riskScore >= 30 ? 'yellow' : 'green';

    return {
      ...line,
      riskScore: Math.max(0, riskScore),
      tone,
      topRisk: getTopRisk(line),
    };
  }).sort((first, second) => second.riskScore - first.riskScore || first.storeId.localeCompare(second.storeId));
  const averageRiskScore =
    lines.length > 0 ? Math.round(lines.reduce((total, line) => total + line.riskScore, 0) / lines.length) : 0;

  return {
    generatedAt: now.toISOString(),
    stores: lines,
    summary: {
      averageRiskScore,
      highRiskStoreCount: lines.filter((line) => line.tone === 'red').length,
      storeCount: lines.length,
      topRiskStoreId: lines[0]?.storeId,
      totalOpenIssues: lines.reduce(
        (total, line) =>
          total +
          line.stockRiskCount +
          line.paymentIssueCount +
          line.delayedOrderCount +
          line.supplierIssueCount +
          line.claimCount +
          line.syncIssueCount +
          line.permissionIssueCount,
        0,
      ),
      yellowRiskStoreCount: lines.filter((line) => line.tone === 'yellow').length,
    },
  };
};
