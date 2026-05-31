import assert from 'node:assert/strict';
import test from 'node:test';

import type { Product, PurchaseEntry, StockMovement } from '../packages/shared/src/admin';
import { buildInventoryBatchExpiryReport } from '../packages/shared/src/utils/inventoryBatchExpiry';

const product: Product = {
  active: true,
  categoryId: 'bebidas',
  cost: 4,
  description: 'Agua',
  id: 'prd-agua',
  imageUrl: 'https://example.com/agua.jpg',
  name: 'Agua',
  price: 10,
  stock: 8,
  unit: 'botella',
  updatedAt: '2026-05-28T08:00:00.000Z',
};

const purchases: PurchaseEntry[] = [
  {
    clientActionId: 'purchase-expired',
    createdAt: '2026-05-10T09:00:00.000Z',
    id: 'purchase-expired',
    note: 'lote vence 2026-05-20',
    productId: product.id,
    productName: product.name,
    quantity: 3,
    receivedAt: '2026-05-10T09:00:00.000Z',
    status: 'received',
    supplierInvoiceNumber: 'F001-10',
    supplierName: 'Proveedor Norte',
    unitCost: 4,
  },
  {
    clientActionId: 'purchase-soon',
    createdAt: '2026-05-24T09:00:00.000Z',
    id: 'purchase-soon',
    note: 'vencimiento 2026-05-30',
    productId: product.id,
    productName: product.name,
    quantity: 5,
    receivedAt: '2026-05-24T09:00:00.000Z',
    status: 'received',
    supplierInvoiceNumber: 'F001-11',
    supplierName: 'Proveedor Norte',
    unitCost: 4.5,
  },
];

const stockMovements: StockMovement[] = [
  {
    createdAt: '2026-05-26T10:00:00.000Z',
    id: 'mov-sale-batch',
    nextStock: 8,
    previousStock: 10,
    productId: product.id,
    productName: product.name,
    quantity: -2,
    reason: 'Venta FEFO',
    type: 'sale',
  },
];

test('inventory batch expiry applies FEFO expiration risk and sale blocking', () => {
  const report = buildInventoryBatchExpiryReport({
    now: new Date('2026-05-28T12:00:00.000Z'),
    products: [product],
    purchases,
    stockMovements,
  });
  const expired = report.batches.find((batch) => batch.status === 'blocked');
  const sellFirst = report.batches.find((batch) => batch.status === 'sell_first');

  assert.equal(report.summary.batchCount, 3);
  assert.equal(report.summary.expiredBlockedCount, 1);
  assert.equal(report.summary.expiringSoonCount, 1);
  assert.equal(report.summary.fefoSellFirstCount, 1);
  assert.equal((report.summary.cashAtRisk ?? 0) > 0, true);
  assert.equal(expired?.batchCode, 'F001-10');
  assert.equal(sellFirst?.batchCode, 'F001-11');
  assert.equal(report.batches[0]?.fefoPriority, 1);
  assert.match(expired?.recommendation ?? '', /Bloquear venta/);
});
