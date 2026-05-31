import assert from 'node:assert/strict';
import test from 'node:test';

import {
  calculateOutboxBackoffMs,
  applyOutboxConflictResolution,
  createOutboxEntry,
  getOutboxActionLabel,
  getOutboxActionOfflineExplanation,
  getOutboxEntryRetryLabel,
  getOutboxPriorityLabel,
  getOutboxStatusLabel,
  getOutboxStatusTone,
  isOutboxConflictError,
  isOutboxEntryPending,
  markOutboxAttemptFailed,
  markOutboxAttemptStarted,
  markOutboxAttemptSynced,
  recoverStaleSyncingEntries,
  shouldAttemptOutboxEntry,
  sortOutboxEntriesForAttempt,
  sortOutboxEntriesForDisplay,
  summarizeOutboxEntries,
} from '../packages/shared/src/utils/outbox';

test('outbox backoff grows exponentially and caps at five minutes', () => {
  assert.equal(calculateOutboxBackoffMs(0), 1000);
  assert.equal(calculateOutboxBackoffMs(1), 2000);
  assert.equal(calculateOutboxBackoffMs(10), 300000);
});

test('outbox entries keep stable identity by action and entity', () => {
  const entry = createOutboxEntry({
    actionType: 'customer_order_create',
    entityId: 'MYD-1',
    now: new Date('2026-05-21T15:00:00.000Z'),
    payload: { id: 'MYD-1' },
    priority: 'high',
  });

  assert.equal(entry.id, 'customer_order_create-MYD-1');
  assert.equal(entry.status, 'queued');
  assert.equal(entry.priority, 'high');
  assert.deepEqual(entry.payload, { id: 'MYD-1' });

  const proofEntry = createOutboxEntry({
    actionType: 'customer_payment_proof_upload',
    entityId: 'MYD-1',
    now: new Date('2026-05-21T15:01:00.000Z'),
    payload: { localUri: 'file:///proof.jpg' },
  });

  assert.equal(proofEntry.id, 'customer_payment_proof_upload-MYD-1');
});

test('outbox keeps sequential admin actions as independent operations', () => {
  const first = createOutboxEntry({
    actionType: 'admin_stock_adjustment',
    entityId: 'p-001',
    now: new Date('2026-05-21T15:00:00.000Z'),
    operationId: 'first',
    payload: { quantityDelta: 5 },
  });
  const second = createOutboxEntry({
    actionType: 'admin_stock_adjustment',
    entityId: 'p-001',
    now: new Date('2026-05-21T15:01:00.000Z'),
    operationId: 'second',
    payload: { quantityDelta: -2 },
  });

  assert.notEqual(first.id, second.id);
  assert.equal(first.id, 'admin_stock_adjustment-p-001-first');
  assert.equal(second.id, 'admin_stock_adjustment-p-001-second');
});

test('outbox marks failed attempts with next retry time', () => {
  const entry = createOutboxEntry({
    actionType: 'admin_stock_adjustment',
    entityId: 'p-001',
    now: new Date('2026-05-21T15:00:00.000Z'),
    payload: { amount: 5 },
  });
  const failedEntry = markOutboxAttemptFailed(entry, 'Network error', new Date('2026-05-21T15:01:00.000Z'));

  assert.equal(failedEntry.status, 'failed');
  assert.equal(failedEntry.attemptCount, 1);
  assert.equal(failedEntry.lastError, 'Network error');
  assert.equal(failedEntry.nextAttemptAt, '2026-05-21T15:01:02.000Z');
});

test('outbox marks active attempts as syncing without increasing retries', () => {
  const entry = createOutboxEntry({
    actionType: 'admin_courier_assignment',
    entityId: 'MYD-2',
    now: new Date('2026-05-21T15:00:00.000Z'),
    payload: { courierEmail: 'courier@appmayda.test' },
  });
  const syncingEntry = markOutboxAttemptStarted(entry, new Date('2026-05-21T15:01:00.000Z'));

  assert.equal(syncingEntry.status, 'syncing');
  assert.equal(syncingEntry.attemptCount, 0);
  assert.equal(syncingEntry.lastAttemptAt, '2026-05-21T15:01:00.000Z');
  assert.equal(shouldAttemptOutboxEntry(syncingEntry, new Date('2026-05-21T15:02:00.000Z')), false);
});

test('outbox recovers stale syncing entries for retry', () => {
  const entry = markOutboxAttemptStarted(
    createOutboxEntry({
      actionType: 'admin_courier_assignment',
      entityId: 'MYD-4',
      now: new Date('2026-05-21T15:00:00.000Z'),
      payload: { courierEmail: 'courier@appmayda.test' },
    }),
    new Date('2026-05-21T15:01:00.000Z'),
  );
  const [recoveredEntry] = recoverStaleSyncingEntries(
    [entry],
    new Date('2026-05-21T15:04:00.000Z'),
    2 * 60 * 1000,
  );

  assert.equal(recoveredEntry.status, 'failed');
  assert.equal(recoveredEntry.nextAttemptAt, '2026-05-21T15:04:00.000Z');
  assert.equal(shouldAttemptOutboxEntry(recoveredEntry, new Date('2026-05-21T15:04:00.000Z')), true);
});

test('outbox classifies server conflicts separately from temporary failures', () => {
  assert.equal(isOutboxConflictError('invalid_order_status_transition'), true);
  assert.equal(isOutboxConflictError('product_not_found'), true);
  assert.equal(isOutboxConflictError('product_changed_since_loaded'), true);
  assert.equal(isOutboxConflictError('insufficient_admin_role'), true);
  assert.equal(isOutboxConflictError('Network request failed'), false);
});

test('outbox conflict resolution can retry, discard or keep local state', () => {
  const now = new Date('2026-05-21T15:00:00.000Z');
  const conflict = {
    ...createOutboxEntry({
      actionType: 'admin_order_status_change',
      entityId: 'MYD-3',
      now,
      payload: { orderId: 'MYD-3', status: 'ready' },
    }),
    conflictReason: 'invalid_order_status_transition',
    status: 'conflict' as const,
  };

  const retriedEntries = applyOutboxConflictResolution(
    [conflict],
    conflict.id,
    'retry',
    new Date('2026-05-21T15:05:00.000Z'),
  );

  assert.equal(retriedEntries[0].status, 'queued');
  assert.equal(retriedEntries[0].nextAttemptAt, '2026-05-21T15:05:00.000Z');
  assert.equal(retriedEntries[0].conflictReason, undefined);
  assert.equal(applyOutboxConflictResolution([conflict], conflict.id, 'discard').length, 0);
  assert.equal(applyOutboxConflictResolution([conflict], conflict.id, 'use_local').length, 0);
  assert.equal(applyOutboxConflictResolution([conflict], conflict.id, 'manual')[0].status, 'conflict');
});

test('outbox readiness respects status and retry schedule', () => {
  const now = new Date('2026-05-21T15:00:00.000Z');
  const readyEntry = createOutboxEntry({
    actionType: 'admin_cash_close',
    entityId: '2026-05-21',
    now,
    payload: {},
  });
  const syncedEntry = markOutboxAttemptSynced(readyEntry, now);
  const delayedEntry = {
    ...readyEntry,
    id: 'admin_cash_close-2026-05-22',
    nextAttemptAt: '2026-05-21T15:10:00.000Z',
  };

  assert.equal(shouldAttemptOutboxEntry(readyEntry, now), true);
  assert.equal(shouldAttemptOutboxEntry(syncedEntry, now), false);
  assert.equal(shouldAttemptOutboxEntry(delayedEntry, now), false);
});

test('outbox summary and sorting prioritize urgent ready work', () => {
  const now = new Date('2026-05-21T15:00:00.000Z');
  const low = createOutboxEntry({ actionType: 'admin_customer_note', entityId: '1', now, payload: {}, priority: 'low' });
  const high = createOutboxEntry({ actionType: 'customer_order_create', entityId: '2', now, payload: {}, priority: 'high' });
  const failed = markOutboxAttemptFailed(
    createOutboxEntry({
      actionType: 'admin_stock_adjustment',
      entityId: '3',
      now,
      operationId: 'stock-op',
      payload: {},
      priority: 'normal',
    }),
    'Denied',
    new Date('2026-05-21T14:59:00.000Z'),
  );
  const entries = [low, failed, high];

  assert.equal(summarizeOutboxEntries(entries, now).readyCount, 3);
  assert.deepEqual(sortOutboxEntriesForAttempt(entries, now).map((entry) => entry.id), [
    'customer_order_create-2',
    'admin_stock_adjustment-3-stock-op',
    'admin_customer_note-1',
  ]);
});

test('outbox queue presentation labels and prioritizes visible entries', () => {
  const now = new Date('2026-05-21T15:00:00.000Z');
  const queued = createOutboxEntry({
    actionType: 'customer_order_create',
    entityId: 'MYD-1',
    now,
    payload: {},
    priority: 'high',
  });
  const failed = markOutboxAttemptFailed(
    createOutboxEntry({
      actionType: 'admin_product_patch',
      entityId: 'p-001',
      now,
      payload: {},
    }),
    'Network request failed',
    new Date('2026-05-21T15:01:00.000Z'),
  );
  const conflict = {
    ...createOutboxEntry({
      actionType: 'admin_order_status_change',
      entityId: 'MYD-2',
      now,
      payload: {},
    }),
    conflictReason: 'invalid_order_status_transition',
    status: 'conflict' as const,
  };
  const synced = markOutboxAttemptSynced(queued, now);

  assert.equal(getOutboxActionLabel('admin_product_patch'), 'Edicion de producto');
  assert.equal(getOutboxStatusLabel('failed'), 'Fallido');
  assert.equal(getOutboxPriorityLabel('high'), 'Alta');
  assert.equal(getOutboxStatusTone('conflict'), 'red');
  assert.equal(getOutboxEntryRetryLabel(conflict), 'Sincronizar este pedido');
  assert.match(getOutboxActionOfflineExplanation('admin_payment_status_change'), /conciliacion/);
  assert.equal(isOutboxEntryPending(synced), false);
  assert.deepEqual(sortOutboxEntriesForDisplay([queued, failed, conflict, synced], now).map((entry) => entry.id), [
    conflict.id,
    failed.id,
    queued.id,
  ]);
});
