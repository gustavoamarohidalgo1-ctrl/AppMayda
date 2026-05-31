import assert from 'node:assert/strict';
import test from 'node:test';

import type { AdminOrder, DemandForecastReport } from '../packages/shared/src/admin';
import { buildStaffPlanningReport } from '../packages/shared/src/utils/staffPlanning';

const createOrder = (id: string, createdAt: string): AdminOrder => ({
  createdAt,
  customerAddress: 'Av. Lima',
  customerName: `Cliente ${id}`,
  customerPhone: '987654321',
  deliveryMethod: 'delivery',
  id,
  items: [{ price: 10, productId: 'prd-staff', productName: 'Producto Staff', quantity: 1 }],
  paymentMethod: 'Yape',
  paymentStatus: 'verified',
  status: 'delivered',
  total: 10,
});

const demandForecastReport: DemandForecastReport = {
  generatedAt: '2026-05-28T12:00:00.000Z',
  lines: [
    {
      dateKey: '2026-05-28',
      dayLabel: 'Jue',
      dayOfWeek: 4,
      expectedDemand: 22,
      factors: ['campana semanal'],
      productId: 'prd-staff',
      productName: 'Producto Staff',
      recommendedPurchaseQuantity: 12,
      risk: 'warning',
      stockAfterDemand: 3,
    },
  ],
  summary: {
    criticalStockoutCount: 0,
    forecastDays: 7,
    peakDateKey: '2026-05-28',
    peakDemand: 22,
    recommendedPurchaseQuantity: 12,
    staffingHint: 'Refuerzo fuerte Jue 28',
    warningCount: 1,
  },
};

test('staff planning suggests people by demand slot and role', () => {
  const report = buildStaffPlanningReport({
    demandForecastReport,
    forecastDays: 7,
    now: new Date('2026-05-28T12:00:00.000Z'),
    orders: [
      createOrder('MYD-STAFF-1', '2026-05-27T12:30:00.000Z'),
      createOrder('MYD-STAFF-2', '2026-05-27T13:30:00.000Z'),
      createOrder('MYD-STAFF-3', '2026-05-27T17:30:00.000Z'),
      createOrder('MYD-STAFF-4', '2026-05-27T18:30:00.000Z'),
    ],
  });

  assert.equal(report.slots.length, 4);
  assert.equal(report.summary.peakExpectedOrders > 0, true);
  assert.equal(report.summary.peakStaffCount >= 4, true);
  assert.equal(report.summary.totalPreparerHours >= 16, true);
  assert.equal(report.slots.some((slot) => slot.cashierCount >= 1 && slot.courierCount >= 1), true);
});
