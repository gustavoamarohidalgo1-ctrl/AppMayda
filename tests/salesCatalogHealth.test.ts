import assert from 'node:assert/strict';
import test from 'node:test';

import type { AdminOrder, Category, Product } from '../packages/shared/src/admin';
import type { PromotionSettings } from '../packages/shared/src/services/promotionService';
import { buildCatalogQualityReport } from '../packages/shared/src/utils/catalogQuality';
import { buildPricingGuardReport } from '../packages/shared/src/utils/pricingMargin';
import { buildSalesCatalogHealthReport } from '../packages/shared/src/utils/salesCatalogHealth';

const categories: Category[] = [
  { accent: '#0f766e', id: 'bebidas', name: 'Bebidas' },
  { accent: '#b45309', id: 'snacks', name: 'Snacks' },
];

const products: Product[] = [
  {
    active: true,
    categoryId: 'bebidas',
    cost: 3,
    description: 'Agua mineral',
    id: 'prd-sin-stock',
    imageUrl: 'https://example.com/agua.jpg',
    minStock: 5,
    name: 'Agua',
    price: 10,
    stock: 0,
    unit: 'botella',
  },
  {
    active: false,
    categoryId: 'bebidas',
    cost: 4,
    description: 'Jugo de fruta',
    id: 'prd-oculto',
    imageUrl: 'https://example.com/jugo.jpg',
    name: 'Jugo',
    price: 12,
    soldCount: 8,
    stock: 20,
    unit: 'botella',
  },
  {
    active: true,
    categoryId: 'snacks',
    cost: 2,
    description: 'x',
    id: 'prd-margen-foto',
    imageUrl: 'nota-url',
    name: 'galleta',
    price: 12,
    stock: 15,
    unit: 'paquete',
  },
  {
    active: true,
    categoryId: 'snacks',
    cost: 5,
    description: 'Producto lento',
    id: 'prd-lento',
    imageUrl: 'https://example.com/lento.jpg',
    name: 'Snack lento',
    price: 9,
    stock: 30,
    unit: 'caja',
  },
];

const orders: AdminOrder[] = [
  {
    createdAt: '2026-05-28T10:00:00.000Z',
    customerAddress: 'Av. Lima',
    customerName: 'Cliente',
    customerPhone: '900111111',
    deliveryMethod: 'delivery',
    id: 'MYD-SALES-1',
    items: [{ price: 12, productId: 'prd-oculto', productName: 'Jugo', quantity: 4 }],
    paymentMethod: 'Yape',
    paymentStatus: 'verified',
    status: 'delivered',
    total: 48,
  },
];

const promotions: PromotionSettings = {
  bannerText: '',
  bannerTitle: '',
  combos: [{ active: true, id: 'combo-bad', name: 'Combo sin stock', price: 18, productIds: ['prd-sin-stock', 'prd-margen-foto'] }],
  coupon: { active: false, code: '', discountAmount: 0, minAmount: 0 },
  featuredProductIds: ['prd-sin-stock'],
  inactiveCustomerPromotion: { active: false, minDaysInactive: 21 },
  offerProductIds: ['prd-sin-stock'],
  offerSchedule: { active: false, endDate: '', label: '', startDate: '' },
  weeklyCampaigns: [],
  whatsappTemplates: {
    alto_valor: '',
    frecuente: '',
    inactivo: '',
    nuevo: '',
  },
};

test('sales catalog health scores sellability, stock, hidden demand, promos and cash tied', () => {
  const catalogQualityReport = buildCatalogQualityReport({
    categories,
    orders,
    products,
    purchases: [],
  });
  const pricingGuardReport = buildPricingGuardReport(products, { minMarginRate: 0.22 });
  const report = buildSalesCatalogHealthReport({
    catalogQualityReport,
    categories,
    now: new Date('2026-05-28T12:00:00.000Z'),
    orders,
    pricingGuardReport,
    products,
    promotions,
  });

  assert.equal(report.summary.noStockCount, 1);
  assert.equal(report.summary.hiddenDemandCount, 1);
  assert.equal(report.summary.presentationIssueCount >= 1, true);
  assert.equal(report.summary.promoRiskCount >= 1, true);
  assert.equal(report.summary.comboRiskCount, 1);
  assert.equal(report.summary.cashTiedAmount >= 50, true);
  assert.equal(report.summary.sellableScore < 100, true);
  assert.ok(report.lines.some((line) => line.issueType === 'high_margin_bad_presentation'));
  assert.ok(report.lines.every((line) => line.recommendation.length > 0));
});
