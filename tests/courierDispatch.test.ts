import assert from 'node:assert/strict';
import test from 'node:test';

import type { AdminOrder } from '../packages/shared/src/services/adminOrderService';
import {
  buildCourierDispatchGroups,
  buildCourierDispatchSummary,
  buildCourierRoutePlan,
  getCourierDispatchEtaMinutes,
  getCourierDispatchPriority,
} from '../packages/shared/src/utils/courierDispatch';

const baseOrder: AdminOrder = {
  createdAt: '2026-05-24T14:00:00.000Z',
  customerAddress: 'Av. Principal 123',
  customerName: 'Cliente Mayda',
  customerPhone: '987654321',
  deliveryFee: 5,
  deliveryMethod: 'delivery',
  deliveryZoneId: 'standard',
  id: 'MYD-1',
  items: [{ price: 20, productId: 'prd-1', productName: 'Arroz', quantity: 1 }],
  paymentMethod: 'Yape',
  paymentStatus: 'verified',
  paymentTiming: 'now',
  status: 'ready',
  total: 25,
};

test('courier dispatch groups ready delivery orders by route zone', () => {
  const groups = buildCourierDispatchGroups([
    { ...baseOrder, deliveryZoneId: 'extended', id: 'MYD-EXT' },
    { ...baseOrder, deliveryZoneId: 'near', id: 'MYD-NEAR' },
    { ...baseOrder, deliveryMethod: 'pickup', id: 'MYD-PICKUP' },
  ]);

  assert.deepEqual(groups.map((group) => group.zoneId), ['near', 'extended']);
  assert.equal(groups[0].orders[0].order.id, 'MYD-NEAR');
});

test('courier dispatch priority considers waiting time, payment and zone', () => {
  const priority = getCourierDispatchPriority(
    {
      ...baseOrder,
      createdAt: '2026-05-24T13:00:00.000Z',
      deliveryZoneId: 'extended',
      paymentStatus: 'verified',
    },
    Date.parse('2026-05-24T14:15:00.000Z'),
  );

  assert.equal(priority.label, 'Alta');
  assert.match(priority.detail, /Pago confirmado/);
  assert.match(priority.detail, /Zona extendida/);
});

test('courier dispatch summary counts daily deliveries and cash to collect', () => {
  const summary = buildCourierDispatchSummary(
    [
      {
        ...baseOrder,
        createdAt: '2026-05-23T18:00:00.000Z',
        id: 'MYD-DELIVERED',
        status: 'delivered',
      },
      { ...baseOrder, id: 'MYD-CASH', paymentMethod: 'Efectivo', paymentStatus: 'pending', total: 40 },
      { ...baseOrder, deliveryMethod: 'pickup', id: 'MYD-PICKUP', paymentMethod: 'Efectivo', total: 30 },
    ],
    new Date('2026-05-24T18:00:00.000Z'),
    {
      statusHistoryByOrderId: {
        'MYD-DELIVERED': [
          {
            changedAt: '2026-05-24T16:00:00.000Z',
            nextStatus: 'delivered',
          },
        ],
      },
    },
  );

  assert.equal(summary.deliveredToday, 1);
  assert.equal(summary.pendingDispatch, 1);
  assert.equal(summary.cashToCollect, 40);
});

test('courier ETA defaults follow delivery zone distance', () => {
  assert.equal(getCourierDispatchEtaMinutes('near'), 15);
  assert.equal(getCourierDispatchEtaMinutes('standard'), 25);
  assert.equal(getCourierDispatchEtaMinutes('extended'), 40);
});

test('courier route plan suggests least loaded courier and daily cash report', () => {
  const plan = buildCourierRoutePlan({
    couriers: [
      { email: 'ana@mayda.test', role: 'courier' },
      { email: 'luis@mayda.test', role: 'courier' },
    ],
    now: new Date('2026-05-24T18:00:00.000Z'),
    orders: [
      { ...baseOrder, courierEmail: 'ana@mayda.test', id: 'MYD-ASSIGNED', paymentMethod: 'Efectivo', total: 40 },
      { ...baseOrder, courierEmail: undefined, id: 'MYD-UNASSIGNED', paymentMethod: 'Yape', total: 30 },
    ],
  });

  const unassigned = plan.routes.flatMap((route) => route.orders).find((order) => order.order.id === 'MYD-UNASSIGNED');
  const ana = plan.courierWorkloads.find((workload) => workload.courierEmail === 'ana@mayda.test');

  assert.equal(unassigned?.suggestedCourierEmail, 'luis@mayda.test');
  assert.equal(plan.summary.unassignedReadyCount, 1);
  assert.equal(ana?.cashToCollect, 40);
});
