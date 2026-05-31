import type { PurchaseEntry } from './purchasePlanning';
import { normalizePurchaseEntry, sortPurchaseEntries } from './purchasePlanning';

export type SupplierPayableInvoiceStatus = 'due_soon' | 'overdue' | 'pending' | 'paid';
export type SupplierPayablePaymentStatus = 'paid' | 'partial' | 'unpaid';

export type SupplierPaymentRecord = {
  amount: number;
  createdAt: string;
  id: string;
  note?: string;
  purchaseId: string;
  supplierName?: string;
};

export type SupplierPayableInvoice = {
  amount: number;
  cashFlowCommittedAmount: number;
  cashFlowDate?: string;
  createdAt: string;
  daysUntilDue?: number;
  expectedAt?: string;
  id: string;
  paidAmount: number;
  paymentStatus: SupplierPayablePaymentStatus;
  productName: string;
  quantity: number;
  remainingAmount: number;
  status: SupplierPayableInvoiceStatus;
  supplierName: string;
  unitCost: number;
};

export type SupplierPayableLine = {
  averageUnitCost: number;
  committedCashFlowAmount: number;
  dueSoonAmount: number;
  invoiceCount: number;
  lastActivityAt?: string;
  nextDueAt?: string;
  overdueAmount: number;
  paidAmount: number;
  partialInvoiceCount: number;
  partialPaidAmount: number;
  pendingAmount: number;
  pendingOrderCount: number;
  rankingScore: number;
  receivedOrderCount: number;
  supplierName: string;
  totalAmount: number;
};

export type SupplierPayableReport = {
  invoices: SupplierPayableInvoice[];
  suppliers: SupplierPayableLine[];
  summary: {
    committedCashFlowAmount: number;
    dueSoonAmount: number;
    overdueAmount: number;
    partialInvoiceCount: number;
    partialPaidAmount: number;
    paidAmount: number;
    pendingAmount: number;
    pendingInvoiceCount: number;
    supplierCount: number;
    totalPurchaseAmount: number;
  };
};

const DAY_MS = 24 * 60 * 60 * 1000;

const getDateKeyTimestamp = (value?: string) => {
  const timestamp = Date.parse(value ?? '');

  return Number.isNaN(timestamp) ? undefined : timestamp;
};

const getDaysUntilDue = (expectedAt: string | undefined, now: Date) => {
  const timestamp = getDateKeyTimestamp(expectedAt);

  if (!timestamp) {
    return undefined;
  }

  return Math.ceil((timestamp - now.getTime()) / DAY_MS);
};

const roundMoney = (value: number) => Math.round(value * 100) / 100;

const getPaymentStatus = (paidAmount: number, amount: number): SupplierPayablePaymentStatus => {
  if (paidAmount >= amount && amount > 0) {
    return 'paid';
  }

  return paidAmount > 0 ? 'partial' : 'unpaid';
};

const getInvoiceStatus = (
  entry: PurchaseEntry,
  now: Date,
  remainingAmount: number,
): SupplierPayableInvoiceStatus => {
  if (remainingAmount <= 0) {
    return 'paid';
  }

  const daysUntilDue = getDaysUntilDue(entry.expectedAt, now);

  if (daysUntilDue === undefined) {
    return 'pending';
  }

  if (daysUntilDue < 0) {
    return 'overdue';
  }

  if (daysUntilDue <= 7) {
    return 'due_soon';
  }

  return 'pending';
};

const createSupplierLine = (supplierName: string): SupplierPayableLine => ({
  averageUnitCost: 0,
  committedCashFlowAmount: 0,
  dueSoonAmount: 0,
  invoiceCount: 0,
  overdueAmount: 0,
  paidAmount: 0,
  partialInvoiceCount: 0,
  partialPaidAmount: 0,
  pendingAmount: 0,
  pendingOrderCount: 0,
  rankingScore: 0,
  receivedOrderCount: 0,
  supplierName,
  totalAmount: 0,
});

const normalizePaymentAmount = (amount: number | undefined) =>
  Number.isFinite(amount) && amount !== undefined ? Math.max(0, amount) : 0;

const buildPaymentTotalsByPurchaseId = (payments: SupplierPaymentRecord[] = []) =>
  payments.reduce<Map<string, number>>((totals, payment) => {
    totals.set(payment.purchaseId, (totals.get(payment.purchaseId) ?? 0) + normalizePaymentAmount(payment.amount));
    return totals;
  }, new Map<string, number>());

const getNextDueAt = (current: string | undefined, next: string | undefined) => {
  if (!next) {
    return current;
  }

  if (!current) {
    return next;
  }

  return Date.parse(next) < Date.parse(current) ? next : current;
};

export const buildSupplierPayableReport = (
  entries: PurchaseEntry[],
  {
    now = new Date(),
    payments = [],
  }: {
    now?: Date;
    payments?: SupplierPaymentRecord[];
  } = {},
): SupplierPayableReport => {
  const normalizedEntries = sortPurchaseEntries(entries.map(normalizePurchaseEntry));
  const paymentTotalsByPurchaseId = buildPaymentTotalsByPurchaseId(payments);
  const invoices = normalizedEntries.map<SupplierPayableInvoice>((entry) => {
    const amount = roundMoney(entry.quantity * entry.unitCost);
    const paidAmount = roundMoney(Math.min(amount, (entry.paidAmount ?? 0) + (paymentTotalsByPurchaseId.get(entry.id) ?? 0)));
    const remainingAmount = roundMoney(Math.max(0, amount - paidAmount));
    const status = getInvoiceStatus(entry, now, remainingAmount);
    const paymentStatus = getPaymentStatus(paidAmount, amount);

    return {
      amount,
      cashFlowCommittedAmount: remainingAmount,
      cashFlowDate: remainingAmount > 0 ? entry.expectedAt ?? entry.createdAt : undefined,
      createdAt: entry.createdAt,
      daysUntilDue: getDaysUntilDue(entry.expectedAt, now),
      expectedAt: entry.expectedAt,
      id: entry.id,
      paidAmount,
      paymentStatus,
      productName: entry.productName,
      quantity: entry.quantity,
      remainingAmount,
      status,
      supplierName: entry.supplierName,
      unitCost: entry.unitCost,
    };
  });
  const supplierByName = new Map<string, SupplierPayableLine>();

  normalizedEntries.forEach((entry) => {
    const supplier = supplierByName.get(entry.supplierName) ?? createSupplierLine(entry.supplierName);
    const amount = roundMoney(entry.quantity * entry.unitCost);
    const paidAmount = roundMoney(Math.min(amount, (entry.paidAmount ?? 0) + (paymentTotalsByPurchaseId.get(entry.id) ?? 0)));
    const remainingAmount = roundMoney(Math.max(0, amount - paidAmount));
    const status = getInvoiceStatus(entry, now, remainingAmount);
    const paymentStatus = getPaymentStatus(paidAmount, amount);
    const activityAt = entry.receivedAt ?? entry.expectedAt ?? entry.createdAt;

    supplier.invoiceCount += 1;
    supplier.totalAmount += amount;
    supplier.paidAmount += paidAmount;
    supplier.committedCashFlowAmount += remainingAmount;
    supplier.averageUnitCost =
      supplier.invoiceCount > 0
        ? ((supplier.averageUnitCost * (supplier.invoiceCount - 1)) + entry.unitCost) / supplier.invoiceCount
        : entry.unitCost;
    supplier.lastActivityAt =
      !supplier.lastActivityAt || Date.parse(activityAt) > Date.parse(supplier.lastActivityAt)
        ? activityAt
        : supplier.lastActivityAt;
    supplier.nextDueAt = remainingAmount > 0 ? getNextDueAt(supplier.nextDueAt, entry.expectedAt) : supplier.nextDueAt;

    if (remainingAmount > 0) {
      supplier.pendingAmount += remainingAmount;
      supplier.pendingOrderCount += 1;
    }

    if (entry.status === 'received') {
      supplier.receivedOrderCount += 1;
    }

    if (status === 'overdue') {
      supplier.overdueAmount += remainingAmount;
    } else if (status === 'due_soon') {
      supplier.dueSoonAmount += remainingAmount;
    }

    if (paymentStatus === 'partial') {
      supplier.partialInvoiceCount += 1;
      supplier.partialPaidAmount += paidAmount;
    }

    supplierByName.set(entry.supplierName, supplier);
  });

  const suppliers = [...supplierByName.values()]
    .map((supplier) => ({
      ...supplier,
      rankingScore:
        supplier.receivedOrderCount * 3 -
        supplier.pendingOrderCount -
        Math.ceil(supplier.overdueAmount / 100),
    }))
    .sort((first, second) =>
      second.pendingAmount - first.pendingAmount ||
      second.rankingScore - first.rankingScore ||
      first.supplierName.localeCompare(second.supplierName),
    );
  const summary = suppliers.reduce<SupplierPayableReport['summary']>(
    (totals, supplier) => ({
      committedCashFlowAmount: totals.committedCashFlowAmount + supplier.committedCashFlowAmount,
      dueSoonAmount: totals.dueSoonAmount + supplier.dueSoonAmount,
      overdueAmount: totals.overdueAmount + supplier.overdueAmount,
      partialInvoiceCount: totals.partialInvoiceCount + supplier.partialInvoiceCount,
      partialPaidAmount: totals.partialPaidAmount + supplier.partialPaidAmount,
      paidAmount: totals.paidAmount + supplier.paidAmount,
      pendingAmount: totals.pendingAmount + supplier.pendingAmount,
      pendingInvoiceCount: totals.pendingInvoiceCount + supplier.pendingOrderCount,
      supplierCount: totals.supplierCount + 1,
      totalPurchaseAmount: totals.totalPurchaseAmount + supplier.totalAmount,
    }),
    {
      committedCashFlowAmount: 0,
      dueSoonAmount: 0,
      overdueAmount: 0,
      partialInvoiceCount: 0,
      partialPaidAmount: 0,
      paidAmount: 0,
      pendingAmount: 0,
      pendingInvoiceCount: 0,
      supplierCount: 0,
      totalPurchaseAmount: 0,
    },
  );

  return {
    invoices,
    suppliers,
    summary,
  };
};
