import assert from 'node:assert/strict';
import test from 'node:test';

import {
  buildRepeatOrderLines,
  buildReplacementSuggestions,
  deriveCustomerAddresses,
  mergeCartLinesWithStock,
  upsertCustomerAddress,
} from '../packages/shared/src/utils/customerExperience';
import type { Product } from '../packages/shared/src/types/shop';

const products: Product[] = [
  {
    active: true,
    categoryId: 'pantry',
    description: 'Arroz',
    id: 'rice',
    imageUrl: '',
    name: 'Arroz',
    price: 5,
    soldCount: 10,
    stock: 2,
    unit: 'kg',
  },
  {
    active: false,
    categoryId: 'pantry',
    description: 'Azucar',
    id: 'sugar',
    imageUrl: '',
    name: 'Azucar',
    price: 4,
    stock: 0,
    unit: 'kg',
  },
  {
    active: true,
    categoryId: 'pantry',
    description: 'Avena',
    id: 'oats',
    imageUrl: '',
    name: 'Avena',
    price: 6,
    soldCount: 7,
    stock: 5,
    unit: 'bolsa',
  },
  {
    active: true,
    categoryId: 'cleaning',
    description: 'Jabon',
    id: 'soap',
    imageUrl: '',
    name: 'Jabon',
    price: 3,
    soldCount: 15,
    stock: 6,
    unit: 'unidad',
  },
];

test('customer address book keeps recent unique addresses first', () => {
  const addresses = upsertCustomerAddress(
    [
      {
        address: 'Av. Central 123',
        addressReference: 'Piso 2',
        deliveryWindow: '9:00 - 12:00',
        deliveryZoneId: 'standard',
      },
    ],
    {
      address: 'Av. Central 123 ',
      addressReference: ' Piso 2',
      deliveryWindow: '15:00 - 19:00',
      deliveryZoneId: 'near',
    },
  );

  assert.equal(addresses.length, 1);
  assert.equal(addresses[0].deliveryZoneId, 'near');
  assert.equal(addresses[0].deliveryWindow, '15:00 - 19:00');
});

test('address derivation merges persisted, profile and historical order addresses', () => {
  const addresses = deriveCustomerAddresses({
    orders: [
      {
        customer: {
          address: 'Jr. Lima 200',
          addressReference: 'Casa blanca',
          deliveryZoneId: 'extended',
          deliveryWindow: '12:00 - 15:00',
        },
        items: [],
      },
    ],
    profile: {
      address: 'Av. Central 123',
      addressReference: 'Piso 2',
      deliveryZoneId: 'standard',
      deliveryWindow: '9:00 - 12:00',
    },
    storedAddresses: [],
  });

  assert.deepEqual(
    addresses.map((address) => address.address),
    ['Jr. Lima 200', 'Av. Central 123'],
  );
});

test('repeat order caps available stock and reports unavailable items', () => {
  const result = buildRepeatOrderLines(
    {
      customer: {},
      items: [
        { productId: 'rice', productName: 'Arroz', quantity: 4 },
        { productId: 'sugar', productName: 'Azucar', quantity: 1 },
      ],
    },
    products,
  );

  assert.deepEqual(result.lines, [{ productId: 'rice', quantity: 2 }]);
  assert.equal(result.cappedItems.length, 1);
  assert.equal(result.unavailableItems[0].productId, 'sugar');
});

test('cart merge respects stock when repeating an order', () => {
  const merged = mergeCartLinesWithStock(
    [{ productId: 'rice', quantity: 1 }],
    [{ productId: 'rice', quantity: 4 }],
    products,
  );

  assert.deepEqual(merged, [{ productId: 'rice', quantity: 2 }]);
});

test('replacement suggestions prefer available related products', () => {
  const suggestions = buildReplacementSuggestions(
    [{ productId: 'sugar', productName: 'Azucar', quantity: 1 }],
    products,
  );

  assert.equal(suggestions.length, 1);
  assert.equal(suggestions[0].products[0].id, 'rice');
});
