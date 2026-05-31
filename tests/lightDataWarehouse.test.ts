import assert from 'node:assert/strict';
import test from 'node:test';

import type { AdminOrder, CashClosure, Product } from '../packages/shared/src/admin';
import { buildLightDataWarehouse } from '../packages/shared/src/utils/lightDataWarehouse';

const product: Product = {
  active: true,
  categoryId: 'abarrotes',
  cost: 6,
  description: 'Arroz',
  id: 'prd-arroz',
  imageUrl: '',
  minStock: 5,
  name: 'Arroz',
  price: 10,
  stock: 20,
  storeId: 'main',
  unit: 'bolsa',
};

const order: AdminOrder = {
  createdAt: '2026-05-30T10:00:00.000Z',
  customerAddress: 'Av. Lima',
  customerName: 'Cliente',
  customerPhone: '999888777',
  deliveryMethod: 'pickup',
  id: 'MYD-WH-1',
  items: [{ price: 10, productId: product.id, productName: product.name, quantity: 2 }],
  paymentMethod: 'Efectivo',
  paymentStatus: 'verified',
  status: 'delivered',
  storeId: 'main',
  total: 20,
};

const closure: CashClosure = {
  businessDate: '2026-05-30',
  closedAt: '2026-05-30T22:00:00.000Z',
  countedTotal: 21,
  difference: 1,
  expectedTotal: 20,
  id: 'cash-main-2026-05-30',
  notes: '',
  payments: [],
  storeId: 'main',
};

test('light data warehouse builds analytics summaries away from live datasets', () => {
  const warehouse = buildLightDataWarehouse({
    cashClosures: [closure],
    generatedAt: '2026-05-30T23:00:00.000Z',
    orders: [order],
    products: [product],
  });

  assert.equal(warehouse.dailySales[0]?.businessDate, '2026-05-30');
  assert.equal(warehouse.dailySales[0]?.salesTotal, 20);
  assert.equal(warehouse.dailySales[0]?.grossMargin, 8);
  assert.equal(warehouse.productMargins[0]?.quantity, 2);
  assert.equal(warehouse.customers[0]?.averageTicket, 20);
  assert.equal(warehouse.cash[0]?.difference, 1);
});
