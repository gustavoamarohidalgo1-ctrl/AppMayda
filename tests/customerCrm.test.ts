import assert from 'node:assert/strict';
import test from 'node:test';

import type { AdminListOrder } from '../packages/shared/src/utils/adminPerformance';
import {
  buildCustomerBirthdayMessage,
  buildCustomerCampaignMessage,
  buildCustomerCrmInsights,
  buildCustomerCrmStats,
  buildCustomerReferralMessage,
  buildCustomerMarketingSummaries,
  buildWeeklyMarketingCalendar,
  normalizeCustomerCrmText,
} from '../packages/shared/src/utils/customerCrm';

const baseOrder: AdminListOrder = {
  createdAt: '2026-05-01T10:00:00.000Z',
  customerAddress: 'Av. Siempre Viva',
  customerName: 'Maria Lopez',
  customerPhone: '987 654 321',
  id: 'MYD-CRM-1',
  items: [{ price: 40, productId: 'prd-arroz', productName: 'Arroz Familiar', quantity: 1 }],
  paymentMethod: 'Yape',
  paymentStatus: 'verified',
  status: 'delivered',
  total: 40,
};

test('customer CRM builds full history, frequency, automatic tags and reminders', () => {
  const insights = buildCustomerCrmInsights({
    now: new Date('2026-05-25T12:00:00.000Z'),
    orders: [
      baseOrder,
      {
        ...baseOrder,
        createdAt: '2026-05-08T10:00:00.000Z',
        id: 'MYD-CRM-2',
        total: 150,
      },
      {
        ...baseOrder,
        createdAt: '2026-05-15T10:00:00.000Z',
        id: 'MYD-CRM-3',
        total: 150,
      },
      {
        ...baseOrder,
        createdAt: '2026-04-01T10:00:00.000Z',
        customerName: 'Pedro Ramos',
        customerPhone: '999111222',
        id: 'MYD-CRM-4',
        total: 20,
      },
    ],
    profiles: {
      '987654321': {
        birthDate: '1990-05-30',
        displayName: 'Maria preferente',
        note: 'Prefiere delivery por la tarde',
        phone: '987654321',
        updatedAt: '2026-05-20T10:00:00.000Z',
      },
    },
  });
  const maria = insights.find((customer) => customer.phone === '987654321');
  const pedro = insights.find((customer) => customer.phone === '999111222');
  const stats = buildCustomerCrmStats(insights);

  assert.equal(maria?.name, 'Maria preferente');
  assert.equal(maria?.orders.length, 3);
  assert.equal(maria?.totalSpent, 340);
  assert.equal(maria?.frequencyLabel, 'Compra semanal');
  assert.deepEqual(maria?.tags, ['frecuente', 'alto_valor']);
  assert.equal(maria?.loyalty.points, 340);
  assert.equal(maria?.loyalty.automaticCoupon?.code, 'FIEL10');
  assert.equal(maria?.loyalty.birthdayPromotion?.code, 'CUMPLE4321');
  assert.equal(maria?.loyalty.referralCode, 'REF4321');
  assert.equal(pedro?.segment, 'inactivo');
  assert.equal(pedro?.campaignEligible, true);
  assert.equal(stats.highValueCustomers, 1);
  assert.equal(stats.inactiveCustomers, 1);
  assert.equal(stats.loyaltyCoupons, 1);
  assert.equal(stats.activeBirthdayPromotions, 1);
  assert.equal(stats.referralCandidates, 1);
});

test('customer CRM search text and campaign messages are accent-safe and product-aware', () => {
  const message = buildCustomerCampaignMessage({
    businessName: 'Mayda',
    customer: {
      daysSinceLastOrder: 3,
      favoriteProducts: [{ name: 'Azucar rubia', quantity: 4 }],
      name: 'Maria',
      segment: 'frecuente',
      tags: ['frecuente'],
    },
  });

  assert.equal(normalizeCustomerCrmText('María López'), 'maria lopez');
  assert.match(message, /Azucar rubia/);
});

test('loyalty messages include birthday coupons and referral codes', () => {
  const [maria] = buildCustomerCrmInsights({
    now: new Date('2026-05-25T12:00:00.000Z'),
    orders: [
      {
        ...baseOrder,
        total: 320,
      },
    ],
    profiles: {
      '987654321': {
        birthDate: '1990-05-30',
        displayName: 'Maria',
        phone: '987654321',
        updatedAt: '2026-05-20T10:00:00.000Z',
      },
    },
  });

  assert.match(buildCustomerBirthdayMessage({ businessName: 'Mayda', customer: maria }), /CUMPLE4321/);
  assert.match(buildCustomerReferralMessage({ businessName: 'Mayda', customer: maria }), /REF4321/);
});

test('marketing campaigns summarize recovered customers and weekly segment targets', () => {
  const insights = buildCustomerCrmInsights({
    now: new Date('2026-05-25T12:00:00.000Z'),
    orders: [
      {
        ...baseOrder,
        createdAt: '2026-05-23T10:00:00.000Z',
        id: 'MYD-CRM-RECOVERED',
        total: 80,
      },
      {
        ...baseOrder,
        createdAt: '2026-04-10T10:00:00.000Z',
        customerName: 'Pedro Ramos',
        customerPhone: '999111222',
        id: 'MYD-CRM-INACTIVE',
        total: 35,
      },
    ],
    profiles: {
      '987654321': {
        lastContactedAt: '2026-05-20T10:00:00.000Z',
        phone: '987654321',
        updatedAt: '2026-05-20T10:00:00.000Z',
      },
    },
  });
  const settings = {
    coupon: { active: true, code: 'MAYDA5', discountAmount: 5, minAmount: 45 },
    inactiveCustomerPromotion: { active: true, minDaysInactive: 21 },
    weeklyCampaigns: [
      { active: true, dayOfWeek: 1, id: 'inactive', segment: 'inactivo' as const, title: 'Volver a comprar' },
    ],
    whatsappTemplates: {
      inactivo: 'Hola {nombre}, vuelve a {negocio}{cuponTexto}',
    },
  };
  const summaries = buildCustomerMarketingSummaries({ customers: insights, settings });
  const calendar = buildWeeklyMarketingCalendar({ customers: insights, settings });
  const inactiveCustomer = insights.find((customer) => customer.segment === 'inactivo');
  const message = buildCustomerCampaignMessage({
    businessName: 'Mayda',
    customer: inactiveCustomer,
    settings,
  });

  assert.equal(summaries.find((summary) => summary.segment === 'nuevo')?.recoveredCount, 1);
  assert.equal(calendar[0].targetCount, 1);
  assert.match(message, /MAYDA5/);
});
