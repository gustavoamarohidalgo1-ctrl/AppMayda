import assert from 'node:assert/strict';
import test from 'node:test';

import { buildSupplier360Report } from '../packages/shared/src/utils/supplier360';
import type { PurchaseEntry } from '../packages/shared/src/utils/purchasePlanning';

const basePurchase: PurchaseEntry = {
  clientActionId: 'purchase-action',
  createdAt: '2026-05-20T10:00:00.000Z',
  expectedAt: '2026-05-22T10:00:00.000Z',
  id: 'purchase-1',
  productId: 'prd-1',
  productName: 'Arroz',
  paidAmount: 0,
  quantity: 10,
  receivedAt: '2026-05-24T10:00:00.000Z',
  status: 'received',
  storeId: 'main',
  supplierName: 'Proveedor A',
  supplierInvoiceAmount: 110,
  supplierInvoiceNumber: 'F001-1',
  unitCost: 10,
};

test('supplier 360 ranks providers by delivery, price trend, debt, variance and alternatives', () => {
  const report = buildSupplier360Report([
    basePurchase,
    {
      ...basePurchase,
      createdAt: '2026-05-25T10:00:00.000Z',
      id: 'purchase-2',
      paidAmount: 50,
      productId: 'prd-2',
      productName: 'Aceite',
      receivedAt: '2026-05-26T10:00:00.000Z',
      supplierInvoiceAmount: 100,
      unitCost: 10,
    },
    {
      ...basePurchase,
      id: 'purchase-alt',
      paidAmount: 80,
      productId: 'prd-1',
      receivedAt: '2026-05-21T10:00:00.000Z',
      supplierName: 'Proveedor B',
      supplierInvoiceAmount: 80,
      unitCost: 8,
    },
  ]);
  const supplierA = report.suppliers.find((supplier) => supplier.supplierName === 'Proveedor A');

  assert.equal(report.summary.supplierCount, 2);
  assert.equal(report.summary.debtAmount, 150);
  assert.equal(report.summary.differenceAmount, 10);
  assert.equal(supplierA?.alternativeSupplierName, 'Proveedor B');
  assert.equal(supplierA?.risk, 'red');
  assert.equal(supplierA?.productCount, 2);
});
