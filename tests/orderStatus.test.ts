import assert from 'node:assert/strict';
import test from 'node:test';

import { canTransitionOrderStatus, getNextOperationalOrderStatus } from '../packages/shared/src/utils/orderStatus';

test('order status transitions allow only the operational path', () => {
  assert.equal(canTransitionOrderStatus('pending', 'confirmed'), true);
  assert.equal(canTransitionOrderStatus('confirmed', 'ready'), true);
  assert.equal(canTransitionOrderStatus('ready', 'delivered'), true);
  assert.equal(canTransitionOrderStatus('pending', 'ready'), false);
  assert.equal(canTransitionOrderStatus('delivered', 'cancelled'), false);
});

test('order status can stay unchanged and can cancel before delivery', () => {
  assert.equal(canTransitionOrderStatus('pending', 'pending'), true);
  assert.equal(canTransitionOrderStatus('pending', 'cancelled'), true);
  assert.equal(canTransitionOrderStatus('confirmed', 'cancelled'), true);
  assert.equal(canTransitionOrderStatus('ready', 'cancelled'), true);
});

test('next operational status stops after delivery or cancellation', () => {
  assert.equal(getNextOperationalOrderStatus('pending'), 'confirmed');
  assert.equal(getNextOperationalOrderStatus('confirmed'), 'ready');
  assert.equal(getNextOperationalOrderStatus('ready'), 'delivered');
  assert.equal(getNextOperationalOrderStatus('delivered'), null);
  assert.equal(getNextOperationalOrderStatus('cancelled'), null);
});
