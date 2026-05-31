import assert from 'node:assert/strict';
import test from 'node:test';

import type {
  AdminOrder,
  AdminOrderPaymentHistoryEvent,
  AdminOrderStatusHistoryEvent,
} from '../packages/shared/src/services/adminOrderService';
import { buildOrderSlaReport } from '../packages/shared/src/utils/orderSla';

const order: AdminOrder = {
  createdAt: '2026-05-30T09:00:00.000Z',
  customerAddress: 'Av. Lima',
  customerName: 'Cliente SLA Pedido',
  customerPhone: '987654321',
  deliveryMethod: 'delivery',
  id: 'ORD-SLA-1',
  items: [{ price: 10, productId: 'prd-sla', productName: 'Producto SLA', quantity: 1 }],
  paymentMethod: 'Yape',
  paymentProofSubmittedAt: '2026-05-30T09:10:00.000Z',
  paymentStatus: 'verified',
  paymentTiming: 'now',
  status: 'ready',
  total: 10,
};

const statusHistory: AdminOrderStatusHistoryEvent[] = [
  {
    actorEmail: 'ventas@mayda.local',
    changedAt: '2026-05-30T09:20:00.000Z',
    id: 'sla-status-confirmed',
    nextStatus: 'confirmed',
    orderId: order.id,
    previousStatus: 'pending',
    source: 'admin_rpc',
  },
  {
    actorEmail: 'ventas@mayda.local',
    changedAt: '2026-05-30T09:55:00.000Z',
    id: 'sla-status-ready',
    nextStatus: 'ready',
    orderId: order.id,
    previousStatus: 'confirmed',
    source: 'admin_rpc',
  },
];

const paymentHistory: AdminOrderPaymentHistoryEvent[] = [
  {
    actorEmail: 'caja@mayda.local',
    changedAt: '2026-05-30T09:25:00.000Z',
    id: 'sla-payment',
    nextPaymentStatus: 'verified',
    orderId: order.id,
    previousPaymentStatus: 'pending',
    source: 'admin_rpc',
  },
];

test('order SLA report measures status and payment stage durations', () => {
  const report = buildOrderSlaReport({
    now: new Date('2026-05-30T11:10:00.000Z'),
    orders: [order],
    paymentHistory,
    statusHistory,
  });

  assert.equal(report.summary.stageCount, 4);
  assert.equal(report.lines.find((line) => line.stage === 'pending_to_confirmed')?.status, 'breached');
  assert.equal(report.lines.find((line) => line.stage === 'confirmed_to_ready')?.status, 'met');
  assert.equal(report.lines.find((line) => line.stage === 'payment_pending_to_verified')?.durationMinutes, 15);
  assert.equal(report.lines.find((line) => line.stage === 'ready_to_delivered')?.status, 'at_risk');
});
