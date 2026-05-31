import assert from 'node:assert/strict';
import test from 'node:test';

import {
  assignBarcodeToProduct,
  calculateGtinCheckDigit,
  findProductByBarcode,
  normalizeBarcode,
  validateBarcode,
} from '../packages/shared/src/utils/barcode';
import type { Product } from '../packages/shared/src/types/shop';

const product = (id: string, barcode?: string): Product => ({
  active: true,
  barcode,
  categoryId: 'groceries',
  description: 'Producto',
  id,
  imageUrl: 'https://example.test/product.jpg',
  name: `Producto ${id}`,
  price: 10,
  stock: 5,
  unit: 'unidad',
});

test('barcode utilities normalize and validate GTIN check digits', () => {
  assert.equal(normalizeBarcode(' 400-6381 333931 '), '4006381333931');
  assert.equal(calculateGtinCheckDigit('400638133393'), '1');
  assert.deepEqual(validateBarcode('4006381333931'), {
    format: 'ean_13',
    normalized: '4006381333931',
    valid: true,
  });
  assert.equal(validateBarcode('4006381333932').valid, false);
});

test('barcode assignment prevents duplicates and finds scanned products', () => {
  const products = [product('p1', '4006381333931'), product('p2')];

  assert.equal(findProductByBarcode(products, '400 6381 333931')?.id, 'p1');
  assert.equal(assignBarcodeToProduct({
    barcode: '036000291452',
    product: products[1],
    products,
  }).barcode, '036000291452');
  assert.throws(
    () => assignBarcodeToProduct({ barcode: '4006381333931', product: products[1], products }),
    /barcode_already_assigned/,
  );
});
