import assert from 'node:assert/strict';
import test from 'node:test';

import {
  addPosCartLine,
  calculatePosTotals,
  completePosQuickSale,
  createEmptyPosQuickSaleDraft,
  createPosReceiptText,
} from '../packages/shared/src/utils/posQuickSale';
import type { Product } from '../packages/shared/src/types/shop';

const product = (id: string, stock = 8): Product => ({
  active: true,
  barcode: id === 'p1' ? '4006381333931' : undefined,
  categoryId: 'groceries',
  cost: 6,
  description: 'Producto POS',
  id,
  imageUrl: 'https://example.test/product.jpg',
  name: id === 'p1' ? 'Arroz extra' : 'Aceite',
  price: id === 'p1' ? 10 : 7,
  stock,
  unit: 'unidad',
});

test('POS quick sale totals cart lines and cash change', () => {
  const products = [product('p1'), product('p2')];
  const cart = addPosCartLine({
    cart: addPosCartLine({ cart: [], product: products[0], quantity: 2 }),
    product: products[1],
  });
  const totals = calculatePosTotals({ amountReceived: 30, cart, discount: 3 });

  assert.equal(totals.itemCount, 3);
  assert.equal(totals.subtotal, 27);
  assert.equal(totals.total, 24);
  assert.equal(totals.changeDue, 6);
});

test('POS quick sale creates delivered order, receipt, stock movements and ledger entries', () => {
  const products = [product('p1'), product('p2')];
  const draft = {
    ...createEmptyPosQuickSaleDraft('main'),
    amountReceived: 25,
    cart: addPosCartLine({ cart: [], product: products[0], quantity: 2 }),
    paymentMethod: 'Efectivo' as const,
  };
  const result = completePosQuickSale({
    cashierEmail: 'cashier@appmayda.test',
    draft,
    now: '2026-05-29T15:00:00.000Z',
    products,
  });

  assert.equal(result.order.status, 'delivered');
  assert.equal(result.order.paymentStatus, 'verified');
  assert.equal(result.order.total, 20);
  assert.equal(result.nextProducts.find((nextProduct) => nextProduct.id === 'p1')?.stock, 6);
  assert.equal(result.stockMovements[0].quantity, -2);
  assert.equal(result.ledgerEntries.some((entry) => entry.account === 'sales_revenue'), true);
  assert.match(createPosReceiptText(result.receipt), /Comprobante POS-/);
});

test('POS quick sale refuses insufficient stock', () => {
  const products = [product('p1', 1)];
  const draft = {
    ...createEmptyPosQuickSaleDraft('main'),
    cart: [{ productId: 'p1', productName: 'Arroz extra', quantity: 2, stockAvailable: 1, unitPrice: 10 }],
    paymentMethod: 'Yape' as const,
  };

  assert.throws(
    () => completePosQuickSale({ cashierEmail: 'cashier@appmayda.test', draft, products }),
    /solo tiene 1/,
  );
});
