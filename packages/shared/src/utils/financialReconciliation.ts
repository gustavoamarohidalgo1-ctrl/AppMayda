import type { AdminOrder, AdminOrderPaymentHistoryEvent } from '../services/adminOrderService';
import type { CashClosure } from '../services/cashCloseService';
import type { OperatingExpense } from './accounting';
import { sumOperatingExpenses } from './accounting';
import { createBusinessDateKey } from './cashClose';
import {
  reconcileDigitalPaymentLedger,
  type DigitalPaymentLedgerEntry,
  type DigitalPaymentLedgerIssueType,
} from './digitalPaymentLedger';
import { normalizeStoreId } from './multiStore';
import type { PurchaseEntry } from './purchasePlanning';

export type AdvancedFinancialReconciliationStatus =
  | 'conciliated'
  | 'duplicated'
  | 'missing'
  | 'observed'
  | 'pending';

export type AdvancedFinancialReconciliationSource =
  | 'cash_closure'
  | 'digital_payment'
  | 'expense'
  | 'order'
  | 'purchase'
  | 'refund';

export type AdvancedFinancialReconciliationLine = {
  actualAmount: number;
  businessDate: string;
  detail: string;
  expectedAmount: number;
  id: string;
  relatedOrderIds: string[];
  source: AdvancedFinancialReconciliationSource;
  status: AdvancedFinancialReconciliationStatus;
  storeId: string;
  title: string;
};

export type AdvancedFinancialReconciliationDailySummary = {
  businessDate: string;
  cashCountedTotal: number;
  cashDifference: number;
  digitalReceived: number;
  expenseTotal: number;
  issueCount: number;
  netAfterOutflows: number;
  orderSales: number;
  purchaseTotal: number;
  refundTotal: number;
  status: AdvancedFinancialReconciliationStatus;
  storeId: string;
};

export type AdvancedFinancialReconciliationReport = {
  dailySummaries: AdvancedFinancialReconciliationDailySummary[];
  generatedAt: string;
  lines: AdvancedFinancialReconciliationLine[];
  summary: {
    cashDifference: number;
    conciliatedCount: number;
    digitalReceived: number;
    duplicatedCount: number;
    expenseTotal: number;
    missingCount: number;
    observedCount: number;
    orderSales: number;
    pendingCount: number;
    purchaseTotal: number;
    refundTotal: number;
    totalLines: number;
  };
};

const digitalDuplicateIssues = new Set<DigitalPaymentLedgerIssueType>([
  'duplicate_operation_number',
  'duplicate_payment_proof',
]);

const getDigitalEntryStatus = (entry: DigitalPaymentLedgerEntry): AdvancedFinancialReconciliationStatus => {
  if (entry.issues.some((issue) => digitalDuplicateIssues.has(issue.type))) {
    return 'duplicated';
  }

  if (entry.issues.some((issue) => issue.type === 'missing_payment_evidence')) {
    return 'missing';
  }

  if (entry.status === 'pending' || entry.status === 'review_required') {
    return 'pending';
  }

  if (entry.status === 'refunded' || entry.status === 'rejected' || entry.issues.length > 0) {
    return 'observed';
  }

  return 'conciliated';
};

const getWorstStatus = (
  current: AdvancedFinancialReconciliationStatus,
  next: AdvancedFinancialReconciliationStatus,
) => {
  const rank: Record<AdvancedFinancialReconciliationStatus, number> = {
    conciliated: 0,
    pending: 1,
    observed: 2,
    missing: 3,
    duplicated: 4,
  };

  return rank[next] > rank[current] ? next : current;
};

const getLineIssueWeight = (line: AdvancedFinancialReconciliationLine) =>
  line.status === 'conciliated' ? 0 : line.status === 'pending' ? 1 : 2;

const getDailyKey = (storeId: string, businessDate: string) => `${storeId}:${businessDate}`;

const ensureDailySummary = (
  dailySummaries: Map<string, AdvancedFinancialReconciliationDailySummary>,
  storeId: string,
  businessDate: string,
) => {
  const key = getDailyKey(storeId, businessDate);
  const current = dailySummaries.get(key) ?? {
    businessDate,
    cashCountedTotal: 0,
    cashDifference: 0,
    digitalReceived: 0,
    expenseTotal: 0,
    issueCount: 0,
    netAfterOutflows: 0,
    orderSales: 0,
    purchaseTotal: 0,
    refundTotal: 0,
    status: 'conciliated' as const,
    storeId,
  };

  dailySummaries.set(key, current);
  return current;
};

const addLineToDailySummary = (
  dailySummaries: Map<string, AdvancedFinancialReconciliationDailySummary>,
  line: AdvancedFinancialReconciliationLine,
) => {
  const summary = ensureDailySummary(dailySummaries, line.storeId, line.businessDate);

  summary.issueCount += getLineIssueWeight(line);
  summary.status = getWorstStatus(summary.status, line.status);
};

export const buildAdvancedFinancialReconciliationReport = ({
  cashClosures = [],
  expenses = [],
  generatedAt = new Date().toISOString(),
  orders,
  paymentHistory = [],
  purchases = [],
}: {
  cashClosures?: CashClosure[];
  expenses?: OperatingExpense[];
  generatedAt?: string;
  orders: AdminOrder[];
  paymentHistory?: AdminOrderPaymentHistoryEvent[];
  purchases?: PurchaseEntry[];
}): AdvancedFinancialReconciliationReport => {
  const digitalLedger = reconcileDigitalPaymentLedger(orders, { history: paymentHistory });
  const dailySummaries = new Map<string, AdvancedFinancialReconciliationDailySummary>();
  const lines: AdvancedFinancialReconciliationLine[] = [];

  orders
    .filter((order) => order.status !== 'cancelled')
    .forEach((order) => {
      const storeId = normalizeStoreId(order.storeId);
      const businessDate = createBusinessDateKey(new Date(order.createdAt));
      const summary = ensureDailySummary(dailySummaries, storeId, businessDate);

      summary.orderSales += Math.max(0, order.total);
    });

  digitalLedger.entries.forEach((entry) => {
    const status = getDigitalEntryStatus(entry);
    const actualAmount = entry.receivedAmount - entry.refundAmount;
    const line: AdvancedFinancialReconciliationLine = {
      actualAmount,
      businessDate: entry.reconciliationDay,
      detail:
        entry.issues.length > 0
          ? entry.issues.map((issue) => issue.detail).join('; ')
          : `${entry.method} ${entry.operationNumber ?? 'sin operacion'} listo para cierre.`,
      expectedAmount: entry.expectedAmount,
      id: `finance-digital-${entry.orderId}`,
      relatedOrderIds: [entry.orderId],
      source: entry.status === 'refunded' ? 'refund' : 'digital_payment',
      status,
      storeId: entry.storeId,
      title: `${entry.method} ${entry.orderId}`,
    };
    const summary = ensureDailySummary(dailySummaries, entry.storeId, entry.reconciliationDay);

    summary.digitalReceived += entry.receivedAmount;
    summary.refundTotal += entry.refundAmount;
    lines.push(line);
    addLineToDailySummary(dailySummaries, line);
  });

  cashClosures.forEach((closure) => {
    const storeId = normalizeStoreId(closure.storeId);
    const status = Math.abs(closure.difference) >= 0.01 ? 'observed' : 'conciliated';
    const line: AdvancedFinancialReconciliationLine = {
      actualAmount: closure.countedTotal,
      businessDate: closure.businessDate,
      detail: `Esperado ${closure.expectedTotal}, contado ${closure.countedTotal}, diferencia ${closure.difference}.`,
      expectedAmount: closure.expectedTotal,
      id: `finance-cash-${closure.id}`,
      relatedOrderIds: closure.snapshot?.orders.map((order) => order.id) ?? [],
      source: 'cash_closure',
      status,
      storeId,
      title: `Cierre caja ${closure.businessDate}`,
    };
    const summary = ensureDailySummary(dailySummaries, storeId, closure.businessDate);

    summary.cashCountedTotal += closure.countedTotal;
    summary.cashDifference += closure.difference;
    lines.push(line);
    addLineToDailySummary(dailySummaries, line);
  });

  expenses.forEach((expense) => {
    const storeId = normalizeStoreId(expense.storeId);
    const status = expense.amount > 0 ? 'conciliated' : 'observed';
    const line: AdvancedFinancialReconciliationLine = {
      actualAmount: expense.amount,
      businessDate: expense.businessDate,
      detail: `${expense.category} · ${expense.paymentMethod}${expense.note ? ` · ${expense.note}` : ''}`,
      expectedAmount: expense.amount,
      id: `finance-expense-${expense.id}`,
      relatedOrderIds: [],
      source: 'expense',
      status,
      storeId,
      title: `Gasto ${expense.category}`,
    };
    const summary = ensureDailySummary(dailySummaries, storeId, expense.businessDate);

    summary.expenseTotal += expense.amount;
    lines.push(line);
    addLineToDailySummary(dailySummaries, line);
  });

  purchases.forEach((purchase) => {
    const storeId = normalizeStoreId(purchase.storeId);
    const businessDate = createBusinessDateKey(new Date(purchase.receivedAt ?? purchase.createdAt));
    const purchaseTotal = Math.max(0, purchase.quantity * purchase.unitCost);
    const status = purchase.status === 'pending' ? 'pending' : 'conciliated';
    const line: AdvancedFinancialReconciliationLine = {
      actualAmount: purchase.status === 'received' ? purchaseTotal : 0,
      businessDate,
      detail: `${purchase.quantity} x ${purchase.productName} · ${purchase.supplierName}`,
      expectedAmount: purchaseTotal,
      id: `finance-purchase-${purchase.id}`,
      relatedOrderIds: [],
      source: 'purchase',
      status,
      storeId,
      title: purchase.status === 'pending' ? 'Compra pendiente' : 'Compra recibida',
    };
    const summary = ensureDailySummary(dailySummaries, storeId, businessDate);

    if (purchase.status === 'received') {
      summary.purchaseTotal += purchaseTotal;
    }

    lines.push(line);
    addLineToDailySummary(dailySummaries, line);
  });

  dailySummaries.forEach((summary) => {
    summary.netAfterOutflows =
      summary.orderSales - summary.refundTotal - summary.expenseTotal - summary.purchaseTotal;
  });

  const sortedLines = lines.sort((first, second) =>
    second.businessDate.localeCompare(first.businessDate) ||
    getLineIssueWeight(second) - getLineIssueWeight(first) ||
    first.title.localeCompare(second.title),
  );

  return {
    dailySummaries: [...dailySummaries.values()].sort((first, second) =>
      second.businessDate.localeCompare(first.businessDate) || first.storeId.localeCompare(second.storeId),
    ),
    generatedAt,
    lines: sortedLines,
    summary: {
      cashDifference: cashClosures.reduce((total, closure) => total + closure.difference, 0),
      conciliatedCount: sortedLines.filter((line) => line.status === 'conciliated').length,
      digitalReceived: digitalLedger.summary.receivedAmount,
      duplicatedCount: sortedLines.filter((line) => line.status === 'duplicated').length,
      expenseTotal: sumOperatingExpenses(expenses),
      missingCount: sortedLines.filter((line) => line.status === 'missing').length,
      observedCount: sortedLines.filter((line) => line.status === 'observed').length,
      orderSales: orders.filter((order) => order.status !== 'cancelled').reduce((total, order) => total + Math.max(0, order.total), 0),
      pendingCount: sortedLines.filter((line) => line.status === 'pending').length,
      purchaseTotal: purchases
        .filter((purchase) => purchase.status === 'received')
        .reduce((total, purchase) => total + Math.max(0, purchase.quantity * purchase.unitCost), 0),
      refundTotal: digitalLedger.summary.refundAmount,
      totalLines: sortedLines.length,
    },
  };
};
