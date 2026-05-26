import assert from 'node:assert/strict';
import test from 'node:test';

import type { StoredAdminBackupRecord } from '../packages/shared/src/services/adminBackupService';
import type { AdminOrder } from '../packages/shared/src/services/adminOrderService';
import type { AppErrorEvent } from '../packages/shared/src/utils/errorMonitoring';
import type { OutboxEntry } from '../packages/shared/src/utils/outbox';
import type {
  ExternalAlertDelivery,
  OperationalAlertAcknowledgement,
  OperationalAlertEvent,
  RpcRateLimitAlert,
  SchemaMigrationRecord,
} from '../packages/shared/src/utils/operationalHealth';
import {
  buildOperationalAlertHistory,
  buildOperationalHealthSummary,
  EXPECTED_SCHEMA_MIGRATION_VERSION,
} from '../packages/shared/src/utils/operationalHealth';

const now = new Date('2026-05-24T12:00:00.000Z');

const digitalOrder: AdminOrder = {
  createdAt: '2026-05-24T10:00:00.000Z',
  customerAddress: 'Av. Principal',
  customerName: 'Cliente',
  customerPhone: '987654321',
  deliveryMethod: 'delivery',
  id: 'MYD-HEALTH',
  items: [{ price: 50, productId: 'prd-1', productName: 'Arroz', quantity: 1 }],
  paymentMethod: 'Yape',
  paymentProofSubmittedAt: '2026-05-24T10:20:00.000Z',
  paymentStatus: 'review_required',
  status: 'pending',
  total: 50,
};

const failedOutbox: OutboxEntry = {
  actionType: 'customer_payment_proof_upload',
  attemptCount: 3,
  createdAt: '2026-05-24T09:00:00.000Z',
  entityId: 'MYD-HEALTH',
  id: 'outbox-health',
  nextAttemptAt: '2026-05-24T09:10:00.000Z',
  payload: { orderId: 'MYD-HEALTH' },
  priority: 'high',
  status: 'failed',
  updatedAt: '2026-05-24T09:05:00.000Z',
};

const appError: AppErrorEvent = {
  action: 'admin_sync_failed',
  appSurface: 'admin',
  appVersion: '1.0.0',
  createdAt: '2026-05-24T11:00:00.000Z',
  id: 'err-health',
  message: 'sync failed',
  screen: 'dashboard',
  severity: 'error',
};

const rpcAlert: RpcRateLimitAlert = {
  bucket: 'create_customer_order',
  firstSeenAt: '2026-05-24T11:00:00.000Z',
  id: 'rpc-health',
  lastSeenAt: '2026-05-24T11:10:00.000Z',
  maxRequests: 30,
  observedCount: 42,
  status: 'open',
  windowSeconds: 60,
  windowStart: '2026-05-24T11:00:00.000Z',
};

const failedExternalDelivery: ExternalAlertDelivery = {
  channel: 'slack',
  createdAt: '2026-05-24T11:20:00.000Z',
  errorMessage: '500',
  id: 'delivery-health',
  notificationId: 'notify-rate-limit-abuse',
  responseStatus: 500,
  status: 'failed',
};

const migration = (version: string): SchemaMigrationRecord => ({
  appliedAt: '2026-05-24T08:00:00.000Z',
  name: `migration-${version}`,
  source: 'migration',
  version,
});

const backup = (createdAt: string): StoredAdminBackupRecord => ({
  backup: {
    auditEvents: [],
    cashClosures: [],
    categories: [],
    createdAt,
    customerProfiles: {},
    orders: [],
    products: [],
    stockMovements: [],
    summary: {
      auditEvents: 0,
      cashClosures: 0,
      categories: 0,
      customerProfiles: 0,
      orders: 0,
      products: 0,
      stockMovements: 0,
    },
    schemaVersion: 2,
    source: 'appmayda-admin',
  },
  createdAt,
  id: `backup-${createdAt}`,
  reason: 'manual',
  summary: {
    auditEvents: 0,
    cashClosures: 0,
    categories: 0,
    customerProfiles: 0,
    orders: 0,
    products: 0,
    stockMovements: 0,
  },
});

const acknowledgement = (
  alertKey: string,
  status: OperationalAlertAcknowledgement['status'],
): OperationalAlertAcknowledgement => ({
  actorEmail: 'admin@appmayda.test',
  alertId: alertKey.split(':')[0],
  alertKey,
  alertSource: 'health',
  createdAt: '2026-05-24T11:30:00.000Z',
  id: `ack-${alertKey}`,
  note: 'Revisado durante guardia',
  status,
  updatedAt: '2026-05-24T11:30:00.000Z',
});

test('operational health summarizes all critical admin signals', () => {
  const summary = buildOperationalHealthSummary({
    appErrorEvents: [appError],
    backupRecords: [backup('2026-05-21T12:00:00.000Z')],
    externalAlertDeliveries: [failedExternalDelivery],
    now,
    orders: [digitalOrder],
    outboxEntries: [failedOutbox],
    rpcRateLimitAlerts: [rpcAlert],
    schemaMigrations: [migration('026')],
  });

  assert.equal(summary.overallTone, 'red');
  assert.equal(summary.failedOutboxCount, 1);
  assert.equal(summary.recentErrorCount, 1);
  assert.equal(summary.openRateLimitAlertCount, 1);
  assert.equal(summary.pendingProofCount, 1);
  assert.equal(summary.externalAlertFailedCount, 1);
  assert.equal(summary.schemaMigrationBehind, true);
  assert.equal(summary.latestMigrationVersion, '026');
  assert.equal(summary.totalOpenIssues, 7);
  assert.deepEqual(
    summary.items.map((item) => item.label),
    [
      'Outbox fallido',
      'Errores recientes',
      'Abuso RPC',
      'Comprobantes pendientes',
      'Backups',
      'Migraciones',
      'Alertas externas',
    ],
  );
  assert.ok(summary.items.every((item) => item.acknowledgementKey && item.runbook.steps.length >= 3));
});

test('operational health is green when migrations, backups and queues are current', () => {
  const summary = buildOperationalHealthSummary({
    appErrorEvents: [],
    backupRecords: [backup('2026-05-24T11:00:00.000Z')],
    externalAlertDeliveries: [],
    now,
    orders: [],
    outboxEntries: [],
    rpcRateLimitAlerts: [],
    schemaMigrations: [migration(EXPECTED_SCHEMA_MIGRATION_VERSION)],
  });

  assert.equal(summary.overallTone, 'green');
  assert.equal(summary.totalOpenIssues, 0);
  assert.equal(summary.schemaMigrationBehind, false);
  assert.equal(summary.latestBackupAgeHours, 1);
});

test('operational health hides resolved or ignored alert instances and keeps reviewed notes visible', () => {
  const summary = buildOperationalHealthSummary({
    alertAcknowledgements: [
      acknowledgement('health-outbox:red:1', 'resolved'),
      acknowledgement('health-errors:yellow:1', 'reviewed'),
    ],
    appErrorEvents: [appError],
    backupRecords: [backup('2026-05-24T11:00:00.000Z')],
    externalAlertDeliveries: [],
    now,
    orders: [],
    outboxEntries: [failedOutbox],
    rpcRateLimitAlerts: [],
    schemaMigrations: [migration(EXPECTED_SCHEMA_MIGRATION_VERSION)],
  });

  assert.equal(summary.items.some((item) => item.id === 'health-outbox'), false);
  assert.equal(summary.items.find((item) => item.id === 'health-errors')?.acknowledgement?.status, 'reviewed');
  assert.equal(summary.totalOpenIssues, 1);
});

test('operational alert history joins event recurrence with latest resolution notes', () => {
  const event: OperationalAlertEvent = {
    alertId: 'health-rate-limit',
    alertKey: 'health-rate-limit:red:1',
    alertSource: 'health',
    createdAt: '2026-05-24T10:00:00.000Z',
    detail: 'create_customer_order alcanzo limite de uso.',
    firstSeenAt: '2026-05-24T10:00:00.000Z',
    id: 'event-rate-limit',
    lastSeenAt: '2026-05-24T11:00:00.000Z',
    occurrenceCount: 3,
    severity: 'high',
    status: 'open',
    title: 'Abuso RPC',
    updatedAt: '2026-05-24T11:00:00.000Z',
  };
  const history = buildOperationalAlertHistory({
    acknowledgements: [acknowledgement('health-rate-limit:red:1', 'resolved')],
    events: [event],
    now,
  });

  assert.equal(history.length, 1);
  assert.equal(history[0].status, 'resolved');
  assert.equal(history[0].actorEmail, 'admin@appmayda.test');
  assert.equal(history[0].note, 'Revisado durante guardia');
  assert.equal(history[0].occurrenceCount, 3);
  assert.equal(history[0].openMinutes, 90);
});
