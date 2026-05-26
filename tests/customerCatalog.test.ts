import assert from 'node:assert/strict';
import test from 'node:test';

import {
  applySoldItemsToCatalog,
  buildCatalogSearchSuggestions,
  createMessageItemsFromOrder,
  productMatchesCatalogSearch,
  sanitizeStoredCart,
  sanitizeStoredFavorites,
} from '../packages/shared/src/utils/customerCatalog';
import type { Category, Product } from '../packages/shared/src/types/shop';

const products: Product[] = [
  {
    active: true,
    categoryId: 'fruit',
    description: 'Golden apple',
    id: 'apple',
    imageUrl: 'apple.png',
    name: 'Apple',
    price: 3,
    soldCount: 4,
    stock: 5,
    unit: 'kg',
  },
  {
    active: true,
    categoryId: 'fruit',
    description: 'Banana',
    id: 'banana',
    imageUrl: 'banana.png',
    name: 'Banana',
    price: 2,
    stock: 1,
    unit: 'kg',
  },
];

const categories: Category[] = [
  { accent: '#111111', id: 'all', name: 'Todo' },
  { accent: '#222222', id: 'fruit', name: 'Frutas' },
];

test('stored cart and favorites keep only available valid entries', () => {
  assert.deepEqual(
    sanitizeStoredCart(
      [
        { productId: 'apple', quantity: 2 },
        { productId: 'missing', quantity: 1 },
        { productId: 'banana', quantity: 0 },
        { productId: 'banana', quantity: 1.5 },
      ],
      products,
    ),
    [{ productId: 'apple', quantity: 2 }],
  );

  assert.deepEqual(sanitizeStoredFavorites(['banana', 'missing', 10], products), ['banana']);
});

test('confirmed order items update local catalog stock without going negative', () => {
  const updatedProducts = applySoldItemsToCatalog(products, [
    { price: 3, productId: 'apple', productName: 'Apple', quantity: 2 },
    { price: 2, productId: 'banana', productName: 'Banana', quantity: 3 },
  ]);

  assert.equal(updatedProducts[0].stock, 3);
  assert.equal(updatedProducts[0].soldCount, 6);
  assert.equal(updatedProducts[1].stock, 0);
});

test('order message items use historical names and prices', () => {
  const [knownProduct, unknownProduct] = createMessageItemsFromOrder(
    {
      items: [
        { price: 4, productId: 'apple', productName: 'Apple promo', quantity: 1 },
        { price: 9, productId: 'custom', productName: 'Special pack', quantity: 2 },
      ],
    },
    products,
  );

  assert.equal(knownProduct.product.name, 'Apple promo');
  assert.equal(knownProduct.product.price, 4);
  assert.equal(unknownProduct.product.id, 'custom');
  assert.equal(unknownProduct.quantity, 2);
});

test('catalog search ignores accents and small typing mistakes', () => {
  assert.equal(
    productMatchesCatalogSearch({
      categoryName: 'Frutas',
      product: {
        ...products[0],
        description: 'Manzana organica',
        name: 'Manzana roja',
      },
      searchTerm: 'organica',
    }),
    true,
  );
  assert.equal(
    productMatchesCatalogSearch({
      categoryName: 'Frutas',
      product: products[0],
      searchTerm: 'aple',
    }),
    true,
  );
});

test('catalog search suggestions include categories and matching products', () => {
  const suggestions = buildCatalogSearchSuggestions({
    categories,
    products,
    searchTerm: 'frut',
  });

  assert.equal(suggestions[0].type, 'category');
  assert.equal(suggestions[0].label, 'Frutas');
  assert.ok(suggestions.some((suggestion) => suggestion.label === 'Apple'));
});
