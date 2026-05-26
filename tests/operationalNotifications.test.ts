import assert from 'node:assert/strict';
import test from 'node:test';

import type { AdminOrder } from '../packages/shared/src/services/adminOrderService';
import type { Product } from '../packages/shared/src/types/shop';
import type { AppErrorEvent } from '../packages/shared/src/utils/errorMonitoring';
import type { OutboxEntry } from '../packages/shared/src/utils/outbox';
import type {
  OperationalAlertAcknowledgement,
  RpcRateLimitAlert,
} from '../packages/shared/src/utils/operationalHealth';
import {
  buildOperationalNotifications,
  createOperationalNotificationEmailUrl,
  createOperationalNotificationWhatsappUrl,
} from '../packages/shared/src/utils/operationalNotifications';

const baseOrder: AdminOrder = {
  createdAt: '2026-05-22T08:00:00.000Z',
  customerAddress: 'Av. Principal',
  customerName: 'Cliente',
  customerPhone: '987654321',
  deliveryMethod: 'delivery',
  id: 'MYD-BASE',
  items: [{ price: 90, productId: 'prd-1', productName: 'Arroz', quantity: 1 }],
  paymentMethod: 'Yape',
  paymentStatus: 'pending',
  paymentTiming: 'now',
  status: 'pending',
  total: 90,
};

const criticalProduct: Product = {
  active: true,
  categoryId: 'cat-1',
  description: 'Bolsa familiar',
  id: 'prd-1',
  imageUrl: 'https://example.com/arroz.jpg',
  name: 'Arroz',
  price: 90,
  stock: 1,
  unit: 'saco',
};

const failedOutbox: OutboxEntry = {
  actionType: 'admin_product_patch',
  attemptCount: 2,
  createdAt: '2026-05-22T08:00:00.000Z',
  entityId: 'prd-1',
  id: 'outbox-1',
  nextAttemptAt: '2026-05-22T08:10:00.000Z',
  payload: { stock: 1 },
  priority: 'high',
  status: 'failed',
  updatedAt: '2026-05-22T08:05:00.000Z',
};

const errorEvent = (id: string, action: string): AppErrorEvent => ({
  action,
  appSurface: 'admin',
  appVersion: '1.0.0',
  createdAt: '2026-05-22T10:00:00.000Z',
  id,
  message: `${action} fallo`,
  screen: 'dashboard',
  severity: 'error',
});

const notificationAcknowledgement = (
  alertKey: string,
  status: OperationalAlertAcknowledgement['status'],
): OperationalAlertAcknowledgement => ({
  actorEmail: 'admin@appmayda.test',
  alertId: alertKey.split(':')[0],
  alertKey,
  alertSource: 'notification',
  createdAt: '2026-05-22T10:30:00.000Z',
  id: `ack-${alertKey}`,
  note: 'Guardia enterada',
  status,
  updatedAt: '2026-05-22T10:30:00.000Z',
});

test('external operational notifications cover RPC abuse, error spikes and staging failures', () => {
  const rpcAlert: RpcRateLimitAlert = {
    bucket: 'create_customer_order',
    firstSeenAt: '2026-05-22T10:00:00.000Z',
    id: 'rpc-alert-1',
    lastSeenAt: '2026-05-22T10:10:00.000Z',
    maxRequests: 30,
    observedCount: 42,
    status: 'open',
    windowSeconds: 60,
    windowStart: '2026-05-22T10:00:00.000Z',
  };
  const notifications = buildOperationalNotifications({
    appErrorEvents: [
      errorEvent('err-1', 'checkout_failed'),
      errorEvent('err-2', 'admin_sync_failed'),
      errorEvent('err-3', 'payment_failed'),
      errorEvent('err-4', 'staging_supabase_failed'),
      errorEvent('err-5', 'inventory_failed'),
    ],
    criticalStockProducts: [criticalProduct],
    delayedOrders: [],
    now: new Date('2026-05-22T11:00:00.000Z'),
    orders: [],
    outboxEntries: [],
    rpcRateLimitAlerts: [rpcAlert],
  });

  assert.ok(notifications.some((notification) => notification.kind === 'rate_limit_abuse'));
  assert.ok(notifications.some((notification) => notification.kind === 'error_spike'));
  assert.ok(notifications.some((notification) => notification.kind === 'staging_failure'));
  assert.ok(notifications.every((notification) => notification.acknowledgementKey && notification.runbook.steps.length >= 3));
  assert.ok(
    notifications
      .filter((notification) =>
        ['error_spike', 'rate_limit_abuse', 'staging_failure', 'stock_critical'].includes(notification.kind),
      )
      .every((notification) =>
        notification.channels.includes('slack') && notification.channels.includes('webhook'),
      ),
  );
});

test('operational notifications hide resolved instances and keep reviewed annotations', () => {
  const notifications = buildOperationalNotifications({
    alertAcknowledgements: [
      notificationAcknowledgement('notify-critical-stock:high:1', 'ignored'),
      notificationAcknowledgement('notify-outbox-failed:medium:1', 'reviewed'),
    ],
    appErrorEvents: [],
    criticalStockProducts: [criticalProduct],
    delayedOrders: [],
    now: new Date('2026-05-22T11:00:00.000Z'),
    orders: [],
    outboxEntries: [failedOutbox],
  });

  assert.equal(notifications.some((notification) => notification.kind === 'stock_critical'), false);
  assert.equal(notifications.find((notification) => notification.kind === 'outbox_failed')?.acknowledgement?.status, 'reviewed');
});

test('operational notifications cover urgent conditions and outbound channels', () => {
  const notifications = buildOperationalNotifications({
    appErrorEvents: [
      errorEvent('err-backup', 'automatic_backup_failed'),
      errorEvent('err-privacy', 'privacy_retention_cleanup_failed'),
    ],
    criticalStockProducts: [criticalProduct],
    delayedOrders: [{ ...baseOrder, id: 'MYD-DELAYED' }],
    now: new Date('2026-05-22T11:00:00.000Z'),
    orders: [
      {
        ...baseOrder,
        id: 'MYD-REVIEW',
        paymentProofSubmittedAt: '2026-05-22T09:00:00.000Z',
        paymentStatus: 'review_required',
      },
    ],
    outboxEntries: [failedOutbox],
  });

  assert.deepEqual(
    new Set(notifications.map((notification) => notification.kind)),
    new Set([
      'backup_error',
      'delayed_order',
      'outbox_failed',
      'payment_review_stale',
      'privacy_retention_error',
      'stock_critical',
    ]),
  );
  assert.equal(notifications[0].severity, 'high');
  assert.match(createOperationalNotificationWhatsappUrl(notifications[0], '51 987 654 321'), /^https:\/\/wa\.me\/51987654321/);
  assert.match(createOperationalNotificationEmailUrl(notifications[0], 'admin@appmayda.test'), /^mailto:admin@appmayda\.test/);
});

test('operational notifications cover new orders, stale digital payments and owner daily summary', () => {
  const notifications = buildOperationalNotifications({
    appErrorEvents: [],
    criticalStockProducts: [criticalProduct],
    delayedOrders: [{ ...baseOrder, id: 'MYD-LATE', paymentStatus: 'verified', status: 'ready' }],
    now: new Date('2026-05-22T11:00:00.000Z'),
    orders: [
      {
        ...baseOrder,
        createdAt: '2026-05-22T10:55:00.000Z',
        id: 'MYD-NEW',
        paymentMethod: 'Efectivo',
      },
      {
        ...baseOrder,
        createdAt: '2026-05-22T09:00:00.000Z',
        id: 'MYD-YAPE-STUCK',
        status: 'confirmed',
      },
      {
        ...baseOrder,
        createdAt: '2026-05-22T09:10:00.000Z',
        id: 'MYD-PLIN-STUCK',
        paymentMethod: 'Plin',
        status: 'confirmed',
      },
    ],
    outboxEntries: [],
    policy: {
      backupErrorWindowHours: 24,
      dailySummaryHour: 0,
      errorSpikeMinCount: 5,
      newOrderMinutes: 15,
      paymentPendingMinutes: 45,
      paymentReviewMinutes: 60,
    },
  });
  const byKind = new Map(notifications.map((notification) => [notification.kind, notification]));

  assert.match(byKind.get('new_order')?.detail ?? '', /MYD-NEW/);
  assert.equal(byKind.get('new_order')?.target, 'orders');
  assert.match(byKind.get('payment_pending_stale')?.detail ?? '', /2 pago\(s\) Yape\/Plin/);
  assert.equal(byKind.get('payment_pending_stale')?.actionLabel, 'Revisar Yape/Plin');
  assert.equal(byKind.get('delayed_order')?.target, 'orders');
  assert.equal(byKind.get('stock_critical')?.target, 'products');
  assert.match(byKind.get('daily_owner_summary')?.detail ?? '', /S\/ 270\.00/);
  assert.equal(byKind.get('daily_owner_summary')?.target, 'dashboard');
  assert.ok(byKind.get('daily_owner_summary')?.channels.includes('webhook'));
});
