import assert from 'node:assert/strict';
import test from 'node:test';

import type { AdminOrder, Product } from '../packages/shared/src/admin';
import { buildOperationalDecisionSimulationReport } from '../packages/shared/src/utils/operationalDecisionSimulator';

const product: Product = {
  active: true,
  categoryId: 'abarrotes',
  cost: 8,
  description: 'Arroz familiar',
  id: 'prd-arroz',
  imageUrl: 'https://example.com/arroz.jpg',
  minStock: 8,
  name: 'Arroz',
  price: 10,
  stock: 2,
  unit: 'bolsa',
};

const order: AdminOrder = {
  createdAt: '2026-05-28T10:00:00.000Z',
  customerAddress: 'Av. Lima',
  customerName: 'Cliente',
  customerPhone: '987654321',
  deliveryMethod: 'delivery',
  id: 'MYD-1',
  items: [{ price: 10, productId: product.id, productName: product.name, quantity: 3 }],
  paymentMethod: 'Yape',
  paymentStatus: 'verified',
  status: 'delivered',
  total: 30,
};

test('operational decision simulator estimates price, promo, purchase, cash and transfer impact', () => {
  const report = buildOperationalDecisionSimulationReport({
    cashDifference: -25,
    minMarginRate: 0.25,
    orders: [order],
    products: [product],
    transferSuggestions: [
      {
        fromStoreId: 'main',
        id: 'transfer-1',
        productKey: 'arroz:bolsa',
        productName: product.name,
        quantity: 4,
        reason: 'Stock critico en tienda secundaria',
        sourceAvailableAfter: 8,
        sourceProductId: product.id,
        targetAvailableAfter: 4,
        targetProductId: 'prd-arroz-2',
        toStoreId: 'store-2',
        urgency: 'critical',
      },
    ],
  });

  assert.equal(report.summary.scenarioCount, 5);
  assert.equal(report.summary.redRiskCount >= 1, true);
  assert.equal(report.summary.stockUnitsMoved, 54);
  assert.equal(report.scenarios.some((scenario) => scenario.kind === 'cash_close_difference'), true);
  assert.equal(report.scenarios.some((scenario) => scenario.kind === 'store_transfer'), true);
});
