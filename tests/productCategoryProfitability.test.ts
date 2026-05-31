import assert from 'node:assert/strict';
import test from 'node:test';

import type { AdminOrder, Category, Product, PurchaseEntry, StockMovement } from '../packages/shared/src/admin';
import type { PromotionSettings } from '../packages/shared/src/services/promotionService';
import { createOrderClaim } from '../packages/shared/src/utils/orderClaims';
import { buildProductCategoryProfitabilityReport } from '../packages/shared/src/utils/productCategoryProfitability';

const categories: Category[] = [
  { accent: '#0f766e', id: 'bebidas', name: 'Bebidas' },
  { accent: '#b45309', id: 'snacks', name: 'Snacks' },
];

const products: Product[] = [
  {
    active: true,
    categoryId: 'bebidas',
    cost: 4,
    description: 'Agua',
    id: 'prd-agua',
    imageUrl: 'https://example.com/agua.jpg',
    minStock: 5,
    name: 'Agua',
    price: 12,
    stock: 8,
    unit: 'botella',
  },
  {
    active: true,
    categoryId: 'snacks',
    cost: 8,
    description: 'Galleta',
    id: 'prd-galleta',
    imageUrl: 'https://example.com/galleta.jpg',
    minStock: 4,
    name: 'Galleta',
    price: 10,
    stock: 20,
    unit: 'paquete',
  },
  {
    active: true,
    categoryId: 'snacks',
    cost: 5,
    description: 'Lento',
    id: 'prd-lento',
    imageUrl: 'https://example.com/lento.jpg',
    name: 'Producto lento',
    price: 9,
    stock: 30,
    unit: 'und',
  },
];

const orders: AdminOrder[] = [
  {
    createdAt: '2026-05-27T10:00:00.000Z',
    customerAddress: 'Av. Lima',
    customerName: 'Maria',
    customerPhone: '900111222',
    deliveryMethod: 'delivery',
    discount: 4,
    id: 'MYD-PROD-PROFIT-1',
    items: [
      { price: 12, productId: 'prd-agua', productName: 'Agua', quantity: 5 },
      { price: 10, productId: 'prd-galleta', productName: 'Galleta', quantity: 2 },
    ],
    paymentMethod: 'Yape',
    paymentStatus: 'verified',
    status: 'delivered',
    subtotal: 80,
    total: 76,
  },
];

const purchases: PurchaseEntry[] = [
  {
    clientActionId: 'purchase-prd-galleta',
    createdAt: '2026-05-24T10:00:00.000Z',
    id: 'purchase-prd-galleta',
    previousUnitCost: 6,
    productId: 'prd-galleta',
    productName: 'Galleta',
    quantity: 20,
    receivedAt: '2026-05-24T10:00:00.000Z',
    status: 'received',
    supplierName: 'Proveedor Sur',
    unitCost: 8,
  },
];

const stockMovements: StockMovement[] = [
  {
    createdAt: '2026-05-26T10:00:00.000Z',
    id: 'stock-merma-galleta',
    nextStock: 18,
    previousStock: 20,
    productId: 'prd-galleta',
    productName: 'Galleta',
    quantity: -2,
    reason: 'Merma por rotura',
    type: 'adjustment',
  },
];

const promotions: PromotionSettings = {
  bannerText: '',
  bannerTitle: '',
  combos: [],
  coupon: { active: true, code: 'MAYDA5', discountAmount: 5, minAmount: 40 },
  featuredProductIds: ['prd-galleta'],
  inactiveCustomerPromotion: { active: false, minDaysInactive: 30 },
  offerProductIds: ['prd-galleta'],
  offerSchedule: { active: true, endDate: '', label: 'Promo', startDate: '' },
  weeklyCampaigns: [],
  whatsappTemplates: {
    alto_valor: '',
    frecuente: '',
    inactivo: '',
    nuevo: '',
  },
};

test('product category profitability crosses sales, costs, discounts, shrinkage and stock cash', () => {
  const claim = createOrderClaim({
    input: { id: 'claim-prod-profit', orderId: 'MYD-PROD-PROFIT-1', reason: 'damaged_product' },
    now: new Date('2026-05-28T12:00:00.000Z'),
    order: orders[0],
  });
  const report = buildProductCategoryProfitabilityReport({
    categories,
    claims: [claim],
    now: new Date('2026-05-28T12:00:00.000Z'),
    orders,
    products,
    promotions,
    purchases,
    stockMovements,
  });
  const agua = report.products.find((line) => line.productId === 'prd-agua');
  const galleta = report.products.find((line) => line.productId === 'prd-galleta');
  const slow = report.products.find((line) => line.productId === 'prd-lento');

  assert.equal(report.summary.productCount, 3);
  assert.equal(report.summary.categoryCount, 2);
  assert.equal(report.summary.totalRevenue > 0, true);
  assert.equal(report.summary.stockCashTiedAmount > 0, true);
  assert.equal(agua?.recommendation, 'push');
  assert.equal((galleta?.discountImpact ?? 0) > 0, true);
  assert.equal((galleta?.shrinkageImpact ?? 0) > 0, true);
  assert.equal(galleta?.purchaseCostTrend, 'up');
  assert.equal(slow?.recommendation, 'liquidate');
  assert.ok(report.categories.some((category) => category.categoryName === 'Snacks'));
});
