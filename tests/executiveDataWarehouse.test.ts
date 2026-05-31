import assert from 'node:assert/strict';
import test from 'node:test';

import type { AdminOrder } from '../packages/shared/src/services/adminOrderService';
import type { Product } from '../packages/shared/src/types/shop';
import {
  buildExecutiveDataWarehouseReport,
  createExecutiveBiCsv,
} from '../packages/shared/src/utils/executiveDataWarehouse';

const products: Product[] = [
  {
    active: true,
    categoryId: 'abarrotes',
    cost: 6,
    description: 'Arroz',
    id: 'prd-arroz',
    imageUrl: 'https://example.com/arroz.jpg',
    minStock: 5,
    name: 'Arroz',
    price: 10,
    stock: 20,
    storeId: 'main',
    unit: 'bolsa',
  },
  {
    active: true,
    categoryId: 'limpieza',
    cost: 4,
    description: 'Jabon',
    id: 'prd-jabon',
    imageUrl: 'https://example.com/jabon.jpg',
    minStock: 5,
    name: 'Jabon',
    price: 8,
    stock: 20,
    storeId: 'sur',
    unit: 'unidad',
  },
];

const orders: AdminOrder[] = [
  {
    createdAt: '2026-05-26T15:00:00.000Z',
    customerAddress: 'Av. Lima',
    customerName: 'Cliente Uno',
    customerPhone: '999111222',
    deliveryMethod: 'delivery',
    id: 'MYD-BI-1',
    items: [{ price: 10, productId: 'prd-arroz', productName: 'Arroz', quantity: 3 }],
    paymentMethod: 'Efectivo',
    paymentStatus: 'verified',
    status: 'delivered',
    storeId: 'main',
    total: 30,
  },
  {
    createdAt: '2026-05-20T11:00:00.000Z',
    customerAddress: 'Av. Sur',
    customerName: 'Cliente Dos',
    customerPhone: '999333444',
    deliveryMethod: 'pickup',
    id: 'MYD-BI-2',
    items: [{ price: 8, productId: 'prd-jabon', productName: 'Jabon', quantity: 2 }],
    paymentMethod: 'Yape',
    paymentStatus: 'verified',
    status: 'delivered',
    storeId: 'sur',
    total: 16,
  },
];

test('executive data warehouse calculates profitability, cuts and export rows', () => {
  const report = buildExecutiveDataWarehouseReport({
    fallbackMargin: 0.3,
    now: new Date('2026-05-27T12:00:00.000Z'),
    operatingExpenses: [
      {
        amount: 5,
        businessDate: '2026-05-27',
        category: 'movilidad',
        clientActionId: 'expense-1',
        createdAt: '2026-05-27T09:00:00.000Z',
        id: 'expense-1',
        paymentMethod: 'Efectivo',
        storeId: 'main',
      },
    ],
    orders,
    products,
  });
  const csv = createExecutiveBiCsv(report);

  assert.equal(report.summary.sales, 46);
  assert.equal(report.summary.grossProfit, 20);
  assert.equal(report.summary.netProfit, 15);
  assert.equal(report.summary.customerCount, 2);
  assert.equal(report.productCashGenerators[0]?.productId, 'prd-arroz');
  assert.equal(report.salesByStore.some((store) => store.key === 'sur'), true);
  assert.equal(report.customerProfitability[0]?.customerName, 'Cliente Uno');
  assert.match(csv, /productId/);
});
