import assert from 'node:assert/strict';
import test from 'node:test';

import type { AdminOrder } from '../packages/shared/src/services/adminOrderService';
import type { CashClosure } from '../packages/shared/src/services/cashCloseService';
import type { OperatingExpense } from '../packages/shared/src/utils/accounting';
import type { PurchaseEntry } from '../packages/shared/src/utils/purchasePlanning';
import { buildAdvancedFinancialReconciliationReport } from '../packages/shared/src/utils/financialReconciliation';

const order: AdminOrder = {
  createdAt: '2026-05-27T10:00:00.000Z',
  customerAddress: 'Av. Lima',
  customerName: 'Cliente',
  customerPhone: '999888777',
  deliveryMethod: 'delivery',
  id: 'MYD-FIN-1',
  items: [{ price: 80, productId: 'prd-1', productName: 'Arroz', quantity: 1 }],
  paymentMethod: 'Yape',
  paymentOperationNumber: 'OP-1',
  paymentProofImageUrl: 'payment-proofs/main/a.jpg',
  paymentStatus: 'verified',
  status: 'delivered',
  storeId: 'main',
  total: 80,
};

test('advanced financial reconciliation crosses orders, cash, digital payments, expenses and purchases', () => {
  const cashClosure: CashClosure = {
    businessDate: '2026-05-27',
    closedAt: '2026-05-27T23:00:00.000Z',
    countedTotal: 78,
    difference: -2,
    expectedTotal: 80,
    id: 'cash-main',
    notes: '',
    payments: [{ countedTotal: 78, difference: -2, expectedTotal: 80, method: 'Yape' }],
    storeId: 'main',
  };
  const expense: OperatingExpense = {
    amount: 5,
    businessDate: '2026-05-27',
    category: 'movilidad',
    clientActionId: 'expense-action',
    createdAt: '2026-05-27T12:00:00.000Z',
    id: 'expense-1',
    paymentMethod: 'Efectivo',
    storeId: 'main',
  };
  const purchase: PurchaseEntry = {
    clientActionId: 'purchase-action',
    createdAt: '2026-05-27T13:00:00.000Z',
    id: 'purchase-1',
    productId: 'prd-1',
    productName: 'Arroz',
    quantity: 2,
    receivedAt: '2026-05-27T13:00:00.000Z',
    status: 'received',
    storeId: 'main',
    supplierName: 'Proveedor',
    unitCost: 20,
  };
  const report = buildAdvancedFinancialReconciliationReport({
    cashClosures: [cashClosure],
    expenses: [expense],
    orders: [
      order,
      { ...order, id: 'MYD-FIN-2', paymentOperationNumber: undefined, paymentProofImageUrl: undefined, total: 20 },
      { ...order, id: 'MYD-FIN-3', paymentOperationNumber: 'OP-3', paymentProofImageUrl: 'payment-proofs/main/refund.jpg', paymentStatus: 'refunded', total: 15 },
    ],
    purchases: [purchase, { ...purchase, id: 'purchase-pending', status: 'pending' }],
  });
  const daily = report.dailySummaries[0];

  assert.equal(report.summary.orderSales, 115);
  assert.equal(report.summary.cashDifference, -2);
  assert.equal(report.summary.expenseTotal, 5);
  assert.equal(report.summary.purchaseTotal, 40);
  assert.equal(report.summary.refundTotal, 15);
  assert.equal(report.summary.missingCount, 1);
  assert.equal(report.summary.observedCount >= 2, true);
  assert.equal(report.summary.pendingCount, 1);
  assert.equal(daily.netAfterOutflows, 55);
  assert.equal(report.lines.some((line) => line.source === 'cash_closure' && line.status === 'observed'), true);
  assert.equal(report.lines.some((line) => line.source === 'purchase' && line.status === 'pending'), true);
});
