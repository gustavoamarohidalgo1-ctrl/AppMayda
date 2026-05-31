import assert from 'node:assert/strict';
import test from 'node:test';

import type { Product } from '../packages/shared/src/types/shop';
import {
  buildPricingGuardReport,
  evaluateComboMarginGuard,
  evaluateProductPricing,
  evaluatePromotionMarginGuard,
} from '../packages/shared/src/utils/pricingMargin';
import type { PromotionSettings } from '../packages/shared/src/services/promotionService';

const product: Product = {
  active: true,
  categoryId: 'abarrotes',
  cost: 8,
  description: 'Arroz familiar',
  id: 'prd-arroz',
  imageUrl: 'https://example.com/arroz.jpg',
  name: 'Arroz',
  price: 10,
  stock: 12,
  unit: 'bolsa',
};

test('pricing engine blocks products below minimum margin and suggests a price', () => {
  const signal = evaluateProductPricing(product, { minMarginRate: 0.3 });

  assert.equal(signal.status, 'blocked');
  assert.equal(signal.minAllowedPrice, 11.43);
  assert.equal(signal.suggestedPrice, 12.9);
  assert.match(signal.reasons[0], /Margen menor/);
});

test('pricing guard report summarizes blocked, review and missing cost lines', () => {
  const report = buildPricingGuardReport([
    product,
    { ...product, cost: 6, id: 'prd-ok', name: 'Aceite', price: 12 },
    { ...product, cost: undefined, id: 'prd-missing', name: 'Producto sin costo', price: 12 },
  ], { minMarginRate: 0.3 });

  assert.equal(report.summary.totalProducts, 3);
  assert.equal(report.summary.blockedCount, 1);
  assert.equal(report.summary.missingCostCount, 1);
  assert.equal(report.lines[0].productId, product.id);
});

test('pricing guard uses purchase history for supplier trend and loss risk', () => {
  const report = buildPricingGuardReport([
    { ...product, cost: undefined, price: 9 },
  ], {
    minMarginRate: 0.25,
    purchases: [
      {
        clientActionId: 'purchase-old',
        createdAt: '2026-05-20T10:00:00.000Z',
        id: 'purchase-old',
        previousUnitCost: 6,
        productId: product.id,
        productName: product.name,
        quantity: 5,
        receivedAt: '2026-05-20T10:00:00.000Z',
        status: 'received',
        supplierName: 'Proveedor A',
        unitCost: 6,
      },
      {
        clientActionId: 'purchase-new',
        createdAt: '2026-05-27T10:00:00.000Z',
        id: 'purchase-new',
        previousUnitCost: 6,
        productId: product.id,
        productName: product.name,
        quantity: 5,
        receivedAt: '2026-05-27T10:00:00.000Z',
        status: 'received',
        supplierName: 'Proveedor B',
        unitCost: 9,
      },
    ],
  });

  assert.equal(report.lines[0].costTrend, 'up');
  assert.equal(report.lines[0].historicalCost, 9);
  assert.equal(report.lines[0].lastSupplierName, 'Proveedor B');
  assert.equal(report.lines[0].sellAtLossRisk, true);
  assert.equal(report.summary.supplierCostUpCount, 1);
  assert.equal(report.summary.historicalCostCoverageCount, 1);
});

test('promotion guard blocks combos that would sell below cost or minimum margin', () => {
  const combo = {
    active: true,
    id: 'combo-low',
    name: 'Combo bajo margen',
    price: 17,
    productIds: ['prd-arroz', 'prd-azucar'],
  };
  const products = [
    product,
    { ...product, cost: 8, id: 'prd-azucar', name: 'Azucar', price: 12 },
  ];
  const guard = evaluateComboMarginGuard(combo, products, { minMarginRate: 0.25 });

  assert.equal(guard.status, 'blocked');
  assert.equal(guard.minAllowedPrice, 21.33);
});

test('promotion guard reports risky offer products and coupon pressure', () => {
  const settings: PromotionSettings = {
    bannerText: '',
    bannerTitle: '',
    combos: [],
    coupon: { active: true, code: 'MAYDA8', discountAmount: 8, minAmount: 30 },
    featuredProductIds: [],
    inactiveCustomerPromotion: { active: false, minDaysInactive: 30 },
    offerProductIds: [product.id],
    offerSchedule: { active: true, endDate: '', label: 'Semana', startDate: '' },
    weeklyCampaigns: [],
    whatsappTemplates: {
      alto_valor: '',
      frecuente: '',
      inactivo: '',
      nuevo: '',
    },
  };
  const report = evaluatePromotionMarginGuard(settings, [product], { minMarginRate: 0.3 });

  assert.equal(report.blocksPromotionChanges, true);
  assert.equal(report.summary.blockedCount >= 1, true);
  assert.equal(report.lines.some((line) => line.type === 'offer_product'), true);
});
