import assert from 'node:assert/strict';
import test from 'node:test';

import { buildSupplierPayableReport } from '../packages/shared/src/utils/supplierAccountsPayable';
import type { PurchaseEntry } from '../packages/shared/src/utils/purchasePlanning';

const basePurchase: PurchaseEntry = {
  clientActionId: 'purchase-action',
  createdAt: '2026-05-20T10:00:00.000Z',
  id: 'purchase-1',
  productId: 'prd-1',
  productName: 'Arroz',
  quantity: 10,
  status: 'pending',
  storeId: 'main',
  supplierName: 'Proveedor A',
  unitCost: 8,
};

test('supplier payable report separates overdue, due soon and paid purchases', () => {
  const report = buildSupplierPayableReport(
    [
      { ...basePurchase, expectedAt: '2026-05-24', id: 'purchase-overdue' },
      { ...basePurchase, expectedAt: '2026-05-30', id: 'purchase-due-soon', quantity: 5 },
      {
        ...basePurchase,
        id: 'purchase-paid',
        quantity: 4,
        receivedAt: '2026-05-21T10:00:00.000Z',
        status: 'received',
        supplierName: 'Proveedor B',
      },
    ],
    { now: new Date('2026-05-27T12:00:00.000Z') },
  );

  assert.equal(report.summary.pendingInvoiceCount, 2);
  assert.equal(report.summary.overdueAmount, 80);
  assert.equal(report.summary.dueSoonAmount, 40);
  assert.equal(report.summary.paidAmount, 32);
  assert.equal(report.suppliers[0].supplierName, 'Proveedor A');
  assert.equal(report.invoices.find((invoice) => invoice.id === 'purchase-overdue')?.status, 'overdue');
});

test('supplier payable report tracks partial payments and committed cash flow', () => {
  const report = buildSupplierPayableReport(
    [
      {
        ...basePurchase,
        expectedAt: '2026-05-28',
        id: 'purchase-partial',
        paidAmount: 30,
        paymentNote: 'adelanto Yape',
        quantity: 10,
        unitCost: 8,
      },
    ],
    {
      now: new Date('2026-05-27T12:00:00.000Z'),
      payments: [
        {
          amount: 10,
          createdAt: '2026-05-27T11:00:00.000Z',
          id: 'payment-1',
          purchaseId: 'purchase-partial',
        },
      ],
    },
  );
  const invoice = report.invoices[0];

  assert.equal(invoice.paymentStatus, 'partial');
  assert.equal(invoice.paidAmount, 40);
  assert.equal(invoice.remainingAmount, 40);
  assert.equal(report.summary.partialInvoiceCount, 1);
  assert.equal(report.summary.committedCashFlowAmount, 40);
  assert.equal(report.suppliers[0].partialPaidAmount, 40);
});
