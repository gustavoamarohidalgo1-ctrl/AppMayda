import assert from 'node:assert/strict';
import test from 'node:test';

import {
  buildRestockPurchaseSuggestions,
  calculateRecentSoldQuantity,
  getInventoryRisk,
} from '../packages/shared/src/utils/inventoryPlanning';
import type { Product } from '../packages/shared/src/types/shop';

const product: Product = {
  active: true,
  categoryId: 'pantry',
  description: 'Oil',
  id: 'oil',
  imageUrl: 'oil.png',
  minStock: 5,
  name: 'Oil',
  price: 12,
  soldCount: 20,
  stock: 7,
  unit: 'botella',
};

const now = new Date('2026-05-25T12:00:00.000Z');

test('inventory risk warns before product reaches minimum stock', () => {
  const risk = getInventoryRisk(product);

  assert.equal(risk.level, 'risk');
  assert.equal(risk.label, 'Riesgo de quiebre');
  assert.equal(risk.riskThreshold, 8);
});

test('restock purchase suggestions use recent non-cancelled demand', () => {
  const orders = [
    {
      createdAt: '2026-05-24T09:00:00.000Z',
      items: [{ productId: 'oil', quantity: 10 }],
      status: 'delivered',
    },
    {
      createdAt: '2026-05-24T10:00:00.000Z',
      items: [{ productId: 'oil', quantity: 4 }],
      status: 'cancelled',
    },
    {
      createdAt: '2026-04-01T10:00:00.000Z',
      items: [{ productId: 'oil', quantity: 7 }],
      status: 'delivered',
    },
  ];

  assert.equal(calculateRecentSoldQuantity('oil', orders, { now, windowDays: 14 }), 10);

  const [suggestion] = buildRestockPurchaseSuggestions([product], orders, { now, windowDays: 14 });

  assert.equal(suggestion.product.id, 'oil');
  assert.equal(suggestion.recentSoldQuantity, 10);
  assert.equal(suggestion.suggestedQuantity, 11);
});
