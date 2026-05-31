import assert from 'node:assert/strict';
import test from 'node:test';

import type { AdminOrder, CustomerCrmInsight, OrderClaim, Product } from '../packages/shared/src/admin';
import type { PromotionSettings } from '../packages/shared/src/services/promotionService';
import { buildPromotionExperimentReport } from '../packages/shared/src/utils/promotionExperimentation';

const products: Product[] = [
  {
    active: true,
    categoryId: 'bebidas',
    cost: 3,
    description: 'Jugo',
    id: 'prd-jugo',
    imageUrl: 'https://example.com/jugo.jpg',
    minStock: 4,
    name: 'Jugo',
    price: 10,
    stock: 20,
    storeId: 'central',
    unit: 'botella',
  },
  {
    active: true,
    categoryId: 'snacks',
    cost: 5,
    description: 'Snack',
    id: 'prd-snack',
    imageUrl: 'https://example.com/snack.jpg',
    minStock: 6,
    name: 'Snack',
    price: 9,
    stock: 2,
    storeId: 'central',
    unit: 'bolsa',
  },
];

const createOrder = (id: string, phone: string, productId: string, price: number, quantity = 1): AdminOrder => ({
  createdAt: `2026-05-2${id.slice(-1)}T10:00:00.000Z`,
  customerAddress: 'Av. Lima',
  customerName: `Cliente ${phone}`,
  customerPhone: phone,
  deliveryMethod: 'delivery',
  id,
  items: [{ price, productId, productName: products.find((product) => product.id === productId)?.name ?? productId, quantity }],
  paymentMethod: 'Yape',
  paymentStatus: 'verified',
  status: 'delivered',
  storeId: 'central',
  total: price * quantity,
});

const orders: AdminOrder[] = [
  createOrder('MYD-AB-1', '900111111', 'prd-jugo', 10, 2),
  createOrder('MYD-AB-2', '900111111', 'prd-jugo', 10, 1),
  createOrder('MYD-AB-3', '900222222', 'prd-snack', 9, 1),
  createOrder('MYD-AB-4', '900333333', 'prd-jugo', 12, 1),
];

const promotions: PromotionSettings = {
  bannerText: '',
  bannerTitle: '',
  combos: [{ active: true, id: 'combo-ab', name: 'Combo AB', price: 18, productIds: ['prd-jugo', 'prd-snack'] }],
  coupon: { active: true, code: 'ABTEST', discountAmount: 2, minAmount: 20 },
  featuredProductIds: ['prd-jugo'],
  inactiveCustomerPromotion: { active: false, minDaysInactive: 21 },
  offerProductIds: ['prd-jugo', 'prd-snack'],
  offerSchedule: { active: true, endDate: '', label: 'Promo AB', startDate: '' },
  weeklyCampaigns: [],
  whatsappTemplates: {
    alto_valor: '',
    frecuente: '',
    inactivo: '',
    nuevo: '',
  },
};

const customerInsights: Array<CustomerCrmInsight<AdminOrder>> = [
  {
    address: 'Av. Lima',
    averageDaysBetweenOrders: 3,
    campaignEligible: true,
    campaignReason: 'Frecuente',
    daysSinceLastContact: null,
    daysSinceLastOrder: 2,
    favoriteProducts: [{ name: 'Jugo', quantity: 3 }],
    firstOrderAt: orders[0].createdAt,
    frequencyLabel: 'Frecuente',
    lastOrderAt: orders[1].createdAt,
    loyalty: {
      benefits: [],
      level: 'plata',
      nextRewardAmount: 120,
      points: 90,
      referralCode: 'REF900111111',
    },
    name: 'Cliente frecuente',
    orderCount: 2,
    orders: orders.slice(0, 2),
    phone: '900111111',
    reminderLabel: 'Activo',
    segment: 'frecuente',
    tags: ['frecuente'],
    totalSpent: 30,
  },
  {
    address: 'Av. Sur',
    averageDaysBetweenOrders: null,
    campaignEligible: true,
    campaignReason: 'Nuevo',
    daysSinceLastContact: null,
    daysSinceLastOrder: 1,
    favoriteProducts: [{ name: 'Snack', quantity: 1 }],
    firstOrderAt: orders[2].createdAt,
    frequencyLabel: 'Nuevo',
    lastOrderAt: orders[2].createdAt,
    loyalty: {
      benefits: [],
      level: 'nuevo',
      nextRewardAmount: 291,
      points: 9,
      referralCode: 'REF900222222',
    },
    name: 'Cliente nuevo',
    orderCount: 1,
    orders: [orders[2]],
    phone: '900222222',
    reminderLabel: 'Activo',
    segment: 'nuevo',
    tags: ['nuevo'],
    totalSpent: 9,
  },
];

const claims: OrderClaim[] = [
  {
    createdAt: '2026-05-25T12:00:00.000Z',
    customerName: 'Cliente nuevo',
    customerPhone: '900222222',
    id: 'claim-ab-1',
    impact: { cash: 'cash_review', customer: 'customer_follow_up', stock: 'stock_review', summary: 'Revisar stock' },
    orderId: 'MYD-AB-3',
    reason: 'missing_item',
    status: 'open',
    total: 9,
    updatedAt: '2026-05-25T12:00:00.000Z',
  },
];

test('promotion experimentation compares test and control by product, segment and store', () => {
  const report = buildPromotionExperimentReport({
    claims,
    customerInsights,
    minMarginRate: 0.3,
    now: new Date('2026-05-28T12:00:00.000Z'),
    orders,
    products,
    promotions,
  });

  assert.equal(report.summary.experimentCount >= 3, true);
  assert.equal(report.summary.testOrderCount + report.summary.controlOrderCount > 0, true);
  assert.equal(report.summary.stockoutCount >= 1, true);
  assert.ok(report.lines.some((line) => line.scope === 'product'));
  assert.ok(report.lines.some((line) => line.scope === 'segment'));
  assert.ok(report.lines.some((line) => line.scope === 'store'));
  assert.ok(report.lines.some((line) => typeof line.marginDelta === 'number' && typeof line.repurchaseDelta === 'number'));
  assert.ok(report.lines.some((line) => line.recommendation.includes('margen') || line.recommendation.includes('control')));
});
