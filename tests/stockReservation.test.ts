import assert from 'node:assert/strict';
import test from 'node:test';

import {
  findUnavailableStockReservationLine,
  releaseReservedStockForOrder,
  reserveStockForOrder,
} from '../packages/shared/src/utils/stockReservation';
import type { Product } from '../packages/shared/src/types/shop';

const products: Product[] = [
  {
    active: true,
    categoryId: 'pantry',
    description: 'Rice',
    id: 'rice',
    imageUrl: 'rice.png',
    name: 'Rice',
    price: 8,
    soldCount: 4,
    stock: 10,
    unit: 'kg',
  },
];

test('order stock reservation aggregates lines and can be released on cancellation', () => {
  const reservedProducts = reserveStockForOrder(products, [
    { productId: 'rice', quantity: 2 },
    { productId: 'rice', quantity: 1 },
  ]);

  assert.equal(reservedProducts[0].stock, 7);
  assert.equal(reservedProducts[0].soldCount, 7);

  const releasedProducts = releaseReservedStockForOrder(reservedProducts, [
    { productId: 'rice', quantity: 3 },
  ]);

  assert.equal(releasedProducts[0].stock, 10);
  assert.equal(releasedProducts[0].soldCount, 4);
});

test('stock reservation detects inactive products and duplicate-line shortages', () => {
  assert.deepEqual(
    findUnavailableStockReservationLine(products, [
      { productId: 'rice', quantity: 8 },
      { productId: 'rice', quantity: 3 },
    ]),
    {
      active: true,
      availableStock: 10,
      productId: 'rice',
      requestedQuantity: 11,
    },
  );

  assert.equal(
    findUnavailableStockReservationLine([{ ...products[0], active: false }], [
      { productId: 'rice', quantity: 1 },
    ])?.active,
    false,
  );
});
