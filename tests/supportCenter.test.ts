import assert from 'node:assert/strict';
import test from 'node:test';

import type { AdminOrder } from '../packages/shared/src/services/adminOrderService';
import type { AdminTeamMember } from '../packages/shared/src/services/adminTeamService';
import type { AuditEvent } from '../packages/shared/src/services/auditService';
import type { CashClosure } from '../packages/shared/src/services/cashCloseService';
import type { CustomerProfile } from '../packages/shared/src/services/customerProfileService';
import type { StockMovement } from '../packages/shared/src/services/inventoryService';
import type { AppErrorEvent } from '../packages/shared/src/utils/errorMonitoring';
import type { OutboxEntry } from '../packages/shared/src/utils/outbox';
import type { SyncEvent } from '../packages/shared/src/utils/syncCenter';
import { createOrderClaim } from '../packages/shared/src/utils/orderClaims';
import {
  buildOrderSupport360Report,
  buildSupportCenterReport,
  getSupportAreaForClaimReason,
} from '../packages/shared/src/utils/supportCenter';

const order: AdminOrder = {
  createdAt: '2026-05-26T10:00:00.000Z',
  customerAddress: 'Av. Lima',
  customerName: 'Cliente soporte',
  customerPhone: '999888777',
  deliveryMethod: 'delivery',
  id: 'MYD-SUPPORT-1',
  items: [{ price: 100, productId: 'prd-1', productName: 'Arroz', quantity: 1 }],
  paymentMethod: 'Yape',
  paymentStatus: 'verified',
  status: 'delivered',
  total: 100,
};

const teamMembers: AdminTeamMember[] = [
  {
    createdAt: '2026-05-26T09:00:00.000Z',
    email: 'caja@mayda.test',
    role: 'cashier',
    storeId: 'main',
  },
  {
    createdAt: '2026-05-26T09:00:00.000Z',
    email: 'reparto@mayda.test',
    role: 'courier',
    storeId: 'main',
  },
];

test('support center assigns SLA, responsible area and compensation exposure', () => {
  const paymentClaim = createOrderClaim({
    input: { id: 'claim-payment', orderId: order.id, reason: 'payment_issue' },
    now: new Date('2026-05-26T10:00:00.000Z'),
    order,
  });
  const delayedClaim = createOrderClaim({
    input: { id: 'claim-delay', orderId: order.id, reason: 'delayed_delivery' },
    now: new Date('2026-05-27T06:00:00.000Z'),
    order,
  });
  const report = buildSupportCenterReport({
    claims: [paymentClaim, delayedClaim],
    now: new Date('2026-05-27T12:00:00.000Z'),
    orders: [order],
    teamMembers,
  });

  assert.equal(getSupportAreaForClaimReason('payment_issue'), 'cash');
  assert.equal(report.summary.totalCases, 2);
  assert.equal(report.summary.overdueCount, 1);
  assert.equal(report.byArea.cash, 1);
  assert.equal(report.byArea.delivery, 1);
  assert.equal(report.cases.find((supportCase) => supportCase.reason === 'payment_issue')?.assignedTo, 'caja@mayda.test');
  assert.ok(report.summary.compensationExposure > 0);
  assert.equal(report.customerHistory[0]?.totalClaims, 2);
});

test('order support 360 finds an order by phone and joins operational context', () => {
  const claim = createOrderClaim({
    input: { id: 'claim-360', orderId: order.id, reason: 'missing_item' },
    now: new Date('2026-05-26T10:30:00.000Z'),
    order,
  });
  const auditEvents: AuditEvent[] = [
    {
      action: 'order_whatsapp_opened',
      actorEmail: 'seller@mayda.test',
      createdAt: '2026-05-26T11:00:00.000Z',
      detail: `${order.customerName} - ${order.customerPhone}`,
      deviceId: 'dev-test',
      entityId: order.id,
      entityType: 'order',
      id: 'audit-whatsapp',
      riskLevel: 'normal',
    },
  ];
  const cashClosures: CashClosure[] = [
    {
      businessDate: '2026-05-26',
      closedAt: '2026-05-26T23:00:00.000Z',
      countedTotal: 100,
      difference: 0,
      expectedTotal: 100,
      id: 'cash-2026-05-26',
      notes: '',
      payments: [{ countedTotal: 100, difference: 0, expectedTotal: 100, method: 'Yape' }],
    },
  ];
  const customerProfiles: Record<string, CustomerProfile> = {
    999888777: {
      displayName: 'Cliente soporte',
      note: 'Prefiere WhatsApp',
      phone: '999888777',
      updatedAt: '2026-05-26T09:00:00.000Z',
    },
  };
  const stockMovements: StockMovement[] = [
    {
      createdAt: '2026-05-26T10:10:00.000Z',
      id: 'stock-1',
      nextStock: 8,
      previousStock: 9,
      productId: 'prd-1',
      productName: 'Arroz',
      quantity: -1,
      reason: `Venta ${order.id}`,
      type: 'sale',
    },
  ];
  const syncEvents: SyncEvent[] = [
    {
      createdAt: '2026-05-26T10:12:00.000Z',
      detail: `RPC fallo para ${order.id}`,
      domain: 'admin-orders',
      entityId: order.id,
      id: 'sync-1',
      level: 'error',
      message: 'Pedido quedo en cola',
    },
  ];
  const outboxEntries: OutboxEntry[] = [
    {
      actionType: 'admin_order_status_change',
      attemptCount: 2,
      createdAt: '2026-05-26T10:13:00.000Z',
      entityId: order.id,
      id: 'outbox-1',
      lastError: 'timeout',
      nextAttemptAt: '2026-05-26T10:18:00.000Z',
      payload: { orderId: order.id },
      priority: 'high',
      status: 'failed',
      updatedAt: '2026-05-26T10:14:00.000Z',
    },
  ];
  const appErrorEvents: AppErrorEvent[] = [
    {
      action: 'admin_order_detail',
      appSurface: 'admin',
      appVersion: '1.0.0',
      createdAt: '2026-05-26T10:15:00.000Z',
      entityId: order.id,
      id: 'err-1',
      message: `No cargo ${order.id}`,
      screen: 'Orders',
      severity: 'error',
    },
  ];

  const report = buildOrderSupport360Report({
    appErrorEvents,
    auditEvents,
    cashClosures,
    claims: [claim],
    customerProfiles,
    orders: [order],
    outboxEntries,
    query: '999888',
    stockMovements,
    syncEvents,
  });

  assert.equal(report.matchedBy, 'phone');
  assert.equal(report.order?.id, order.id);
  assert.equal(report.customerProfile?.note, 'Prefiere WhatsApp');
  assert.equal(report.cashClosure?.id, 'cash-2026-05-26');
  assert.equal(report.summary.whatsappCount, 1);
  assert.equal(report.summary.claimCount, 1);
  assert.equal(report.summary.stockMovementCount, 1);
  assert.equal(report.summary.syncEventCount, 1);
  assert.equal(report.summary.outboxCount, 1);
  assert.equal(report.summary.errorCount, 1);
  assert.equal(report.actions.some((action) => action.id === 'resolve-claims'), true);
  assert.equal(report.actions.some((action) => action.id === 'retry-sync'), true);
  assert.equal(report.timeline.some((line) => line.kind === 'whatsapp'), true);
});
