import assert from 'node:assert/strict';
import test from 'node:test';

import {
  calculateCashCloseDraft,
  closeCashShift,
  createBusinessDateKey,
  createCashShift,
  getCashClosureForOrder,
  isCashDifferenceReasonRequired,
  isOrderLockedByCashClosure,
} from '../packages/shared/src/utils/cashClose';
import { calculateSuggestedPurchaseQuantity } from '../packages/shared/src/utils/inventoryPlanning';

test('cash close draft totals expected, counted and difference', () => {
  const draft = calculateCashCloseDraft([
    { countedTotal: 98, expectedTotal: 100, method: 'Efectivo' },
    { countedTotal: 50, expectedTotal: 45, method: 'Yape' },
    { countedTotal: 20, expectedTotal: 20, method: 'Plin' },
  ]);

  assert.equal(draft.expectedTotal, 165);
  assert.equal(draft.countedTotal, 168);
  assert.equal(draft.difference, 3);
  assert.equal(draft.payments[0].difference, -2);
});

test('business date key is stable for local close day', () => {
  assert.equal(createBusinessDateKey(new Date('2026-05-21T15:30:00')), '2026-05-21');
});

test('cash shifts require difference reasons and lock closed orders', () => {
  const shift = createCashShift({
    businessDate: '2026-05-22',
    openedAt: '2026-05-22T08:00:00.000Z',
    openedBy: 'owner@appmayda.test',
    openingNote: 'Apertura local',
  });
  const closure = {
    businessDate: '2026-05-22',
    closedAt: '2026-05-22T20:00:00.000Z',
    closedBy: 'owner@appmayda.test',
    countedTotal: 98,
    difference: -2,
    differenceReason: 'Falta moneda chica',
    expectedTotal: 100,
    id: 'cash-2026-05-22',
    notes: 'Cierre con diferencia menor',
    openedAt: shift.openedAt,
    openedBy: shift.openedBy,
    payments: [{ countedTotal: 98, difference: -2, expectedTotal: 100, method: 'Efectivo' }],
    shiftId: shift.id,
    snapshot: {
      generatedAt: '2026-05-22T20:00:00.000Z',
      orders: [
        {
          createdAt: '2026-05-22T09:00:00.000Z',
          customerName: 'Cliente',
          customerPhone: '987654321',
          deliveryMethod: 'delivery',
          id: 'MYD-LOCKED',
          items: [],
          paymentMethod: 'Efectivo',
          paymentStatus: 'verified',
          status: 'delivered',
          total: 100,
        },
      ],
      summary: {
        billableOrders: 1,
        byPayment: [{ count: 1, method: 'Efectivo', total: 100 }],
        cancelledOrders: 0,
        paidOrders: 1,
        paidTotal: 100,
        pendingCashOrders: 0,
        pendingCashTotal: 0,
        totalOrders: 1,
        totalSales: 100,
      },
    },
  };
  const closedShift = closeCashShift({
    closedAt: closure.closedAt,
    closedBy: 'owner@appmayda.test',
    closure,
    shift,
  });

  assert.equal(isCashDifferenceReasonRequired({ difference: -2 }), true);
  assert.equal(isCashDifferenceReasonRequired(closure), false);
  assert.equal(closedShift.status, 'closed');
  assert.equal(closedShift.closureId, closure.id);
  assert.equal(isOrderLockedByCashClosure('MYD-LOCKED', [closure]), true);
  assert.equal(getCashClosureForOrder('MYD-LOCKED', [closure])?.shiftId, shift.id);
});

test('inventory purchase suggestion respects minimum stock and demand buffer', () => {
  assert.equal(calculateSuggestedPurchaseQuantity({ minStock: 5, soldCount: 0, stock: 2 }), 10);
  assert.equal(calculateSuggestedPurchaseQuantity({ minStock: 8, soldCount: 80, stock: 3 }), 17);
});
