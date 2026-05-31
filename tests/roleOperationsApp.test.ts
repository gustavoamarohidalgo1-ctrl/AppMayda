import assert from 'node:assert/strict';
import test from 'node:test';

import type { AdminOrder, AdminTeamMember, OrderClaim, OrderPreparationRecord } from '../packages/shared/src/admin';
import type { OutboxEntry } from '../packages/shared/src/utils/outbox';
import { buildRoleOperationsReport } from '../packages/shared/src/utils/roleOperationsApp';

const pendingOrder: AdminOrder = {
  createdAt: '2026-05-28T10:00:00.000Z',
  customerAddress: 'Av. Lima',
  customerName: 'Cliente prep',
  customerPhone: '900111111',
  deliveryMethod: 'delivery',
  id: 'MYD-ROLE-1',
  items: [{ price: 20, productId: 'prd-agua', productName: 'Agua', quantity: 2 }],
  paymentMethod: 'Yape',
  paymentStatus: 'verified',
  status: 'confirmed',
  total: 40,
};

const readyOrder: AdminOrder = {
  ...pendingOrder,
  courierEmail: 'reparto@mayda.local',
  customerAddress: 'Av. Sur',
  customerName: 'Cliente reparto',
  customerPhone: '900222222',
  deliveryZoneId: 'sur',
  id: 'MYD-ROLE-2',
  paymentMethod: 'Efectivo',
  paymentStatus: 'pending',
  status: 'ready',
  total: 55,
};

const preparations: OrderPreparationRecord[] = [
  {
    checklist: {
      paymentConfirmed: true,
      productLines: [
        {
          checkedQuantity: 1,
          confirmed: false,
          expectedQuantity: 2,
          missingQuantity: 0,
          productId: 'prd-agua',
          productName: 'Agua',
        },
      ],
      productsConfirmed: false,
      quantitiesConfirmed: false,
    },
    createdAt: '2026-05-28T10:05:00.000Z',
    id: 'prep-role-1',
    orderId: pendingOrder.id,
    preparedBy: 'ventas@mayda.local',
    updatedAt: '2026-05-28T10:05:00.000Z',
  },
];

const claims: OrderClaim[] = [
  {
    createdAt: '2026-05-28T10:30:00.000Z',
    customerName: readyOrder.customerName,
    customerPhone: readyOrder.customerPhone,
    id: 'claim-role-1',
    impact: { cash: 'cash_review', customer: 'customer_follow_up', stock: 'none', summary: 'Demora' },
    orderId: readyOrder.id,
    reason: 'delayed_delivery',
    status: 'open',
    total: readyOrder.total,
    updatedAt: '2026-05-28T10:30:00.000Z',
  },
];

const outboxEntries: OutboxEntry[] = [
  {
    actionType: 'admin_order_status_change',
    attemptCount: 1,
    createdAt: '2026-05-28T10:10:00.000Z',
    entityId: pendingOrder.id,
    id: 'outbox-role-1',
    nextAttemptAt: '2026-05-28T10:15:00.000Z',
    payload: {},
    priority: 'high',
    status: 'queued',
    updatedAt: '2026-05-28T10:10:00.000Z',
  },
];

const teamMembers: AdminTeamMember[] = [
  { createdAt: '2026-05-01T00:00:00.000Z', email: 'ventas@mayda.local', role: 'seller' },
  { createdAt: '2026-05-01T00:00:00.000Z', email: 'reparto@mayda.local', role: 'courier' },
];

test('role operations app creates simple preparer and courier task lists', () => {
  const report = buildRoleOperationsReport({
    claims,
    now: new Date('2026-05-28T10:45:00.000Z'),
    orders: [pendingOrder, readyOrder],
    outboxEntries,
    preparations,
    teamMembers,
  });

  const prepTask = report.byRole.preparer[0];
  const courierTask = report.byRole.courier[0];

  assert.equal(report.summary.preparationTaskCount, 1);
  assert.equal(report.summary.courierTaskCount, 1);
  assert.equal(report.summary.scanRequiredCount, 1);
  assert.equal(report.summary.evidenceRequiredCount >= 1, true);
  assert.equal(report.summary.offlineQueueCount, 1);
  assert.equal(report.summary.cashToCollect, 55);
  assert.equal(prepTask?.assignedTo, 'ventas@mayda.local');
  assert.equal(courierTask?.incidentCount, 1);
  assert.equal(courierTask?.routeHint, 'sur');
});
