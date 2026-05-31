import type { PurchaseEntry } from './purchasePlanning';
import { normalizePurchaseEntry, sortPurchaseEntries } from './purchasePlanning';

export type Supplier360Risk = 'green' | 'red' | 'yellow';
export type Supplier360PriceTrend = 'down' | 'flat' | 'up' | 'unknown';

export type Supplier360Line = {
  alternativeSupplierName?: string;
  averageLeadTimeDays: number;
  creditNoteAmount: number;
  debtAmount: number;
  deliveryComplianceRate: number;
  differenceAmount: number;
  lastPurchaseAt?: string;
  priceTrend: Supplier360PriceTrend;
  productCount: number;
  productNames: string[];
  purchaseCount: number;
  rankingScore: number;
  risk: Supplier360Risk;
  supplierName: string;
  totalPurchasedAmount: number;
};

export type Supplier360Report = {
  suppliers: Supplier360Line[];
  summary: {
    averageDeliveryComplianceRate: number;
    debtAmount: number;
    differenceAmount: number;
    redRiskCount: number;
    supplierCount: number;
    topSupplierName?: string;
    yellowRiskCount: number;
  };
};

const DAY_MS = 24 * 60 * 60 * 1000;

const roundMoney = (value: number) => Math.round(value * 100) / 100;

const parseTime = (value?: string) => {
  const parsed = Date.parse(value ?? '');

  return Number.isNaN(parsed) ? 0 : parsed;
};

const getEntryAmount = (entry: PurchaseEntry) => roundMoney(entry.quantity * entry.unitCost);

const getLeadTimeDays = (entry: PurchaseEntry) => {
  const start = parseTime(entry.createdAt);
  const end = parseTime(entry.receivedAt);

  return start > 0 && end > 0 ? Math.max(0, Math.ceil((end - start) / DAY_MS)) : null;
};

const isOnTime = (entry: PurchaseEntry) => {
  if (entry.status !== 'received' || !entry.expectedAt || !entry.receivedAt) {
    return entry.status === 'received';
  }

  return parseTime(entry.receivedAt) <= parseTime(entry.expectedAt);
};

const getSupplierPriceTrend = (entries: PurchaseEntry[]): Supplier360PriceTrend => {
  const receivedEntries = sortPurchaseEntries(entries).filter((entry) => entry.status === 'received');
  const latest = receivedEntries[0];
  const previous = receivedEntries[1];

  if (!latest || !previous) {
    return 'unknown';
  }

  const difference = latest.unitCost - previous.unitCost;

  return Math.abs(difference) < 0.01 ? 'flat' : difference > 0 ? 'up' : 'down';
};

const getAlternativeSupplier = (
  supplierName: string,
  productIds: Set<string>,
  entries: PurchaseEntry[],
) => {
  const candidate = sortPurchaseEntries(entries)
    .filter((entry) => entry.supplierName !== supplierName && productIds.has(entry.productId) && entry.status === 'received')
    .sort((first, second) => first.unitCost - second.unitCost)[0];

  return candidate?.supplierName;
};

export const buildSupplier360Report = (entries: PurchaseEntry[]): Supplier360Report => {
  const normalizedEntries = sortPurchaseEntries(entries.map(normalizePurchaseEntry));
  const entriesBySupplier = normalizedEntries.reduce<Map<string, PurchaseEntry[]>>((groups, entry) => {
    groups.set(entry.supplierName, [...(groups.get(entry.supplierName) ?? []), entry]);
    return groups;
  }, new Map<string, PurchaseEntry[]>());
  const suppliers = [...entriesBySupplier.entries()].map<Supplier360Line>(([supplierName, supplierEntries]) => {
    const productIds = new Set(supplierEntries.map((entry) => entry.productId));
    const productNames = [...new Set(supplierEntries.map((entry) => entry.productName))].slice(0, 6);
    const receivedEntries = supplierEntries.filter((entry) => entry.status === 'received');
    const totalPurchasedAmount = roundMoney(supplierEntries.reduce((total, entry) => total + getEntryAmount(entry), 0));
    const paidAmount = supplierEntries.reduce((total, entry) => total + (entry.paidAmount ?? 0), 0);
    const creditNoteAmount = roundMoney(supplierEntries.reduce((total, entry) => total + (entry.creditNoteAmount ?? 0), 0));
    const debtAmount = roundMoney(Math.max(0, totalPurchasedAmount - paidAmount - creditNoteAmount));
    const differenceAmount = roundMoney(supplierEntries.reduce((total, entry) => (
      total + Math.abs((entry.supplierInvoiceAmount ?? getEntryAmount(entry)) - getEntryAmount(entry))
    ), 0));
    const leadTimes = receivedEntries.map(getLeadTimeDays).filter((value): value is number => value !== null);
    const averageLeadTimeDays =
      leadTimes.length > 0
        ? Math.round(leadTimes.reduce((total, value) => total + value, 0) / leadTimes.length)
        : 0;
    const deliveryComplianceRate =
      receivedEntries.length > 0
        ? receivedEntries.filter(isOnTime).length / receivedEntries.length
        : 0;
    const priceTrend = getSupplierPriceTrend(supplierEntries);
    const risk: Supplier360Risk =
      differenceAmount > 0 || deliveryComplianceRate < 0.6 || debtAmount > totalPurchasedAmount * 0.5
        ? 'red'
        : priceTrend === 'up' || deliveryComplianceRate < 0.85 || debtAmount > 0
          ? 'yellow'
          : 'green';
    const rankingScore = Math.round(
      deliveryComplianceRate * 100 -
      averageLeadTimeDays * 2 -
      Math.min(40, differenceAmount / 10) -
      Math.min(30, debtAmount / 100) +
      (priceTrend === 'down' ? 10 : priceTrend === 'up' ? -8 : 0),
    );

    return {
      alternativeSupplierName: getAlternativeSupplier(supplierName, productIds, normalizedEntries),
      averageLeadTimeDays,
      creditNoteAmount,
      debtAmount,
      deliveryComplianceRate,
      differenceAmount,
      lastPurchaseAt: supplierEntries[0]?.receivedAt ?? supplierEntries[0]?.createdAt,
      priceTrend,
      productCount: productIds.size,
      productNames,
      purchaseCount: supplierEntries.length,
      rankingScore,
      risk,
      supplierName,
      totalPurchasedAmount,
    };
  }).sort((first, second) =>
    second.rankingScore - first.rankingScore ||
    second.totalPurchasedAmount - first.totalPurchasedAmount ||
    first.supplierName.localeCompare(second.supplierName),
  );
  const averageDeliveryComplianceRate =
    suppliers.length > 0
      ? suppliers.reduce((total, supplier) => total + supplier.deliveryComplianceRate, 0) / suppliers.length
      : 0;

  return {
    suppliers,
    summary: {
      averageDeliveryComplianceRate,
      debtAmount: roundMoney(suppliers.reduce((total, supplier) => total + supplier.debtAmount, 0)),
      differenceAmount: roundMoney(suppliers.reduce((total, supplier) => total + supplier.differenceAmount, 0)),
      redRiskCount: suppliers.filter((supplier) => supplier.risk === 'red').length,
      supplierCount: suppliers.length,
      topSupplierName: suppliers[0]?.supplierName,
      yellowRiskCount: suppliers.filter((supplier) => supplier.risk === 'yellow').length,
    },
  };
};
