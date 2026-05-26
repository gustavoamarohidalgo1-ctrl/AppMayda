import assert from 'node:assert/strict';
import test from 'node:test';

import type { Product } from '../packages/shared/src/types/shop';
import { createOperatingExpense } from '../packages/shared/src/utils/accounting';
import {
  buildAdminDashboardStats,
  buildAdminReportSnapshot,
  filterIndexedAdminOrders,
  filterIndexedAdminProducts,
  indexAdminOrders,
  indexAdminProducts,
  optimizeProductImageUrl,
  paginateItems,
  splitAdminOrdersByLifecycle,
  type AdminListOrder,
} from '../packages/shared/src/utils/adminPerformance';

const baseProduct: Product = {
  active: true,
  categoryId: 'groceries',
  description: 'Arroz extra familiar',
  id: 'prd-arroz',
  imageUrl: 'https://images.unsplash.com/photo-1?auto=format&w=900&q=80',
  name: 'Arroz Familiar',
  price: 12,
  rating: 4.7,
  soldCount: 8,
  stock: 4,
  unit: 'bolsa',
};

const orders: AdminListOrder[] = [
  {
    createdAt: '2026-05-21T10:00:00.000Z',
    customerAddress: 'Av. Principal',
    customerName: 'Maria Lopez',
    customerPhone: '987 654 321',
    id: 'MYD-1',
    items: [{ price: 12, productId: 'prd-arroz', productName: 'Arroz Familiar', quantity: 2 }],
    paymentMethod: 'Yape',
    paymentOperationNumber: 'OP-555-2026',
    paymentProofImageUrl: 'proofs/maria-yape-555.jpg',
    paymentProofSubmittedAt: '2026-05-21T10:05:00.000Z',
    paymentStatus: 'pending',
    status: 'pending',
    total: 24,
  },
  {
    courierEmail: 'reparto@mayda.local',
    createdAt: '2026-05-19T10:00:00.000Z',
    customerAddress: 'Calle Lima',
    customerName: 'Pedro Ramos',
    customerPhone: '999111222',
    id: 'MYD-2',
    items: [{ price: 8, productId: 'prd-azucar', productName: 'Azucar', quantity: 1 }],
    paymentMethod: 'Efectivo',
    paymentStatus: 'verified',
    status: 'delivered',
    total: 8,
  },
];

test('pagination returns stable ranges without rendering every item', () => {
  const page = paginateItems([1, 2, 3, 4, 5], 2, 2);

  assert.deepEqual(page.items, [3, 4]);
  assert.equal(page.startIndex, 3);
  assert.equal(page.endIndex, 4);
  assert.equal(page.pageCount, 3);
});

test('indexed product search filters accents, stock state and sort order', () => {
  const indexedProducts = indexAdminProducts([
    baseProduct,
    { ...baseProduct, active: false, id: 'prd-oculto', name: 'Aceite', stock: 20 },
  ]);
  const results = filterIndexedAdminProducts(indexedProducts, {
    categoryId: 'all',
    filter: 'low',
    searchTerm: 'arroz',
    sort: 'sales',
  });

  assert.equal(results.length, 1);
  assert.equal(results[0].id, 'prd-arroz');
});

test('indexed product search includes before-minimum risk filter', () => {
  const indexedProducts = indexAdminProducts([
    { ...baseProduct, id: 'prd-riesgo', minStock: 5, soldCount: 20, stock: 7 },
    { ...baseProduct, id: 'prd-sano', minStock: 5, soldCount: 2, stock: 20 },
    { ...baseProduct, active: false, id: 'prd-pausado', minStock: 5, soldCount: 20, stock: 7 },
  ]);
  const results = filterIndexedAdminProducts(indexedProducts, {
    categoryId: 'all',
    filter: 'risk',
    searchTerm: '',
    sort: 'sales',
  });

  assert.deepEqual(results.map((product) => product.id), ['prd-riesgo']);
});

test('indexed order search supports phone, lifecycle and dates', () => {
  const indexedOrders = indexAdminOrders(orders);
  const phoneResults = filterIndexedAdminOrders(indexedOrders, {
    courierFilter: 'all',
    dateFilter: 'all',
    filter: 'active',
    now: Date.parse('2026-05-21T11:00:00.000Z'),
    paymentFilter: 'all',
    searchTerm: '987654321',
  });
  const historicalResults = splitAdminOrdersByLifecycle(orders).historicalOrders;

  assert.equal(phoneResults.length, 1);
  assert.equal(phoneResults[0].id, 'MYD-1');
  assert.equal(historicalResults.length, 1);
  assert.equal(historicalResults[0].id, 'MYD-2');
});

test('indexed order search supports payment proof references', () => {
  const indexedOrders = indexAdminOrders(orders);
  const operationResults = filterIndexedAdminOrders(indexedOrders, {
    courierFilter: 'all',
    dateFilter: 'all',
    filter: 'all',
    now: Date.parse('2026-05-21T11:00:00.000Z'),
    paymentFilter: 'all',
    searchTerm: 'op-555',
  });
  const proofResults = filterIndexedAdminOrders(indexedOrders, {
    courierFilter: 'all',
    dateFilter: 'all',
    filter: 'all',
    now: Date.parse('2026-05-21T11:00:00.000Z'),
    paymentFilter: 'all',
    searchTerm: 'maria-yape',
  });

  assert.equal(operationResults[0].id, 'MYD-1');
  assert.equal(proofResults[0].id, 'MYD-1');
});

test('dashboard and report snapshots aggregate in one pass style utilities', () => {
  const stats = buildAdminDashboardStats({
    now: new Date('2026-05-21T12:00:00.000Z'),
    orders,
    products: [baseProduct],
  });
  const report = buildAdminReportSnapshot({
    endDate: '',
    expenses: [
      createOperatingExpense({
        amount: 7,
        category: 'servicios',
        createdAt: '2026-05-21T08:00:00.000Z',
        paymentMethod: 'Efectivo',
      }),
    ],
    fallbackMargin: 0.3,
    orders,
    products: [baseProduct],
    startDate: '',
  });

  assert.equal(stats.activeOrders, 1);
  assert.equal(stats.historicalOrders, 1);
  assert.equal(report.totalSales, 32);
  assert.equal(report.products[0].name, 'Arroz Familiar');
});

test('report snapshot separates real margin, order profit and cash versus purchases', () => {
  const report = buildAdminReportSnapshot({
    endDate: '',
    expenses: [
      createOperatingExpense({
        amount: 7,
        category: 'servicios',
        createdAt: '2026-05-21T08:00:00.000Z',
        paymentMethod: 'Efectivo',
      }),
    ],
    fallbackMargin: 0.3,
    now: new Date('2026-05-21T12:00:00.000Z'),
    orders: [
      {
        createdAt: '2026-05-21T10:00:00.000Z',
        customerAddress: 'Av. Principal',
        customerName: 'Cliente efectivo',
        customerPhone: '987654321',
        id: 'MYD-FIN-1',
        items: [{ price: 50, productId: 'prd-hot', productName: 'Producto popular', quantity: 2 }],
        paymentMethod: 'Efectivo',
        paymentStatus: 'pending',
        status: 'confirmed',
        total: 100,
      },
      {
        createdAt: '2026-05-20T10:00:00.000Z',
        customerAddress: 'Calle Lima',
        customerName: 'Cliente yape',
        customerPhone: '999111222',
        id: 'MYD-FIN-2',
        items: [{ price: 20, productId: 'prd-margin', productName: 'Producto margen', quantity: 2 }],
        paymentMethod: 'Yape',
        paymentStatus: 'verified',
        status: 'delivered',
        total: 40,
      },
    ],
    products: [
      { ...baseProduct, cost: 45, id: 'prd-hot', name: 'Producto popular', price: 50 },
      { ...baseProduct, cost: 10, id: 'prd-margin', name: 'Producto margen', price: 20 },
    ],
    purchases: [
      {
        clientActionId: 'purchase-action-1',
        createdAt: '2026-05-21T09:00:00.000Z',
        id: 'purchase-1',
        previousUnitCost: 42,
        productId: 'prd-hot',
        productName: 'Producto popular',
        quantity: 1,
        receivedAt: '2026-05-21T09:30:00.000Z',
        status: 'received',
        supplierName: 'Proveedor',
        unitCost: 45,
      },
    ],
    startDate: '',
  });

  assert.equal(report.totalSales, 140);
  assert.equal(report.merchandiseCost, 110);
  assert.equal(report.grossProfit, 30);
  assert.equal(report.operatingExpenses, 7);
  assert.equal(report.netProfit, 23);
  assert.equal(report.accountingMonthlyReport.netProfit, 23);
  assert.equal(report.orderProfits.find((order) => order.id === 'MYD-FIN-1')?.profit, 10);
  assert.equal(report.periodSummaries.find((period) => period.key === 'today')?.profit, 10);
  assert.equal(report.lowMarginProducts[0].productId, 'prd-hot');
  assert.equal(report.cashVsPurchases.expectedCash, 100);
  assert.equal(report.cashVsPurchases.paidPurchases, 45);
  assert.equal(report.cashVsPurchases.netCashAfterPurchases, 55);
});

test('product image optimization downsizes supported remote images', () => {
  const optimized = optimizeProductImageUrl(baseProduct.imageUrl, 320);

  assert.match(optimized, /images\.unsplash\.com/);
  assert.match(optimized, /w=320/);
  assert.match(optimized, /q=72/);
});
