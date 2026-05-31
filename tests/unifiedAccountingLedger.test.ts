import assert from 'node:assert/strict';
import test from 'node:test';

import type {
  AdminOrder,
  CashClosure,
  OperatingExpense,
  Product,
  PurchaseEntry,
  StockMovement,
} from '../packages/shared/src/admin';
import { buildUnifiedAccountingLedger } from '../packages/shared/src/utils/unifiedAccountingLedger';

const product: Product = {
  active: true,
  categoryId: 'abarrotes',
  cost: 4,
  description: 'Arroz',
  id: 'prd-arroz',
  imageUrl: 'https://example.com/arroz.jpg',
  name: 'Arroz',
  price: 8,
  stock: 10,
  unit: 'kg',
};

const order: AdminOrder = {
  createdAt: '2026-05-29T10:00:00.000Z',
  customerAddress: 'Av. Lima',
  customerName: 'Cliente',
  customerPhone: '999888777',
  deliveryMethod: 'delivery',
  id: 'MYD-LEDGER-1',
  items: [{ price: 8, productId: product.id, productName: product.name, quantity: 2 }],
  paymentMethod: 'Yape',
  paymentStatus: 'verified',
  status: 'delivered',
  storeId: 'main',
  total: 16,
};

test('unified accounting ledger balances sales refunds purchases expenses cash and shrinkage', () => {
  const purchase: PurchaseEntry = {
    clientActionId: 'purchase-ledger',
    createdAt: '2026-05-29T09:00:00.000Z',
    id: 'purchase-ledger',
    paidAmount: 5,
    productId: product.id,
    productName: product.name,
    quantity: 3,
    receivedAt: '2026-05-29T09:00:00.000Z',
    status: 'received',
    storeId: 'main',
    supplierName: 'Proveedor',
    unitCost: 4,
  };
  const expense: OperatingExpense = {
    amount: 3,
    businessDate: '2026-05-29',
    category: 'movilidad',
    clientActionId: 'expense-ledger',
    createdAt: '2026-05-29T11:00:00.000Z',
    id: 'expense-ledger',
    paymentMethod: 'Efectivo',
    storeId: 'main',
  };
  const closure: CashClosure = {
    businessDate: '2026-05-29',
    closedAt: '2026-05-29T20:00:00.000Z',
    countedTotal: 15,
    difference: -1,
    differenceReason: 'Falta moneda chica',
    expectedTotal: 16,
    id: 'cash-ledger',
    notes: '',
    payments: [{ countedTotal: 15, difference: -1, expectedTotal: 16, method: 'Efectivo' }],
    storeId: 'main',
  };
  const movement: StockMovement = {
    createdAt: '2026-05-29T12:00:00.000Z',
    id: 'mov-ledger',
    nextStock: 9,
    previousStock: 10,
    productId: product.id,
    productName: product.name,
    quantity: -1,
    reason: 'Merma por vencimiento',
    storeId: 'main',
    type: 'adjustment',
  };
  const report = buildUnifiedAccountingLedger({
    cashClosures: [closure],
    expenses: [expense],
    generatedAt: '2026-05-29T21:00:00.000Z',
    orders: [order, { ...order, id: 'MYD-LEDGER-REFUND', paymentStatus: 'refunded' }],
    products: [product],
    purchases: [purchase],
    stockMovements: [movement],
  });

  assert.equal(report.summary.saleTotal, 32);
  assert.equal(report.summary.refundTotal, 16);
  assert.equal(report.summary.expenseTotal, 3);
  assert.equal(report.summary.shrinkageTotal, 4);
  assert.equal(report.summary.unbalancedAmount, 0);
  assert.equal(report.totalsByAccount.some((line) => line.account === 'inventory'), true);
  assert.equal(report.entries.some((entry) => entry.source === 'cash_closure'), true);
});
