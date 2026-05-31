import assert from 'node:assert/strict';
import test from 'node:test';

import {
  buildOfflineConflictCenterReport,
  createOfflineConflictRecordFromOutboxEntry,
  diffOfflineConflictFields,
  resolveOfflineConflictRecord,
} from '../packages/shared/src/utils/offlineConflictCenter';
import type { OutboxEntry } from '../packages/shared/src/utils/outbox';

const entry: OutboxEntry = {
  actionType: 'admin_product_patch',
  attemptCount: 2,
  conflictReason: 'product_changed_since_loaded',
  createdAt: '2026-05-30T09:00:00.000Z',
  entityId: 'prd-conflict',
  id: 'conflict-prd',
  localSnapshot: { price: 12, stock: 8 },
  nextAttemptAt: '2026-05-30T09:05:00.000Z',
  payload: { price: 12 },
  priority: 'high',
  remoteActor: 'dueno@mayda.local',
  remoteSnapshot: { price: 10, stock: 7 },
  remoteUpdatedAt: '2026-05-30T09:03:00.000Z',
  status: 'conflict',
  updatedAt: '2026-05-30T09:04:00.000Z',
};

test('offline conflict center compares local remote and merged fields', () => {
  const fieldDiffs = diffOfflineConflictFields(
    { price: 12, stock: 8 },
    { price: 10, stock: 8 },
    { price: 11, stock: 8 },
  );

  assert.equal(fieldDiffs.find((field) => field.field === 'price')?.hasConflict, true);
  assert.equal(fieldDiffs.find((field) => field.field === 'stock')?.hasConflict, false);
  assert.equal(fieldDiffs.find((field) => field.field === 'price')?.mergedValue, 11);
});

test('offline conflict records can resolve by merge and summarize status', () => {
  const record = createOfflineConflictRecordFromOutboxEntry(entry);
  const resolved = resolveOfflineConflictRecord({
    mergedData: { price: 11, stock: 8 },
    now: new Date('2026-05-30T09:06:00.000Z'),
    record,
    resolution: 'merge',
    resolvedBy: 'dueno@mayda.local',
  });
  const report = buildOfflineConflictCenterReport([record, resolved]);

  assert.equal(record.entityType, 'product');
  assert.equal(resolved.status, 'resolved');
  assert.deepEqual(resolved.selectedData, { price: 11, stock: 8 });
  assert.equal(report.summary.pendingCount, 1);
  assert.equal(report.summary.resolvedCount, 1);
  assert.equal(report.conflicts[0].status, 'pending');
});
