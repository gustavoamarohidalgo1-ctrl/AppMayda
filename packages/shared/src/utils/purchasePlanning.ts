import type { Product } from '../types/shop';
import { createClientActionId } from './adminRpcSync';
import { calculateSuggestedPurchaseQuantity } from './inventoryPlanning';

export type PurchaseEntryStatus = 'pending' | 'received';

export type PurchaseEntry = {
  clientActionId: string;
  createdAt: string;
  expectedAt?: string;
  id: string;
  note?: string;
  previousUnitCost?: number;
  productId: string;
  productName: string;
  quantity: number;
  receivedAt?: string;
  status: PurchaseEntryStatus;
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

  return {
    ...entry,
    previousUnitCost: Math.max(0, entry.previousUnitCost ?? entry.unitCost ?? 0),
    quantity: Math.max(1, entry.quantity),
    receivedAt: status === 'received' ? entry.receivedAt ?? entry.createdAt : entry.receivedAt,
    status,
    supplierName: entry.supplierName?.trim() || 'Proveedor por definir',
    unitCost: Math.max(0, entry.unitCost ?? 0),
  };
};

export const createPurchaseEntry = ({
  createdAt = new Date().toISOString(),
  note,
  previousUnitCost,
  product,
  quantity,
  status = 'received',
  supplierName,
  unitCost,
}: {
  createdAt?: string;
  note?: string;
  previousUnitCost?: number;
  product: Pick<Product, 'cost' | 'id' | 'minStock' | 'name' | 'soldCount' | 'stock'>;
  quantity?: number;
  status?: PurchaseEntryStatus;
  supplierName?: string;
  unitCost?: number;
}): PurchaseEntry => {
  const id = `purchase-${product.id}-${Date.parse(createdAt)}`;
  const nextUnitCost = Math.max(0, unitCost ?? product.cost ?? 0);

  return {
    clientActionId: createClientActionId('admin_purchase_entry', id),
    createdAt,
    id,
    note: note?.trim() || undefined,
    previousUnitCost: Math.max(0, previousUnitCost ?? product.cost ?? nextUnitCost),
    productId: product.id,
    productName: product.name,
    quantity: Math.max(1, quantity ?? calculateSuggestedPurchaseQuantity(product)),
    receivedAt: status === 'received' ? createdAt : undefined,
    status,
    supplierName: supplierName?.trim() || 'Proveedor por definir',
    unitCost: nextUnitCost,
  };
};

export const createPendingPurchaseOrder = ({
  createdAt = new Date().toISOString(),
  expectedAt,
  note,
  product,
  quantity,
  supplierName,
  unitCost,
}: {
  createdAt?: string;
  expectedAt?: string;
  note?: string;
  product: Pick<Product, 'cost' | 'id' | 'minStock' | 'name' | 'soldCount' | 'stock'>;
  quantity?: number;
  supplierName?: string;
  unitCost?: number;
}) => ({
  ...createPurchaseEntry({
    createdAt,
    note,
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
  product: Pick<Product, 'cost' | 'id' | 'name'>,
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
    previousUnitCost: Math.max(0, product.cost ?? entry.previousUnitCost ?? nextUnitCost),
    productId: product.id,
    productName: product.name,
    receivedAt,
    status: 'received',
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
