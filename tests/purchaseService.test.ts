import assert from 'node:assert/strict';
import test from 'node:test';

import {
  buildProductSupplierSummaries,
  createPendingPurchaseOrder,
  getPurchaseCostComparison,
  getPurchaseEntriesForProduct,
  markPurchaseEntryReceived,
} from '../packages/shared/src/utils/purchasePlanning';
import type { Product } from '../packages/shared/src/types/shop';

const product: Product = {
  active: true,
  categoryId: 'pantry',
  cost: 7,
  description: 'Oil',
  id: 'oil',
  imageUrl: 'oil.png',
  minStock: 5,
  name: 'Oil',
  price: 12,
  soldCount: 20,
  stock: 4,
  unit: 'botella',
};

test('pending purchase order can be marked received with cost comparison metadata', () => {
  const pending = createPendingPurchaseOrder({
    createdAt: '2026-05-25T10:00:00.000Z',
    expectedAt: '2026-05-26',
    product,
    quantity: 12,
    supplierName: 'Distribuidora Lima',
    unitCost: 8.5,
  });
  const received = markPurchaseEntryReceived(pending, product, {
    receivedAt: '2026-05-26T14:00:00.000Z',
  });
  const comparison = getPurchaseCostComparison(received);

  assert.equal(pending.status, 'pending');
  assert.equal(received.status, 'received');
  assert.equal(received.previousUnitCost, 7);
  assert.equal(comparison.direction, 'up');
  assert.equal(comparison.difference, 1.5);
});

test('supplier summaries and product history group purchases by product', () => {
  const firstEntry = markPurchaseEntryReceived(
    createPendingPurchaseOrder({
      createdAt: '2026-05-23T10:00:00.000Z',
      product,
      quantity: 6,
      supplierName: 'Proveedor Norte',
      unitCost: 7.2,
    }),
    product,
    { receivedAt: '2026-05-24T10:00:00.000Z' },
  );
  const secondEntry = createPendingPurchaseOrder({
    createdAt: '2026-05-25T10:00:00.000Z',
    product,
    quantity: 10,
    supplierName: 'Proveedor Norte',
    unitCost: 7.4,
  });
  const [summary] = buildProductSupplierSummaries([product], [firstEntry, secondEntry]);
  const history = getPurchaseEntriesForProduct([firstEntry, secondEntry], product.id);

  assert.equal(summary.supplierName, 'Proveedor Norte');
  assert.equal(summary.pendingCount, 1);
  assert.equal(summary.receivedCount, 1);
  assert.equal(summary.lastUnitCost, 7.2);
  assert.equal(history[0].id, secondEntry.id);
});
