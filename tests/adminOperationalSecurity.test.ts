import assert from 'node:assert/strict';
import test from 'node:test';

import {
  ADMIN_LOGIN_LOCK_DURATION_MS,
  ADMIN_LOGIN_LOCK_MAX_ATTEMPTS,
  buildStrongConfirmationPhrase,
  clearAdminLoginLock,
  createAdminSessionMetadata,
  getAdminInactivityStatus,
  getAdminLoginLockStatus,
  getAdminSessionExpiryStatus,
  isStrongConfirmationMatch,
  registerAdminLoginFailure,
  shouldRaiseAdminLoginAttemptAlert,
} from '../packages/shared/src/utils/adminOperationalSecurity';

test('admin login lockout starts after repeated failed attempts', () => {
  const now = new Date('2026-05-21T10:00:00.000Z');
  let lockState = clearAdminLoginLock();

  for (let attempt = 0; attempt < ADMIN_LOGIN_LOCK_MAX_ATTEMPTS; attempt += 1) {
    lockState = registerAdminLoginFailure(lockState, now);
  }

  const status = getAdminLoginLockStatus(lockState, now);

  assert.equal(status.isLocked, true);
  assert.equal(status.failedAttempts, ADMIN_LOGIN_LOCK_MAX_ATTEMPTS);
  assert.equal(status.remainingMs, ADMIN_LOGIN_LOCK_DURATION_MS);
  assert.equal(shouldRaiseAdminLoginAttemptAlert(status), true);
});

test('admin session expiry status is visible and expires at the configured time', () => {
  const now = new Date('2026-05-21T10:00:00.000Z');
  const metadata = createAdminSessionMetadata(now, new Date('2026-05-21T18:00:00.000Z'));

  assert.equal(metadata.createdAt, now.toISOString());
  assert.match(metadata.sessionId, /^adm-/);
  assert.equal(getAdminSessionExpiryStatus(metadata.expiresAt, now).isExpired, false);
  assert.equal(getAdminSessionExpiryStatus(metadata.expiresAt, new Date('2026-05-21T18:00:01.000Z')).isExpired, true);
  assert.equal(getAdminInactivityStatus(new Date('2026-05-21T10:00:00.000Z'), new Date('2026-05-21T10:14:00.000Z')).isLocked, false);
  assert.equal(getAdminInactivityStatus(new Date('2026-05-21T10:00:00.000Z'), new Date('2026-05-21T10:15:01.000Z')).isLocked, true);
});

test('strong confirmations require the exact action phrase and target', () => {
  const phrase = buildStrongConfirmationPhrase('delete_product', 'Arroz familiar');

  assert.equal(phrase, 'ELIMINAR Arroz familiar');
  assert.equal(isStrongConfirmationMatch(' eliminar   arroz familiar ', phrase), true);
  assert.equal(isStrongConfirmationMatch('ELIMINAR', phrase), false);
  assert.equal(buildStrongConfirmationPhrase('restore_catalog', '2 PRODUCTOS'), 'RESTAURAR CATALOGO 2 PRODUCTOS');
  assert.equal(buildStrongConfirmationPhrase('restore_full_backup', '1 PRODUCTOS'), 'RESTAURAR RESPALDO 1 PRODUCTOS');
  assert.equal(buildStrongConfirmationPhrase('close_cash_day', '2026-05-21'), 'CERRAR CAJA 2026-05-21');
  assert.equal(buildStrongConfirmationPhrase('change_payment_status', 'MYD-1'), 'CAMBIAR PAGO MYD-1');
});
