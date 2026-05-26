import assert from 'node:assert/strict';
import test from 'node:test';

import {
  APPMAYDA_APP_VERSION,
  summarizeAppErrorEvents,
  type AppErrorEvent,
} from '../packages/shared/src/utils/errorMonitoring';

const events: AppErrorEvent[] = [
  {
    action: 'customer_order_create_failed',
    appSurface: 'customer',
    appVersion: APPMAYDA_APP_VERSION,
    createdAt: '2026-05-22T10:00:00.000Z',
    id: 'err-1',
    message: 'Network request failed',
    screen: 'checkout',
    severity: 'error',
  },
  {
    action: 'admin_user_update_failed',
    appSurface: 'admin',
    appVersion: APPMAYDA_APP_VERSION,
    createdAt: '2026-05-22T09:00:00.000Z',
    id: 'err-2',
    message: 'insufficient_admin_role',
    screen: 'team',
    severity: 'warning',
  },
];

test('app error summary keeps support-friendly totals by surface and severity', () => {
  const summary = summarizeAppErrorEvents(events);

  assert.equal(summary.total, 2);
  assert.equal(summary.unresolved, 1);
  assert.equal(summary.bySurface.customer, 1);
  assert.equal(summary.bySurface.admin, 1);
  assert.equal(summary.lastEventAt, '2026-05-22T10:00:00.000Z');
});
