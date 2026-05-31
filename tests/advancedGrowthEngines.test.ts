import assert from 'node:assert/strict';
import test from 'node:test';

import type { Product } from '../packages/shared/src/types/shop';
import type { AdminListOrder } from '../packages/shared/src/utils/adminPerformance';
import { buildAdvancedInventoryReport } from '../packages/shared/src/utils/advancedInventory';
import { buildCustomerLoyaltyActionReport } from '../packages/shared/src/utils/customerLoyaltyEngine';
import { buildCustomerCrmInsights } from '../packages/shared/src/utils/customerCrm';
import { buildSmartPurchasePlan } from '../packages/shared/src/utils/purchaseIntelligence';

const product: Product = {
  active: true,
  categoryId: 'abarrotes',
  cost: 8,
  description: 'Arroz familiar',
  id: 'prd-arroz',
  imageUrl: 'https://example.com/arroz.jpg',
  minStock: 8,
  name: 'Arroz',
  price: 10,
  soldCount: 40,
  stock: 9,
  storeId: 'main',
  unit: 'bolsa',
};

type StoreScopedTestOrder = AdminListOrder & { storeId?: string };

const openOrder: StoreScopedTestOrder = {
  createdAt: '2026-05-24T10:00:00.000Z',
  customerAddress: 'Av. Lima',
  customerName: 'Cliente',
  customerPhone: '987654321',
  id: 'MYD-INV-1',
  items: [{ price: 10, productId: 'prd-arroz', productName: 'Arroz', quantity: 4 }],
  paymentMethod: 'Yape',
  paymentStatus: 'verified',
  status: 'confirmed',
  storeId: 'main',
  total: 40,
};

test('advanced inventory separates physical, reserved and available stock with kardex categories', () => {
  const report = buildAdvancedInventoryReport({
    now: new Date('2026-05-27T12:00:00.000Z'),
    orders: [openOrder],
    products: [product],
    purchases: [{ clientActionId: 'p1', createdAt: '2026-05-25T10:00:00.000Z', id: 'p1', productId: product.id, productName: product.name, quantity: 6, status: 'pending', storeId: 'main', supplierName: 'Proveedor', unitCost: 8 }],
    stockMovements: [
      {
        createdAt: '2026-05-26T10:00:00.000Z',
        id: 'm1',
        nextStock: 9,
        previousStock: 11,
        productId: product.id,
        productName: product.name,
        quantity: -2,
        reason: 'Merma por empaque roto',
        storeId: 'main',
        type: 'adjustment',
      },
    ],
  });

  assert.equal(report.summary.physicalStock, 9);
  assert.equal(report.summary.reservedStock, 4);
  assert.equal(report.summary.availableStock, 5);
  assert.equal(report.summary.wasteQuantity, 2);
  assert.equal(report.summary.predictedStockoutCount, 1);
  assert.equal(report.summary.criticalStockoutCount, 0);
  assert.equal(report.summary.recommendedPurchaseQuantity, 10);
  assert.equal(report.summary.supplierSuggestionCount, 1);
  assert.equal(report.lines[0].pendingPurchaseQuantity, 6);
  assert.equal(report.lines[0].predictedStockoutDays, 37);
  assert.equal(report.lines[0].recommendedPurchaseQuantity, 10);
  assert.equal(report.lines[0].recommendedSupplierName, 'Proveedor');
  assert.equal(report.lines[0].stockoutRisk, 'warning');
  assert.equal(report.lines[0].turnoverRate > 0, true);
  assert.equal(report.kardex.some((line) => line.category === 'reservation'), true);
});

test('smart purchase plan recommends replenishment and flags margin pressure', () => {
  const plan = buildSmartPurchasePlan({
    now: new Date('2026-05-27T12:00:00.000Z'),
    orders: [
      openOrder,
      {
        ...openOrder,
        createdAt: '2026-05-20T10:00:00.000Z',
        id: 'MYD-INV-2',
        items: [{ price: 10, productId: 'prd-arroz', productName: 'Arroz', quantity: 8 }],
        status: 'delivered',
        total: 80,
      },
    ],
    products: [product],
    purchases: [
      { clientActionId: 'p-old', createdAt: '2026-04-01T10:00:00.000Z', id: 'p-old', productId: product.id, productName: product.name, quantity: 10, receivedAt: '2026-04-01T10:00:00.000Z', status: 'received', storeId: 'main', supplierName: 'Proveedor A', unitCost: 7 },
      { clientActionId: 'p-new', createdAt: '2026-05-22T10:00:00.000Z', id: 'p-new', productId: product.id, productName: product.name, quantity: 10, receivedAt: '2026-05-22T10:00:00.000Z', status: 'received', storeId: 'main', supplierName: 'Proveedor B', unitCost: 8 },
    ],
  });

  assert.equal(plan.summary.suggestionCount >= 1, true);
  assert.equal(plan.lines[0].productId, product.id);
  assert.equal(plan.lines[0].costTrend, 'up');
  assert.equal(plan.lines[0].marginRisk, true);
});

test('customer loyalty action report creates coupons, recovery and reorder actions', () => {
  const insights = buildCustomerCrmInsights({
    now: new Date('2026-05-27T12:00:00.000Z'),
    orders: [
      {
        ...openOrder,
        createdAt: '2026-04-01T10:00:00.000Z',
        customerName: 'Cliente fiel',
        customerPhone: '999111222',
        id: 'MYD-CRM-1',
        status: 'delivered',
        total: 320,
      },
      {
        ...openOrder,
        createdAt: '2026-03-20T10:00:00.000Z',
        customerName: 'Cliente fiel',
        customerPhone: '999111222',
        id: 'MYD-CRM-2',
        status: 'delivered',
        total: 320,
      },
    ],
    profiles: {},
  });
  const report = buildCustomerLoyaltyActionReport(insights);

  assert.equal(report.summary.totalActions > 0, true);
  assert.equal(report.summary.couponActions > 0, true);
  assert.equal(report.summary.reorderActions > 0, true);
  assert.equal(report.segments.some((segment) => segment.segment === 'alto_valor' && segment.customerCount > 0), true);
});
