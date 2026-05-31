import assert from 'node:assert/strict';
import test from 'node:test';

import type { AdminOrder, Product } from '../packages/shared/src/admin';
import { buildDemandForecastReport } from '../packages/shared/src/utils/demandForecast';
import type { PromotionSettings } from '../packages/shared/src/services/promotionService';

const product: Product = {
  active: true,
  categoryId: 'bebidas',
  cost: 2,
  description: 'Agua helada',
  id: 'prd-agua',
  imageUrl: 'https://example.com/agua.jpg',
  minStock: 4,
  name: 'Agua',
  price: 5,
  soldCount: 30,
  stock: 0,
  unit: 'botella',
};

const order: AdminOrder = {
  createdAt: '2026-05-20T10:00:00.000Z',
  customerAddress: 'Av. Lima',
  customerName: 'Cliente',
  customerPhone: '987654321',
  deliveryMethod: 'delivery',
  id: 'MYD-FORECAST-1',
  items: [{ price: 5, productId: product.id, productName: product.name, quantity: 10 }],
  paymentMethod: 'Yape',
  paymentStatus: 'verified',
  status: 'delivered',
  total: 50,
};

const promotions: PromotionSettings = {
  bannerText: '',
  bannerTitle: '',
  combos: [],
  coupon: { active: true, code: 'MAYDA5', discountAmount: 5, minAmount: 40 },
  featuredProductIds: [],
  inactiveCustomerPromotion: { active: false, minDaysInactive: 21 },
  offerProductIds: [],
  offerSchedule: { active: true, endDate: '', label: 'Campana vigente', startDate: '' },
  weeklyCampaigns: [{ active: true, dayOfWeek: 4, id: 'weekly-1', segment: 'frecuente', title: 'Jueves frecuentes' }],
  whatsappTemplates: {
    alto_valor: '',
    frecuente: '',
    inactivo: '',
    nuevo: '',
  },
};

test('demand forecast combines calendar, campaigns, fortnight and manual weather signals', () => {
  const report = buildDemandForecastReport({
    calendarEvents: [
      { dateKey: '2026-05-28', demandMultiplier: 1.3, kind: 'holiday', label: 'Feriado manual' },
    ],
    forecastDays: 3,
    now: new Date('2026-05-28T12:00:00.000Z'),
    orders: [order],
    products: [product],
    promotions,
    weather: 'calor',
  });

  assert.equal(report.summary.forecastDays, 3);
  assert.equal(report.summary.criticalStockoutCount >= 1, true);
  assert.equal(report.summary.recommendedPurchaseQuantity > 0, true);
  assert.equal(report.lines.some((line) => line.factors.includes('Feriado manual')), true);
  assert.equal(report.lines.some((line) => line.factors.includes('clima calor')), true);
  assert.match(report.summary.staffingHint, /Refuerzo|Dotacion/);
});
