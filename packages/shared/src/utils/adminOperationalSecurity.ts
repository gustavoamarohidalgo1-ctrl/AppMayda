export const ADMIN_LOGIN_LOCK_MAX_ATTEMPTS = 5;
export const ADMIN_LOGIN_ALERT_ATTEMPT_THRESHOLD = 3;
export const ADMIN_LOGIN_LOCK_DURATION_MS = 5 * 60 * 1000;
export const ADMIN_INACTIVITY_LOCK_MS = 15 * 60 * 1000;
export const ADMIN_SESSION_DURATION_MS = 8 * 60 * 60 * 1000;

export type AdminLoginLockState = {
  failedAttempts: number;
  lastFailedAt?: string;
  lockedUntil?: string;
};

export type AdminLoginLockStatus = {
  attemptsLeft: number;
  failedAttempts: number;
  isLocked: boolean;
  lockedUntil?: string;
  remainingMs: number;
};

export type AdminSessionExpiryStatus = {
  isExpired: boolean;
  label: string;
  remainingMs: number;
};

export type AdminInactivityStatus = {
  isLocked: boolean;
  label: string;
  remainingMs: number;
};

export type AdminSessionMetadata = {
  createdAt: string;
  expiresAt: string;
  sessionId: string;
};

export type StrongConfirmationAction =
  | 'approve_payment_refund'
  | 'approve_price_change'
  | 'approve_stock_adjustment'
  | 'archive_product'
  | 'cancel_order'
  | 'change_admin_role'
  | 'change_payment_status'
  | 'close_cash_day'
  | 'remove_admin_user'
  | 'restore_catalog'
  | 'restore_full_backup';

const actionPhrase: Record<StrongConfirmationAction, string> = {
  approve_payment_refund: 'APROBAR REEMBOLSO',
  approve_price_change: 'APROBAR PRECIO',
  approve_stock_adjustment: 'APROBAR STOCK',
  archive_product: 'ARCHIVAR',
  cancel_order: 'CANCELAR',
  change_admin_role: 'CAMBIAR ROL',
  change_payment_status: 'CAMBIAR PAGO',
  close_cash_day: 'CERRAR CAJA',
  remove_admin_user: 'QUITAR ACCESO',
  restore_catalog: 'RESTAURAR CATALOGO',
  restore_full_backup: 'RESTAURAR RESPALDO',
};

const parseTime = (value?: string) => {
  const timestamp = value ? Date.parse(value) : Number.NaN;

  return Number.isFinite(timestamp) ? timestamp : undefined;
};

const normalizeConfirmation = (value: string) => value.trim().replace(/\s+/g, ' ').toUpperCase();

const formatRemainingTime = (remainingMs: number) => {
  const totalMinutes = Math.max(0, Math.ceil(remainingMs / 60000));
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;

  if (hours <= 0) {
    return `${minutes} min`;
  }

  return `${hours} h ${minutes} min`;
};

export const getAdminLoginLockStatus = (
  state: AdminLoginLockState | null | undefined,
  now = new Date(),
): AdminLoginLockStatus => {
  const lockedUntilTimestamp = parseTime(state?.lockedUntil);
  const remainingMs = lockedUntilTimestamp ? Math.max(0, lockedUntilTimestamp - now.getTime()) : 0;
  const isLocked = remainingMs > 0;
  const failedAttempts =
    isLocked || !lockedUntilTimestamp ? Math.max(0, state?.failedAttempts ?? 0) : 0;

  return {
    attemptsLeft: Math.max(ADMIN_LOGIN_LOCK_MAX_ATTEMPTS - failedAttempts, 0),
    failedAttempts,
    isLocked,
    lockedUntil: isLocked ? state?.lockedUntil : undefined,
    remainingMs,
  };
};

export const shouldRaiseAdminLoginAttemptAlert = (status: AdminLoginLockStatus) =>
  status.isLocked || status.failedAttempts >= ADMIN_LOGIN_ALERT_ATTEMPT_THRESHOLD;

export const registerAdminLoginFailure = (
  state: AdminLoginLockState | null | undefined,
  now = new Date(),
): AdminLoginLockState => {
  const currentStatus = getAdminLoginLockStatus(state, now);
  const failedAttempts = currentStatus.isLocked
    ? ADMIN_LOGIN_LOCK_MAX_ATTEMPTS
    : currentStatus.failedAttempts + 1;
  const lockedUntil =
    failedAttempts >= ADMIN_LOGIN_LOCK_MAX_ATTEMPTS
      ? new Date(now.getTime() + ADMIN_LOGIN_LOCK_DURATION_MS).toISOString()
      : undefined;

  return {
    failedAttempts: Math.min(failedAttempts, ADMIN_LOGIN_LOCK_MAX_ATTEMPTS),
    lastFailedAt: now.toISOString(),
    lockedUntil,
  };
};

export const clearAdminLoginLock = (): AdminLoginLockState => ({
  failedAttempts: 0,
});

export const createAdminSessionMetadata = (
  now = new Date(),
  expiresAt = new Date(now.getTime() + ADMIN_SESSION_DURATION_MS),
): AdminSessionMetadata => {
  const timeSegment = now.getTime().toString(36);
  const randomSegment = Math.random().toString(36).slice(2, 10);

  return {
    createdAt: now.toISOString(),
    expiresAt: expiresAt.toISOString(),
    sessionId: `adm-${timeSegment}-${randomSegment}`,
  };
};

export const getAdminSessionExpiryStatus = (
  expiresAt: string | undefined,
  now = new Date(),
): AdminSessionExpiryStatus => {
  const expiresAtTimestamp = parseTime(expiresAt);

  if (!expiresAtTimestamp) {
    return {
      isExpired: false,
      label: 'Sesion sin expiracion visible',
      remainingMs: Number.POSITIVE_INFINITY,
    };
  }

  const remainingMs = expiresAtTimestamp - now.getTime();

  if (remainingMs <= 0) {
    return {
      isExpired: true,
      label: 'Sesion vencida',
      remainingMs: 0,
    };
  }

  return {
    isExpired: false,
    label: `Vence en ${formatRemainingTime(remainingMs)}`,
    remainingMs,
  };
};

export const getAdminInactivityStatus = (
  lastActivityAt: string | number | Date | undefined,
  now = new Date(),
): AdminInactivityStatus => {
  const lastActivityTimestamp =
    typeof lastActivityAt === 'number'
      ? lastActivityAt
      : lastActivityAt instanceof Date
        ? lastActivityAt.getTime()
        : parseTime(lastActivityAt);
  const elapsedMs = lastActivityTimestamp ? Math.max(0, now.getTime() - lastActivityTimestamp) : 0;
  const remainingMs = Math.max(0, ADMIN_INACTIVITY_LOCK_MS - elapsedMs);

  return {
    isLocked: remainingMs <= 0,
    label: remainingMs <= 0 ? 'Sesion bloqueada por inactividad' : `Inactividad: ${formatRemainingTime(remainingMs)}`,
    remainingMs,
  };
};

export const buildStrongConfirmationPhrase = (
  action: StrongConfirmationAction,
  targetLabel?: string,
) => {
  const normalizedTarget = targetLabel?.trim().replace(/\s+/g, ' ');

  return normalizedTarget ? `${actionPhrase[action]} ${normalizedTarget}` : actionPhrase[action];
};

export const isStrongConfirmationMatch = (input: string, expectedPhrase: string) =>
  normalizeConfirmation(input) === normalizeConfirmation(expectedPhrase);
