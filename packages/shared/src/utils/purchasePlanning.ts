import type { Product } from '../types/shop';
import { createClientActionId } from './adminRpcSync';
import { calculateSuggestedPurchaseQuantity } from './inventoryPlanning';
import { DEFAULT_STORE_ID, normalizeStoreId } from './multiStore';

export type PurchaseEntryStatus = 'pending' | 'received';

export type PurchaseEntry = {
  approvalStatus?: 'approved' | 'pending' | 'rejected';
  approvedAt?: string;
  approvedBy?: string;
  clientActionId: string;
  createdAt: string;
  creditNoteAmount?: number;
  creditNoteNumber?: string;
  expectedAt?: string;
  id: string;
  note?: string;
  paidAmount?: number;
  paidAt?: string;
  paymentNote?: string;
  previousUnitCost?: number;
  productId: string;
  productName: string;
  quantity: number;
  receivedAt?: string;
  receivedQuantity?: number;
  returnQuantity?: number;
  status: PurchaseEntryStatus;
  storeId?: string;
  supplierInvoiceAmount?: number;
  supplierInvoiceNumber?: string;
  supplierInvoiceStatus?: 'matched' | 'missing' | 'observed';
  supplierName: string;
  unitCost: number;
};

export type ProductSupplierSummary = {
  lastPurchasedAt?: string;
  lastUnitCost?: number;
  pendingCount: number;
  productId: string;
  productName: string;
  receivedCount: number;
  supplierName: string;
};

export type PurchaseCostComparison = {
  direction: 'down' | 'flat' | 'up';
  difference: number;
  previousUnitCost: number;
  unitCost: number;
};

export const sortPurchaseEntries = (entries: PurchaseEntry[]) =>
  [...entries].sort((first, second) => {
    const firstDate = Date.parse(first.receivedAt ?? first.createdAt);
    const secondDate = Date.parse(second.receivedAt ?? second.createdAt);

    return secondDate - firstDate;
  });

export const normalizePurchaseEntry = (entry: PurchaseEntry): PurchaseEntry => {
  const status = entry.status ?? 'received';
  const quantity = Math.max(1, entry.quantity);
  const unitCost = Math.max(0, entry.unitCost ?? 0);
  const totalAmount = quantity * unitCost;
  const paidAmount = Math.min(
    totalAmount,
    Math.max(0, entry.paidAmount ?? (status === 'received' ? totalAmount : 0)),
  );

  return {
    ...entry,
    approvalStatus: entry.approvalStatus,
    approvedAt: entry.approvedAt,
    approvedBy: entry.approvedBy?.trim() || undefined,
    creditNoteAmount: Math.max(0, entry.creditNoteAmount ?? 0),
    creditNoteNumber: entry.creditNoteNumber?.trim() || undefined,
    paidAmount,
    paidAt: paidAmount > 0 ? entry.paidAt ?? entry.receivedAt ?? entry.createdAt : undefined,
    paymentNote: entry.paymentNote?.trim() || undefined,
    previousUnitCost: Math.max(0, entry.previousUnitCost ?? entry.unitCost ?? 0),
    quantity,
    receivedQuantity: Math.min(quantity, Math.max(0, entry.receivedQuantity ?? (status === 'received' ? quantity : 0))),
    receivedAt: status === 'received' ? entry.receivedAt ?? entry.createdAt : entry.receivedAt,
    returnQuantity: Math.min(quantity, Math.max(0, entry.returnQuantity ?? 0)),
    status,
    storeId: normalizeStoreId(entry.storeId),
    supplierInvoiceAmount: Math.max(0, entry.supplierInvoiceAmount ?? totalAmount),
    supplierInvoiceNumber: entry.supplierInvoiceNumber?.trim() || undefined,
    supplierInvoiceStatus: entry.supplierInvoiceStatus,
    supplierName: entry.supplierName?.trim() || 'Proveedor por definir',
    unitCost,
  };
};

export const createPurchaseEntry = ({
  createdAt = new Date().toISOString(),
  note,
  paidAmount,
  paidAt,
  paymentNote,
  previousUnitCost,
  product,
  quantity,
  status = 'received',
  supplierName,
  unitCost,
}: {
  createdAt?: string;
  note?: string;
  paidAmount?: number;
  paidAt?: string;
  paymentNote?: string;
  previousUnitCost?: number;
  product: Pick<Product, 'cost' | 'id' | 'minStock' | 'name' | 'soldCount' | 'stock' | 'storeId'>;
  quantity?: number;
  status?: PurchaseEntryStatus;
  supplierName?: string;
  unitCost?: number;
}): PurchaseEntry => {
  const id = `purchase-${product.id}-${Date.parse(createdAt)}`;
  const nextUnitCost = Math.max(0, unitCost ?? product.cost ?? 0);
  const nextQuantity = Math.max(1, quantity ?? calculateSuggestedPurchaseQuantity(product));
  const totalAmount = nextQuantity * nextUnitCost;
  const normalizedPaidAmount = Math.min(
    totalAmount,
    Math.max(0, paidAmount ?? (status === 'received' ? totalAmount : 0)),
  );
  const storeId = normalizeStoreId(product.storeId ?? DEFAULT_STORE_ID);

  return {
    clientActionId: createClientActionId('admin_purchase_entry', id),
    createdAt,
    id,
    note: note?.trim() || undefined,
    paidAmount: normalizedPaidAmount,
    paidAt: normalizedPaidAmount > 0 ? paidAt ?? createdAt : undefined,
    paymentNote: paymentNote?.trim() || undefined,
    previousUnitCost: Math.max(0, previousUnitCost ?? product.cost ?? nextUnitCost),
    productId: product.id,
    productName: product.name,
    quantity: nextQuantity,
    receivedAt: status === 'received' ? createdAt : undefined,
    status,
    storeId,
    supplierName: supplierName?.trim() || 'Proveedor por definir',
    unitCost: nextUnitCost,
  };
};

export const createPendingPurchaseOrder = ({
  createdAt = new Date().toISOString(),
  expectedAt,
  note,
  paidAmount,
  paidAt,
  paymentNote,
  product,
  quantity,
  supplierName,
  unitCost,
}: {
  createdAt?: string;
  expectedAt?: string;
  note?: string;
  paidAmount?: number;
  paidAt?: string;
  paymentNote?: string;
  product: Pick<Product, 'cost' | 'id' | 'minStock' | 'name' | 'soldCount' | 'stock' | 'storeId'>;
  quantity?: number;
  supplierName?: string;
  unitCost?: number;
}) => ({
  ...createPurchaseEntry({
    createdAt,
    note,
    paidAmount,
    paidAt,
    paymentNote,
    product,
    quantity,
    status: 'pending',
    supplierName,
    unitCost,
  }),
  expectedAt: expectedAt?.trim() || undefined,
  receivedAt: undefined,
  status: 'pending' as const,
});

export const markPurchaseEntryReceived = (
  entry: PurchaseEntry,
  product: Pick<Product, 'cost' | 'id' | 'name' | 'storeId'>,
  {
    receivedAt = new Date().toISOString(),
    unitCost,
  }: {
    receivedAt?: string;
    unitCost?: number;
  } = {},
): PurchaseEntry => {
  const nextUnitCost = Math.max(0, unitCost ?? entry.unitCost ?? product.cost ?? 0);

  return normalizePurchaseEntry({
    ...entry,
    clientActionId: entry.clientActionId || createClientActionId('admin_purchase_entry', entry.id),
    paidAmount: entry.paidAmount,
    paidAt: entry.paidAt,
    paymentNote: entry.paymentNote,
    previousUnitCost: Math.max(0, product.cost ?? entry.previousUnitCost ?? nextUnitCost),
    productId: product.id,
    productName: product.name,
    receivedAt,
    status: 'received',
    storeId: normalizeStoreId(product.storeId ?? entry.storeId),
    unitCost: nextUnitCost,
  });
};

export const buildProductSupplierSummaries = (
  products: Pick<Product, 'cost' | 'id' | 'name'>[],
  entries: PurchaseEntry[],
): ProductSupplierSummary[] => {
  const normalizedEntries = entries.map(normalizePurchaseEntry);

  return products.map((product) => {
    const productEntries = normalizedEntries.filter((entry) => entry.productId === product.id);
    const receivedEntries = productEntries.filter((entry) => entry.status === 'received');
    const pendingEntries = productEntries.filter((entry) => entry.status === 'pending');
    const latestReceived = sortPurchaseEntries(receivedEntries)[0];
    const latestEntry = latestReceived ?? sortPurchaseEntries(productEntries)[0];

    return {
      lastPurchasedAt: latestReceived?.receivedAt ?? latestReceived?.createdAt,
      lastUnitCost: latestReceived?.unitCost ?? product.cost,
      pendingCount: pendingEntries.length,
      productId: product.id,
      productName: product.name,
      receivedCount: receivedEntries.length,
      supplierName: latestEntry?.supplierName ?? 'Proveedor por definir',
    };
  });
};

export const getPurchaseCostComparison = (
  entry: Pick<PurchaseEntry, 'previousUnitCost' | 'unitCost'>,
): PurchaseCostComparison => {
  const previousUnitCost = Math.max(0, entry.previousUnitCost ?? entry.unitCost ?? 0);
  const unitCost = Math.max(0, entry.unitCost ?? 0);
  const difference = unitCost - previousUnitCost;

  return {
    direction: difference > 0 ? 'up' : difference < 0 ? 'down' : 'flat',
    difference,
    previousUnitCost,
    unitCost,
  };
};

export const getPurchaseEntriesForProduct = (entries: PurchaseEntry[], productId: string) =>
  sortPurchaseEntries(entries.map(normalizePurchaseEntry).filter((entry) => entry.productId === productId));
