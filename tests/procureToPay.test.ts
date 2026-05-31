import assert from 'node:assert/strict';
import test from 'node:test';

import { buildProcureToPayReport } from '../packages/shared/src/utils/procureToPay';
import type { PurchaseEntry } from '../packages/shared/src/utils/purchasePlanning';

const basePurchase: PurchaseEntry = {
  clientActionId: 'purchase-action',
  createdAt: '2026-05-28T10:00:00.000Z',
  id: 'purchase-1',
  productId: 'prd-1',
  productName: 'Arroz',
  quantity: 10,
  status: 'pending',
  storeId: 'main',
  supplierName: 'Proveedor A',
  unitCost: 20,
};

test('procure-to-pay report tracks approval, receiving, invoice, variance and payment stages', () => {
  const report = buildProcureToPayReport(
    [
      { ...basePurchase, id: 'approval', quantity: 40, unitCost: 20 },
      { ...basePurchase, approvalStatus: 'approved', id: 'open-order' },
      {
        ...basePurchase,
        approvalStatus: 'approved',
        id: 'partial-receipt',
        receivedQuantity: 4,
        status: 'received',
      },
      {
        ...basePurchase,
        approvalStatus: 'approved',
        id: 'missing-invoice',
        receivedQuantity: 10,
        status: 'received',
      },
      {
        ...basePurchase,
        approvalStatus: 'approved',
        id: 'variance',
        receivedQuantity: 10,
        status: 'received',
        supplierInvoiceAmount: 230,
        supplierInvoiceNumber: 'F001-10',
      },
      {
        ...basePurchase,
        approvalStatus: 'approved',
        id: 'payment',
        paidAmount: 50,
        receivedQuantity: 10,
        status: 'received',
        supplierInvoiceNumber: 'F001-11',
      },
    ],
    { approvalThreshold: 500 },
  );

  assert.equal(report.summary.approvalPendingCount, 1);
  assert.equal(report.summary.receivingPendingCount, 2);
  assert.equal(report.summary.invoiceMissingCount, 1);
  assert.equal(report.summary.varianceCount, 1);
  assert.equal(report.summary.paymentPendingAmount, 1150);
  assert.equal(report.lines.some((line) => line.stage === 'payment'), true);
});
