import type { AdminOrder } from '../services/adminOrderService';
import { createClientActionId } from './adminRpcSync';
import { createBusinessDateKey } from './cashClose';
import { DEFAULT_STORE_ID, normalizeStoreId } from './multiStore';
import type { PurchaseEntry } from './purchasePlanning';

export type InventoryLotStatus =
  | 'available'
  | 'depleted'
  | 'expired'
  | 'reserved'
  | 'wasted';

export type InventoryLotSaleAllocation = {
  allocatedAt: string;
  lotId: string;
  orderId: string;
  productId: string;
  quantity: number;
};

export type InventoryLot = {
  clientActionId: string;
  createdAt: string;
  expiresAt: string;
  id: string;
  lotCode: string;
  productId: string;
  productName: string;
  receivedAt: string;
  receivedBy?: string;
  receivedQuantity: number;
  remainingQuantity: number;
  saleAllocations?: InventoryLotSaleAllocation[];
  status: InventoryLotStatus;
  storeId?: string;
  supplierName: string;
  unitCost: number;
  wasteReason?: string;
  wastedAt?: string;
  wastedBy?: string;
  wastedQuantity?: number;
};

export type InventoryLotOperationReport = {
  allocations: InventoryLotSaleAllocation[];
  lots: InventoryLot[];
  summary: {
    availableCount: number;
    expiredCount: number;
    expiringSoonCount: number;
    lotCount: number;
    remainingQuantity: number;
    wastedQuantity: number;
  };
};

const MS_PER_DAY = 24 * 60 * 60 * 1000;

const parseTime = (value: string | undefined) => {
  const timestamp = Date.parse(value ?? '');

  return Number.isNaN(timestamp) ? 0 : timestamp;
};

const addDays = (value: string, days: number) => {
  const timestamp = parseTime(value) || Date.now();

  return new Date(timestamp + days * MS_PER_DAY).toISOString().slice(0, 10);
};

const getExpirationFromText = (value: string | undefined) => {
  const match = value?.match(/(?:vence|vencimiento|expira|expiry|lote)\s*:?\s*(\d{4}-\d{2}-\d{2})/i);

  return match?.[1];
};

export const inferInventoryLotExpirationDate = (
  purchase: Pick<PurchaseEntry, 'createdAt' | 'note' | 'paymentNote' | 'receivedAt'>,
  defaultShelfLifeDays = 90,
) =>
  getExpirationFromText(`${purchase.note ?? ''} ${purchase.paymentNote ?? ''}`) ??
  addDays(purchase.receivedAt ?? purchase.createdAt, defaultShelfLifeDays);

export const normalizeInventoryLot = (lot: InventoryLot): InventoryLot => {
  const receivedQuantity = Math.max(0, Math.round(lot.receivedQuantity));
  const remainingQuantity = Math.min(receivedQuantity, Math.max(0, Math.round(lot.remainingQuantity)));
  const status: InventoryLotStatus =
    remainingQuantity <= 0
      ? lot.status === 'wasted' ? 'wasted' : 'depleted'
      : parseTime(`${lot.expiresAt}T00:00:00.000Z`) < Date.now()
        ? 'expired'
        : lot.status ?? 'available';

  return {
    ...lot,
    clientActionId: lot.clientActionId || createClientActionId('inventory_lot', lot.id),
    lotCode: lot.lotCode.trim() || lot.id,
    receivedQuantity,
    remainingQuantity,
    saleAllocations: lot.saleAllocations ?? [],
    status,
    storeId: normalizeStoreId(lot.storeId),
    supplierName: lot.supplierName.trim() || 'Proveedor por definir',
    unitCost: Math.max(0, lot.unitCost),
  };
};

export const createInventoryLotFromPurchase = (
  purchase: PurchaseEntry,
  {
    expiresAt,
    lotCode,
    receivedBy,
  }: {
    expiresAt?: string;
    lotCode?: string;
    receivedBy?: string;
  } = {},
): InventoryLot => {
  const receivedAt = purchase.receivedAt ?? purchase.createdAt;
  const id = `lot-${purchase.id}`;
  const receivedQuantity = Math.max(0, purchase.receivedQuantity ?? purchase.quantity);

  return normalizeInventoryLot({
    clientActionId: createClientActionId('inventory_lot', id),
    createdAt: receivedAt,
    expiresAt: expiresAt ?? inferInventoryLotExpirationDate(purchase),
    id,
    lotCode: lotCode ?? purchase.supplierInvoiceNumber ?? purchase.creditNoteNumber ?? purchase.id,
    productId: purchase.productId,
    productName: purchase.productName,
    receivedAt,
    receivedBy,
    receivedQuantity,
    remainingQuantity: Math.max(0, receivedQuantity - Math.max(0, purchase.returnQuantity ?? 0)),
    saleAllocations: [],
    status: 'available',
    storeId: normalizeStoreId(purchase.storeId ?? DEFAULT_STORE_ID),
    supplierName: purchase.supplierName,
    unitCost: purchase.unitCost,
  });
};

export const allocateInventoryLotsFefo = ({
  allocatedAt = new Date().toISOString(),
  lots,
  order,
}: {
  allocatedAt?: string;
  lots: InventoryLot[];
  order: Pick<AdminOrder, 'createdAt' | 'id' | 'items'>;
}) => {
  const normalizedLots = lots.map(normalizeInventoryLot);
  const allocations: InventoryLotSaleAllocation[] = [];

  order.items.forEach((item) => {
    let remainingToAllocate = Math.max(0, item.quantity);
    const productLots = normalizedLots
      .filter((lot) =>
        lot.productId === item.productId &&
        lot.remainingQuantity > 0 &&
        lot.status !== 'wasted' &&
        parseTime(lot.receivedAt) <= parseTime(order.createdAt),
      )
      .sort((first, second) =>
        parseTime(`${first.expiresAt}T00:00:00.000Z`) - parseTime(`${second.expiresAt}T00:00:00.000Z`) ||
        parseTime(first.receivedAt) - parseTime(second.receivedAt),
      );

    productLots.forEach((lot) => {
      if (remainingToAllocate <= 0) {
        return;
      }

      const quantity = Math.min(lot.remainingQuantity, remainingToAllocate);
      const allocation: InventoryLotSaleAllocation = {
        allocatedAt,
        lotId: lot.id,
        orderId: order.id,
        productId: item.productId,
        quantity,
      };

      lot.remainingQuantity -= quantity;
      lot.saleAllocations = [...(lot.saleAllocations ?? []), allocation];
      lot.status = lot.remainingQuantity <= 0 ? 'depleted' : lot.status;
      allocations.push(allocation);
      remainingToAllocate -= quantity;
    });
  });

  return {
    allocations,
    lots: normalizedLots.map(normalizeInventoryLot),
  };
};

export const registerInventoryLotWaste = ({
  actor,
  at = new Date().toISOString(),
  lotId,
  lots,
  quantity,
  reason,
}: {
  actor?: string;
  at?: string;
  lotId: string;
  lots: InventoryLot[];
  quantity: number;
  reason: string;
}) => {
  const normalizedLots = lots.map(normalizeInventoryLot);

  return normalizedLots.map((lot) => {
    if (lot.id !== lotId) {
      return lot;
    }

    const wastedQuantity = Math.min(lot.remainingQuantity, Math.max(0, Math.round(quantity)));
    const remainingQuantity = Math.max(0, lot.remainingQuantity - wastedQuantity);

    return normalizeInventoryLot({
      ...lot,
      remainingQuantity,
      status: remainingQuantity <= 0 ? 'wasted' : lot.status,
      wastedAt: at,
      wastedBy: actor,
      wastedQuantity: (lot.wastedQuantity ?? 0) + wastedQuantity,
      wasteReason: reason.trim(),
    });
  });
};

export const buildInventoryLotOperationReport = ({
  lots,
  now = new Date(),
}: {
  lots: InventoryLot[];
  now?: Date;
}): InventoryLotOperationReport => {
  const normalizedLots = lots.map(normalizeInventoryLot);
  const nowKey = createBusinessDateKey(now);
  const soon = new Date(now.getTime() + 7 * MS_PER_DAY).toISOString().slice(0, 10);

  return {
    allocations: normalizedLots.flatMap((lot) => lot.saleAllocations ?? []),
    lots: normalizedLots,
    summary: {
      availableCount: normalizedLots.filter((lot) => lot.status === 'available').length,
      expiredCount: normalizedLots.filter((lot) => lot.expiresAt < nowKey || lot.status === 'expired').length,
      expiringSoonCount: normalizedLots.filter((lot) => lot.expiresAt >= nowKey && lot.expiresAt <= soon).length,
      lotCount: normalizedLots.length,
      remainingQuantity: normalizedLots.reduce((total, lot) => total + lot.remainingQuantity, 0),
      wastedQuantity: normalizedLots.reduce((total, lot) => total + (lot.wastedQuantity ?? 0), 0),
    },
  };
};
