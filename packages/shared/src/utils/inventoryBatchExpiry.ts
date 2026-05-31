import type { AdminOrder } from '../services/adminOrderService';
import type { StockMovement } from '../services/inventoryService';
import type { PurchaseEntry } from '../services/purchaseService';
import type { Product } from '../types/shop';

export type InventoryBatchRisk = 'green' | 'red' | 'yellow';
export type InventoryBatchStatus = 'blocked' | 'healthy' | 'sell_first' | 'watch';

export type InventoryBatchLine = {
  batchCode: string;
  cashTied: number;
  daysToExpire: number;
  expirationDate: string;
  fefoPriority: number;
  id: string;
  productId: string;
  productName: string;
  receivedAt: string;
  receivedQuantity: number;
  recommendation: string;
  remainingQuantity: number;
  risk: InventoryBatchRisk;
  status: InventoryBatchStatus;
  supplierName: string;
  unitCost: number;
};

export type InventoryBatchExpiryReport = {
  batches: InventoryBatchLine[];
  generatedAt: string;
  summary: {
    batchCount: number;
    cashAtRisk: number;
    expiredBlockedCount: number;
    expiringSoonCount: number;
    fefoSellFirstCount: number;
    supplierCount: number;
  };
};

type MutableBatch = Omit<InventoryBatchLine, 'cashTied' | 'daysToExpire' | 'fefoPriority' | 'recommendation' | 'risk' | 'status'>;

const MS_PER_DAY = 24 * 60 * 60 * 1000;

const roundMoney = (value: number) => Math.round(value * 100) / 100;

const parseTime = (value: string | undefined) => {
  const timestamp = Date.parse(value ?? '');

  return Number.isNaN(timestamp) ? 0 : timestamp;
};

const toDateKey = (date: Date) => date.toISOString().slice(0, 10);

const addDays = (value: string, days: number) => {
  const timestamp = parseTime(value);
  const date = new Date((timestamp || Date.now()) + days * MS_PER_DAY);

  return toDateKey(date);
};

const getDaysToExpire = (expirationDate: string, now: Date) =>
  Math.ceil((parseTime(`${expirationDate}T00:00:00.000Z`) - parseTime(toDateKey(now))) / MS_PER_DAY);

const getExpirationFromText = (value: string | undefined) => {
  const match = value?.match(/(?:vence|vencimiento|expira|expiry|lote)\s*:?\s*(\d{4}-\d{2}-\d{2})/i);

  return match?.[1];
};

const getExpirationDate = (purchase: PurchaseEntry, defaultShelfLifeDays: number) =>
  getExpirationFromText(`${purchase.note ?? ''} ${purchase.paymentNote ?? ''}`) ??
  addDays(purchase.receivedAt ?? purchase.createdAt, defaultShelfLifeDays);

const getBatchCode = (purchase: PurchaseEntry) =>
  purchase.supplierInvoiceNumber ??
  purchase.creditNoteNumber ??
  purchase.clientActionId ??
  purchase.id;

const getStatus = (daysToExpire: number): InventoryBatchStatus => {
  if (daysToExpire < 0) {
    return 'blocked';
  }

  if (daysToExpire <= 7) {
    return 'sell_first';
  }

  if (daysToExpire <= 21) {
    return 'watch';
  }

  return 'healthy';
};

const getRisk = (status: InventoryBatchStatus): InventoryBatchRisk => {
  if (status === 'blocked' || status === 'sell_first') {
    return 'red';
  }

  if (status === 'watch') {
    return 'yellow';
  }

  return 'green';
};

const getRecommendation = (status: InventoryBatchStatus, productName: string, daysToExpire: number) => {
  if (status === 'blocked') {
    return `Bloquear venta de ${productName} y registrar merma o devolucion.`;
  }

  if (status === 'sell_first') {
    return `Vender primero por FEFO: quedan ${daysToExpire} dias.`;
  }

  if (status === 'watch') {
    return 'Marcar en observacion y evitar nuevas compras del mismo lote.';
  }

  return 'Lote sano, mantener rotacion normal.';
};

const buildPurchaseBatches = (purchases: PurchaseEntry[], defaultShelfLifeDays: number): MutableBatch[] =>
  purchases
    .filter((purchase) => purchase.status === 'received')
    .map((purchase) => {
      const receivedQuantity = Math.max(0, purchase.receivedQuantity ?? purchase.quantity);
      const returnedQuantity = Math.max(0, purchase.returnQuantity ?? 0);

      return {
        batchCode: getBatchCode(purchase),
        expirationDate: getExpirationDate(purchase, defaultShelfLifeDays),
        id: `batch-${purchase.id}`,
        productId: purchase.productId,
        productName: purchase.productName,
        receivedAt: purchase.receivedAt ?? purchase.createdAt,
        receivedQuantity,
        remainingQuantity: Math.max(0, receivedQuantity - returnedQuantity),
        supplierName: purchase.supplierName,
        unitCost: purchase.unitCost,
      };
    });

const getSoldMovementsByProduct = ({
  orders,
  stockMovements,
}: {
  orders: AdminOrder[];
  stockMovements: StockMovement[];
}) => {
  if (stockMovements.some((movement) => movement.type === 'sale' || movement.quantity < 0)) {
    return stockMovements
      .filter((movement) => movement.type === 'sale' || movement.quantity < 0)
      .map((movement) => ({
        createdAt: movement.createdAt,
        productId: movement.productId,
        quantity: Math.abs(movement.quantity),
      }));
  }

  return orders
    .filter((order) => order.status !== 'cancelled')
    .flatMap((order) =>
      order.items.map((item) => ({
        createdAt: order.createdAt,
        productId: item.productId,
        quantity: Math.max(0, item.quantity),
      })),
    );
};

const applySalesFefo = (batches: MutableBatch[], sales: Array<{ createdAt: string; productId: string; quantity: number }>) => {
  sales
    .sort((first, second) => parseTime(first.createdAt) - parseTime(second.createdAt))
    .forEach((sale) => {
      let quantityToAllocate = sale.quantity;
      const productBatches = batches
        .filter((batch) => batch.productId === sale.productId && parseTime(batch.receivedAt) <= parseTime(sale.createdAt))
        .sort((first, second) => parseTime(first.expirationDate) - parseTime(second.expirationDate));

      productBatches.forEach((batch) => {
        if (quantityToAllocate <= 0) {
          return;
        }

        const consumed = Math.min(batch.remainingQuantity, quantityToAllocate);
        batch.remainingQuantity -= consumed;
        quantityToAllocate -= consumed;
      });
    });
};

const alignToPhysicalStock = (batches: MutableBatch[], products: Product[]) => {
  const productStock = new Map(products.map((product) => [product.id, Math.max(0, product.stock)]));

  productStock.forEach((stock, productId) => {
    const productBatches = batches
      .filter((batch) => batch.productId === productId)
      .sort((first, second) => parseTime(first.expirationDate) - parseTime(second.expirationDate));
    let overage = productBatches.reduce((total, batch) => total + batch.remainingQuantity, 0) - stock;

    [...productBatches].reverse().forEach((batch) => {
      if (overage <= 0) {
        return;
      }

      const reduction = Math.min(batch.remainingQuantity, overage);
      batch.remainingQuantity -= reduction;
      overage -= reduction;
    });
  });
};

const addSyntheticCurrentStockBatches = (
  batches: MutableBatch[],
  products: Product[],
  defaultShelfLifeDays: number,
  now: Date,
) => {
  const remainingByProductId = batches.reduce<Map<string, number>>((totals, batch) => {
    totals.set(batch.productId, (totals.get(batch.productId) ?? 0) + batch.remainingQuantity);
    return totals;
  }, new Map<string, number>());

  products.forEach((product) => {
    const uncoveredStock = Math.max(0, product.stock - (remainingByProductId.get(product.id) ?? 0));

    if (uncoveredStock <= 0) {
      return;
    }

    batches.push({
      batchCode: `STOCK-${product.id}`,
      expirationDate: addDays(product.updatedAt ?? now.toISOString(), defaultShelfLifeDays),
      id: `batch-stock-${product.id}`,
      productId: product.id,
      productName: product.name,
      receivedAt: product.updatedAt ?? now.toISOString(),
      receivedQuantity: uncoveredStock,
      remainingQuantity: uncoveredStock,
      supplierName: 'Stock actual sin lote',
      unitCost: product.cost ?? product.price * 0.7,
    });
  });
};

const finalizeBatches = (batches: MutableBatch[], now: Date): InventoryBatchLine[] =>
  batches
    .filter((batch) => batch.remainingQuantity > 0)
    .sort((first, second) =>
      parseTime(first.expirationDate) - parseTime(second.expirationDate) ||
      first.productName.localeCompare(second.productName) ||
      first.id.localeCompare(second.id),
    )
    .map((batch, index) => {
      const daysToExpire = getDaysToExpire(batch.expirationDate, now);
      const status = getStatus(daysToExpire);
      const risk = getRisk(status);

      return {
        ...batch,
        cashTied: roundMoney(batch.remainingQuantity * batch.unitCost),
        daysToExpire,
        fefoPriority: index + 1,
        recommendation: getRecommendation(status, batch.productName, daysToExpire),
        risk,
        status,
      };
    });

export const buildInventoryBatchExpiryReport = ({
  defaultShelfLifeDays = 90,
  now = new Date(),
  orders = [],
  products,
  purchases = [],
  stockMovements = [],
}: {
  defaultShelfLifeDays?: number;
  now?: Date;
  orders?: AdminOrder[];
  products: Product[];
  purchases?: PurchaseEntry[];
  stockMovements?: StockMovement[];
}): InventoryBatchExpiryReport => {
  const batches = buildPurchaseBatches(purchases, defaultShelfLifeDays);
  const soldMovements = getSoldMovementsByProduct({ orders, stockMovements });

  applySalesFefo(batches, soldMovements);
  alignToPhysicalStock(batches, products);
  addSyntheticCurrentStockBatches(batches, products, defaultShelfLifeDays, now);

  const lines = finalizeBatches(batches, now);

  return {
    batches: lines,
    generatedAt: now.toISOString(),
    summary: {
      batchCount: lines.length,
      cashAtRisk: roundMoney(
        lines
          .filter((line) => line.status === 'blocked' || line.status === 'sell_first')
          .reduce((total, line) => total + line.cashTied, 0),
      ),
      expiredBlockedCount: lines.filter((line) => line.status === 'blocked').length,
      expiringSoonCount: lines.filter((line) => line.daysToExpire >= 0 && line.daysToExpire <= 7).length,
      fefoSellFirstCount: lines.filter((line) => line.status === 'sell_first').length,
      supplierCount: new Set(lines.map((line) => line.supplierName)).size,
    },
  };
};
