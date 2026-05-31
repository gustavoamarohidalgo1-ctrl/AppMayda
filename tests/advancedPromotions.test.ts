import assert from 'node:assert/strict';
import test from 'node:test';

import type { Product } from '../packages/shared/src/types/shop';
import type { PromotionSettings } from '../packages/shared/src/services/promotionService';
import { buildAdvancedPromotionReport } from '../packages/shared/src/utils/advancedPromotions';

const products: Product[] = [
  {
    active: true,
    categoryId: 'abarrotes',
    cost: 2,
    description: 'Galleta',
    id: 'prd-healthy',
    imageUrl: 'https://example.com/galleta.jpg',
    minStock: 4,
    name: 'Galleta',
    price: 10,
    stock: 30,
    storeId: 'main',
    unit: 'paquete',
  },
  {
    active: true,
    categoryId: 'abarrotes',
    cost: 9,
    description: 'Aceite',
    id: 'prd-tight',
    imageUrl: 'https://example.com/aceite.jpg',
    minStock: 4,
    name: 'Aceite',
    price: 10,
    stock: 30,
    storeId: 'sur',
    unit: 'botella',
  },
];

const promotions: PromotionSettings = {
  bannerText: 'Texto',
  bannerTitle: 'Promos',
  combos: [
    {
      active: true,
      id: 'combo-test',
      name: 'Combo test',
      price: 12,
      productIds: ['prd-healthy', 'prd-tight'],
    },
  ],
  coupon: {
    active: true,
    code: 'MAYDA5',
    discountAmount: 5,
    minAmount: 45,
  },
  featuredProductIds: ['prd-healthy'],
  inactiveCustomerPromotion: {
    active: true,
    minDaysInactive: 21,
  },
  offerProductIds: ['prd-healthy'],
  offerSchedule: {
    active: true,
    endDate: '',
    label: 'Campana vigente',
    startDate: '',
  },
  weeklyCampaigns: [
    { active: true, dayOfWeek: 3, id: 'weekly-frequent', segment: 'frecuente', title: 'Miercoles frecuentes' },
  ],
  whatsappTemplates: {
    alto_valor: 'Hola',
    frecuente: 'Hola',
    inactivo: 'Hola',
    nuevo: 'Hola',
  },
};

test('advanced promotion engine evaluates 2x1, volume, store and CRM rules with margin blocks', () => {
  const report = buildAdvancedPromotionReport({
    customerMarketingSummaries: [
      {
        campaignEligibleCount: 3,
        contactedCount: 1,
        customerCount: 5,
        label: 'Frecuentes',
        recoveredCount: 1,
        recoveryRate: 0.2,
        segment: 'frecuente',
        template: 'Hola',
      },
    ],
    minMarginRate: 0.22,
    now: new Date('2026-05-27T12:00:00.000Z'),
    products,
    promotions,
  });

  assert.equal(report.summary.crmSegmentRuleCount, 1);
  assert.equal(report.summary.storeScopedRuleCount, 2);
  assert.equal(report.summary.autoBlockedCount >= 1, true);
  assert.equal(report.summary.segmentCouponCount, 1);
  assert.equal(report.summary.weekdayRuleCount >= 1, true);
  assert.ok(report.summary.volumeDiscountCandidateCount >= 1);
  assert.ok(report.signals.some((signal) => signal.kind === 'two_for_one' && signal.status === 'blocked'));
  assert.ok(report.signals.some((signal) => signal.autoBlockReason || signal.maxStockToCommit >= 0));
  assert.ok(report.signals.some((signal) => signal.kind === 'crm_segment' && signal.status === 'ready'));
});
