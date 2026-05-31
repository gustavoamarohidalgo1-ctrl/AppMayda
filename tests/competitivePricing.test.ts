import assert from 'node:assert/strict';
import test from 'node:test';

import type { AdminOrder, Product } from '../packages/shared/src/admin';
import { buildCompetitivePricingReport } from '../packages/shared/src/utils/competitivePricing';

const products: Product[] = [
  {
    active: true,
    categoryId: 'bebidas',
    cost: 5,
    description: 'Agua',
    id: 'prd-agua',
    imageUrl: 'https://example.com/agua.jpg',
    minStock: 4,
    name: 'Agua',
    price: 10,
    soldCount: 20,
    stock: 30,
    unit: 'botella',
  },
  {
    active: true,
    categoryId: 'abarrotes',
    cost: 9,
    description: 'Aceite',
    id: 'prd-aceite',
    imageUrl: 'https://example.com/aceite.jpg',
    minStock: 4,
    name: 'Aceite',
    price: 10,
    stock: 10,
    unit: 'botella',
  },
  {
    active: true,
    categoryId: 'snacks',
    cost: 3,
    description: 'Galleta',
    id: 'prd-galleta',
    imageUrl: 'https://example.com/galleta.jpg',
    minStock: 4,
    name: 'Galleta',
    oldPrice: 10,
    price: 8,
    soldCount: 12,
    stock: 18,
    unit: 'paquete',
  },
];

const order: AdminOrder = {
  createdAt: '2026-05-24T10:00:00.000Z',
  customerAddress: 'Av. Lima',
  customerName: 'Cliente',
  customerPhone: '900123456',
  deliveryMethod: 'delivery',
  id: 'MYD-COMP-1',
  items: [{ price: 10, productId: 'prd-agua', productName: 'Agua', quantity: 3 }],
  paymentMethod: 'Plin',
  paymentStatus: 'verified',
  status: 'delivered',
  total: 30,
};

test('competitive pricing suggests lower, raise or pause actions with margin floor', () => {
  const report = buildCompetitivePricingReport({
    minMarginRate: 0.22,
    now: new Date('2026-05-28T12:00:00.000Z'),
    observations: [
      { competitorName: 'Competidor A', observedAt: '2026-05-27', price: 8, productId: 'prd-agua' },
      { competitorName: 'Competidor B', observedAt: '2026-05-27', price: 9, productId: 'prd-agua' },
      { competitorName: 'Competidor A', observedAt: '2026-05-27', price: 11, productId: 'prd-aceite' },
    ],
    orders: [order],
    products,
  });

  const waterLine = report.lines.find((line) => line.productId === 'prd-agua');
  const oilLine = report.lines.find((line) => line.productId === 'prd-aceite');
  const cookieLine = report.lines.find((line) => line.productId === 'prd-galleta');

  assert.equal(waterLine?.action, 'lower');
  assert.equal(oilLine?.action, 'pause_promo');
  assert.equal(cookieLine?.observationSource, 'reference_price');
  assert.equal(report.summary.lowerCount, 1);
  assert.equal(report.summary.pausePromoCount, 1);
  assert.equal(report.summary.productCount, 3);
  assert.ok(report.summary.averagePriceGapRate !== 0);
});
