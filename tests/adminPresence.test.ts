import assert from 'node:assert/strict';
import test from 'node:test';

import {
  buildAdminPresenceCenter,
  createAdminPresence,
  createAdminRecordLock,
  getRecordLockWarning,
  isAdminPresenceStale,
  isRecordLockedByOther,
} from '../packages/shared/src/utils/adminPresence';

test('admin presence marks stale sessions and active collaborators', () => {
  const now = '2026-05-29T15:00:00.000Z';
  const activePresence = createAdminPresence({
    activeTab: 'orders',
    adminEmail: 'owner@appmayda.test',
    lastSeenAt: '2026-05-29T14:59:30.000Z',
    role: 'owner',
    status: 'active',
  });
  const stalePresence = createAdminPresence({
    activeTab: 'products',
    adminEmail: 'seller@appmayda.test',
    lastSeenAt: '2026-05-29T14:55:00.000Z',
    role: 'seller',
    status: 'idle',
  });

  assert.equal(isAdminPresenceStale(activePresence, now), false);
  assert.equal(isAdminPresenceStale(stalePresence, now), true);

  const center = buildAdminPresenceCenter({
    currentAdminEmail: 'owner@appmayda.test',
    now,
    presences: [activePresence, stalePresence],
  });

  assert.equal(center.summary.activeAdminCount, 1);
  assert.equal(center.summary.stalePresenceCount, 1);
});

test('record locks warn when another admin is editing the same entity', () => {
  const lock = createAdminRecordLock({
    acquiredAt: '2026-05-29T14:59:00.000Z',
    adminEmail: 'seller@appmayda.test',
    entityId: 'p-1',
    entityLabel: 'Arroz extra',
    entityType: 'product',
    expiresAt: '2026-05-29T15:02:00.000Z',
  });

  assert.equal(isRecordLockedByOther({
    currentAdminEmail: 'owner@appmayda.test',
    lock,
    now: '2026-05-29T15:00:00.000Z',
  }), true);
  assert.match(getRecordLockWarning({
    currentAdminEmail: 'owner@appmayda.test',
    lock,
    now: '2026-05-29T15:00:00.000Z',
  }) ?? '', /lo esta editando seller@appmayda.test/);

  const center = buildAdminPresenceCenter({
    currentAdminEmail: 'owner@appmayda.test',
    locks: [lock],
    now: '2026-05-29T15:00:00.000Z',
  });

  assert.equal(center.summary.blockingLockCount, 1);
  assert.equal(center.summary.staleLockCount, 0);
});
