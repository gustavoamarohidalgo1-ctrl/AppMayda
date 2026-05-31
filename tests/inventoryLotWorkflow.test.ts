import assert from 'node:assert/strict';
import test from 'node:test';

import type { AdminOrder, PurchaseEntry } from '../packages/shared/src/admin';
import {
  allocateInventoryLotsFefo,
  buildInventoryLotOperationReport,
  createInventoryLotFromPurchase,
  registerInventoryLotWaste,
} from '../packages/shared/src/utils/inventoryLotWorkflow';

const purchase = (id: string, expiresAt: string, quantity: number): PurchaseEntry => ({
  clientActionId: `action-${id}`,
  createdAt: '2026-05-20T10:00:00.000Z',
  id,
  note: `vence ${expiresAt}`,
  productId: 'prd-lote',
  productName: 'Leche',
  quantity,
  receivedAt: '2026-05-20T10:00:00.000Z',
  status: 'received',
  storeId: 'main',
  supplierInvoiceNumber: `F-${id}`,
  supplierName: 'Proveedor frio',
  unitCost: 3,
});

test('inventory lot workflow receives lots allocates FEFO and registers waste', () => {
  const earlyLot = createInventoryLotFromPurchase(purchase('early', '2026-05-30', 4), {
    receivedBy: 'stock@appmayda.test',
  });
  const laterLot = createInventoryLotFromPurchase(purchase('later', '2026-06-10', 5));
  const order: AdminOrder = {
    createdAt: '2026-05-25T12:00:00.000Z',
    customerAddress: 'Av. Lima',
    customerName: 'Cliente',
    customerPhone: '999888777',
    deliveryMethod: 'pickup',
    id: 'MYD-LOT-1',
    items: [{ price: 6, productId: 'prd-lote', productName: 'Leche', quantity: 6 }],
    paymentMethod: 'Efectivo',
    paymentStatus: 'verified',
    status: 'delivered',
    storeId: 'main',
    total: 36,
  };
  const allocated = allocateInventoryLotsFefo({
    allocatedAt: '2026-05-25T12:05:00.000Z',
    lots: [laterLot, earlyLot],
    order,
  });
  const afterWaste = registerInventoryLotWaste({
    actor: 'owner@appmayda.test',
    at: '2026-05-26T09:00:00.000Z',
    lotId: laterLot.id,
    lots: allocated.lots,
    quantity: 1,
    reason: 'Merma por cadena de frio',
  });
  const report = buildInventoryLotOperationReport({
    lots: afterWaste,
    now: new Date('2026-05-28T10:00:00.000Z'),
  });

  assert.equal(allocated.allocations.length, 2);
  assert.equal(allocated.allocations[0]?.lotId, earlyLot.id);
  assert.equal(allocated.allocations[0]?.quantity, 4);
  assert.equal(allocated.allocations[1]?.lotId, laterLot.id);
  assert.equal(report.summary.lotCount, 2);
  assert.equal(report.summary.wastedQuantity, 1);
  assert.equal(report.summary.remainingQuantity, 2);
  assert.equal(report.summary.expiringSoonCount, 1);
});
