import assert from 'node:assert/strict';
import test from 'node:test';

import {
  calculateOrderSyncSummary,
  createSyncEvent,
  getReadableSyncError,
  isRetryableCustomerOrderSyncError,
} from '../packages/shared/src/utils/syncCenter';

test('sync summary counts queued, failed, syncing and synced orders', () => {
  const summary = calculateOrderSyncSummary([
    { id: 'MYD-1', syncStatus: 'queued' },
    { id: 'MYD-2', syncStatus: 'failed' },
    { id: 'MYD-3', syncStatus: 'syncing' },
    { id: 'MYD-4', syncStatus: 'synced' },
    { id: 'MYD-5' },
  ]);

  assert.equal(summary.counts.queued, 1);
  assert.equal(summary.counts.failed, 1);
  assert.equal(summary.counts.syncing, 1);
  assert.equal(summary.counts.synced, 2);
  assert.equal(summary.needsAttentionCount, 3);
  assert.equal(summary.healthLabel, 'Requiere revision');
  assert.equal(summary.healthTone, 'red');
});

test('sync summary identifies local mode without treating it as an error', () => {
  const summary = calculateOrderSyncSummary([
    { id: 'MYD-1', syncStatus: 'local' },
    { id: 'MYD-2', syncStatus: 'synced' },
  ]);

  assert.equal(summary.counts.local, 1);
  assert.equal(summary.failedCount, 0);
  assert.equal(summary.healthLabel, 'Modo local');
  assert.equal(summary.healthTone, 'blue');
});

test('sync events keep readable metadata', () => {
  const now = new Date('2026-05-21T15:00:00.000Z');
  const event = createSyncEvent({
    detail: 'Supabase request failed with 401.',
    domain: 'customer-orders',
    entityId: 'MYD-1',
    level: 'error',
    message: 'Pedido MYD-1 no pudo sincronizarse.',
    now,
  });

  assert.equal(event.createdAt, '2026-05-21T15:00:00.000Z');
  assert.equal(event.domain, 'customer-orders');
  assert.equal(event.entityId, 'MYD-1');
  assert.equal(event.level, 'error');
  assert.equal(event.message, 'Pedido MYD-1 no pudo sincronizarse.');
  assert.equal(event.detail, 'Supabase request failed with 401.');
});

test('sync errors are converted to readable text', () => {
  assert.equal(getReadableSyncError(new Error('Sin internet')), 'Sin internet');
  assert.equal(getReadableSyncError('Permiso denegado'), 'Permiso denegado');
  assert.equal(
    getReadableSyncError(null),
    'No se pudo sincronizar. Revisa la conexion o los permisos de Supabase.',
  );
});

test('customer order sync retries only transient failures', () => {
  assert.equal(isRetryableCustomerOrderSyncError(new Error('Network request failed')), true);
  assert.equal(isRetryableCustomerOrderSyncError(new Error('Supabase request failed with 503.')), true);
  assert.equal(isRetryableCustomerOrderSyncError(new Error('upstream unavailable (status 503)')), true);
  assert.equal(isRetryableCustomerOrderSyncError(new Error('Request timed out')), true);
  assert.equal(isRetryableCustomerOrderSyncError(new Error('not_enough_stock')), false);
  assert.equal(isRetryableCustomerOrderSyncError(new Error('invalid_discount')), false);
  assert.equal(isRetryableCustomerOrderSyncError(new Error('duplicate_payment_operation_number')), false);
  assert.equal(isRetryableCustomerOrderSyncError(new Error('Supabase request failed with 401.')), false);
});
