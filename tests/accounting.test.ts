import assert from 'node:assert/strict';
import test from 'node:test';

import type { Product } from '../packages/shared/src/types/shop';
import type { AdminListOrder } from '../packages/shared/src/utils/adminPerformance';
import {
  buildAccountingMonthlyReport,
  createOperatingExpense,
  filterOperatingExpensesByBusinessDate,
  summarizeExpensesByCategory,
} from '../packages/shared/src/utils/accounting';

const product: Product = {
  active: true,
  categoryId: 'abarrotes',
  cost: 6,
  description: 'Arroz familiar',
  id: 'prd-arroz',
  imageUrl: 'https://example.com/arroz.jpg',
  name: 'Arroz',
  price: 10,
  stock: 20,
  unit: 'bolsa',
};

const order: AdminListOrder = {
  createdAt: '2026-05-10T10:00:00.000Z',
  customerAddress: 'Av. Lima',
  customerName: 'Cliente',
  customerPhone: '987654321',
  id: 'MYD-ACC-1',
  items: [{ price: 10, productId: 'prd-arroz', productName: 'Arroz', quantity: 3 }],
  paymentMethod: 'Efectivo',
  paymentStatus: 'verified',
  status: 'delivered',
  total: 30,
};

test('operating expenses are normalized and grouped by business date and category', () => {
  const expense = createOperatingExpense({
    amount: 12.345,
    category: 'movilidad',
    createdAt: '2026-05-10T12:00:00.000Z',
    note: 'Taxi reparto',
    paymentMethod: 'Efectivo',
  });
  const todayExpenses = filterOperatingExpensesByBusinessDate([expense], '2026-05-10');
  const summary = summarizeExpensesByCategory(todayExpenses);

  assert.equal(expense.amount, 12.35);
  assert.equal(todayExpenses.length, 1);
  assert.equal(summary.find((line) => line.key === 'movilidad')?.total, 12.35);
});

test('monthly accounting separates gross profit, expenses, purchases and final profit', () => {
  const expenses = [
    createOperatingExpense({
      amount: 5,
      category: 'bolsas',
      createdAt: '2026-05-10T12:00:00.000Z',
      paymentMethod: 'Efectivo',
    }),
  ];
  const report = buildAccountingMonthlyReport({
    expenses,
    monthDate: new Date('2026-05-25T12:00:00.000Z'),
    orders: [order],
    products: [product],
    purchases: [
      {
        clientActionId: 'purchase-action',
        createdAt: '2026-05-08T10:00:00.000Z',
        id: 'purchase-1',
        previousUnitCost: 6,
        productId: product.id,
        productName: product.name,
        quantity: 10,
        receivedAt: '2026-05-08T11:00:00.000Z',
        status: 'received',
        supplierName: 'Proveedor',
        unitCost: 6,
      },
    ],
  });

  assert.equal(report.sales, 30);
  assert.equal(report.merchandiseCost, 18);
  assert.equal(report.grossProfit, 12);
  assert.equal(report.operatingExpenses, 5);
  assert.equal(report.netProfit, 7);
  assert.equal(report.paidPurchases, 60);
  assert.equal(report.cashFlowAfterPurchases, -35);
});
