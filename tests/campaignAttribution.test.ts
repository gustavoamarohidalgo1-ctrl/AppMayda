import assert from 'node:assert/strict';
import test from 'node:test';

import type { AdminOrder, AuditEvent, Product } from '../packages/shared/src/admin';
import type { PromotionSettings } from '../packages/shared/src/services/promotionService';
import { buildCampaignAttributionReport } from '../packages/shared/src/utils/campaignAttribution';
import { buildCustomerCrmInsights } from '../packages/shared/src/utils/customerCrm';
import { createOrderClaim } from '../packages/shared/src/utils/orderClaims';

const products: Product[] = [
  {
    active: true,
    categoryId: 'bebidas',
    cost: 4,
    description: 'Agua',
    id: 'prd-agua',
    imageUrl: 'https://example.com/agua.jpg',
    name: 'Agua',
    price: 10,
    stock: 20,
    unit: 'botella',
  },
  {
    active: true,
    categoryId: 'snacks',
    cost: 8,
    description: 'Snack',
    id: 'prd-snack',
    imageUrl: 'https://example.com/snack.jpg',
    name: 'Snack',
    price: 12,
    stock: 20,
    unit: 'paquete',
  },
];

const orders: AdminOrder[] = [
  {
    createdAt: '2026-05-26T10:00:00.000Z',
    customerAddress: 'Av. Lima',
    customerName: 'Maria',
    customerPhone: '900111222',
    deliveryMethod: 'delivery',
    discount: 5,
    id: 'MYD-CAMPAIGN-1',
    items: [{ price: 10, productId: 'prd-agua', productName: 'Agua', quantity: 4 }],
    paymentMethod: 'Yape',
    paymentStatus: 'verified',
    status: 'delivered',
    subtotal: 40,
    total: 35,
  },
  {
    createdAt: '2026-05-27T10:00:00.000Z',
    customerAddress: 'Av. Lima',
    customerName: 'Maria',
    customerPhone: '900111222',
    deliveryMethod: 'delivery',
    discount: 5,
    id: 'MYD-CAMPAIGN-2',
    items: [{ price: 10, productId: 'prd-agua', productName: 'Agua', quantity: 3 }],
    paymentMethod: 'Yape',
    paymentStatus: 'verified',
    status: 'delivered',
    subtotal: 30,
    total: 25,
  },
  {
    createdAt: '2026-05-28T10:00:00.000Z',
    customerAddress: 'Av. Sur',
    customerName: 'Luis',
    customerPhone: '999888777',
    deliveryMethod: 'delivery',
    discount: 0,
    id: 'MYD-CAMPAIGN-3',
    items: [{ price: 12, productId: 'prd-snack', productName: 'Snack', quantity: 1 }],
    paymentMethod: 'Yape',
    paymentStatus: 'verified',
    status: 'delivered',
    subtotal: 12,
    total: 12,
  },
];

const promotions: PromotionSettings = {
  bannerText: '',
  bannerTitle: '',
  combos: [{ active: true, id: 'combo-agua', name: 'Combo agua', price: 18, productIds: ['prd-agua', 'prd-snack'] }],
  coupon: { active: true, code: 'MAYDA5', discountAmount: 5, minAmount: 30 },
  featuredProductIds: ['prd-snack'],
  inactiveCustomerPromotion: { active: false, minDaysInactive: 30 },
  offerProductIds: ['prd-agua'],
  offerSchedule: { active: true, endDate: '', label: 'Campana', startDate: '' },
  weeklyCampaigns: [{ active: true, dayOfWeek: 4, id: 'weekly-new', segment: 'nuevo', title: 'Nuevos' }],
  whatsappTemplates: {
    alto_valor: '',
    frecuente: '',
    inactivo: '',
    nuevo: '',
  },
};

const auditEvents: AuditEvent[] = [
  {
    action: 'customer_campaign_opened',
    actorEmail: 'owner@appmayda.test',
    createdAt: '2026-05-26T09:00:00.000Z',
    detail: 'Campana WhatsApp con cupon',
    deviceId: 'dev',
    entityId: '900111222',
    entityType: 'report',
    id: 'audit-1',
    riskLevel: 'normal',
  },
  {
    action: 'marketing_segment_campaign_opened',
    actorEmail: 'owner@appmayda.test',
    createdAt: '2026-05-26T09:05:00.000Z',
    detail: 'WhatsApp Nuevos',
    deviceId: 'dev',
    entityId: 'nuevo',
    entityType: 'promotion',
    id: 'audit-2',
    riskLevel: 'normal',
  },
];

test('campaign attribution measures WhatsApp messages revenue margin repurchase and claims', () => {
  const customerInsights = buildCustomerCrmInsights({
    now: new Date('2026-05-28T12:00:00.000Z'),
    orders,
    profiles: {},
  });
  const claim = createOrderClaim({
    input: { id: 'claim-campaign', orderId: 'MYD-CAMPAIGN-3', reason: 'wrong_product' },
    now: new Date('2026-05-28T12:00:00.000Z'),
    order: orders[2],
  });
  const report = buildCampaignAttributionReport({
    auditEvents,
    claims: [claim],
    customerInsights,
    now: new Date('2026-05-28T12:00:00.000Z'),
    orders,
    products,
    promotions,
  });
  const coupon = report.lines.find((line) => line.scope === 'coupon');
  const segment = report.lines.find((line) => line.scope === 'segment_whatsapp' && line.label.includes('Nuevo'));

  assert.equal(report.summary.orderCount > 0, true);
  assert.equal(report.summary.attributedRevenue > 0, true);
  assert.equal(report.summary.messageCount >= 2, true);
  assert.equal(coupon?.orderCount, 2);
  assert.equal(coupon?.repurchaseCount, 1);
  assert.equal(coupon?.status, 'scale');
  assert.equal((segment?.messageCount ?? 0) >= 1, true);
  assert.equal(report.lines.some((line) => line.claimCount > 0), true);
});
