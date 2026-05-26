import type { AdminOrder } from './adminOrderService';
import type { AppErrorEvent } from '../utils/errorMonitoring';
import type { AuditEvent } from './auditService';
import type { SavedOrder } from './orderService';
import type { StoredAdminBackupRecord } from './adminBackupService';
import {
  DEFAULT_PRIVACY_RETENTION_POLICY,
  applyLocalPrivacyRetention,
  createRetentionRpcPayload,
  type PrivacyRetentionCleanupSummary,
  type PrivacyRetentionPolicy,
} from '../utils/privacyRetention';
import { isSupabaseConfigured, supabaseFetch } from './supabaseClient';
import { readJsonStorage, writeJsonStorage } from './storageService';

const ADMIN_BACKUPS_STORAGE_KEY = '@appmayda/admin-backups';
const ADMIN_ORDERS_STORAGE_KEY = '@appmayda/admin-orders';
const APP_ERROR_EVENTS_STORAGE_KEY = '@appmayda/app-error-events';
const AUDIT_STORAGE_KEY = '@appmayda/audit-events';
const CUSTOMER_ORDERS_STORAGE_KEY = '@appmayda/customer-orders';

export type PrivacyRetentionCleanupResult = {
  adminOrders: AdminOrder[];
  appErrorEvents: AppErrorEvent[];
  auditEvents: AuditEvent[];
  backupRecords: StoredAdminBackupRecord[];
  summary: PrivacyRetentionCleanupSummary;
};

export const runPrivacyRetentionCleanup = async ({
  now = new Date(),
  policy = DEFAULT_PRIVACY_RETENTION_POLICY,
}: {
  now?: Date;
  policy?: PrivacyRetentionPolicy;
} = {}): Promise<PrivacyRetentionCleanupResult> => {
  const [
    adminOrders,
    appErrorEvents,
    auditEvents,
    backupRecords,
    customerOrders,
  ] = await Promise.all([
    readJsonStorage<AdminOrder[]>(ADMIN_ORDERS_STORAGE_KEY, []),
    readJsonStorage<AppErrorEvent[]>(APP_ERROR_EVENTS_STORAGE_KEY, []),
    readJsonStorage<AuditEvent[]>(AUDIT_STORAGE_KEY, []),
    readJsonStorage<StoredAdminBackupRecord[]>(ADMIN_BACKUPS_STORAGE_KEY, []),
    readJsonStorage<SavedOrder[]>(CUSTOMER_ORDERS_STORAGE_KEY, []),
  ]);

  const localResult = applyLocalPrivacyRetention({
    adminOrders,
    appErrorEvents,
    auditEvents,
    backupRecords,
    customerOrders,
    now,
    policy,
  });

  await Promise.all([
    writeJsonStorage(ADMIN_ORDERS_STORAGE_KEY, localResult.adminOrders),
    writeJsonStorage(APP_ERROR_EVENTS_STORAGE_KEY, localResult.appErrorEvents),
    writeJsonStorage(AUDIT_STORAGE_KEY, localResult.auditEvents),
    writeJsonStorage(ADMIN_BACKUPS_STORAGE_KEY, localResult.backupRecords),
    writeJsonStorage(CUSTOMER_ORDERS_STORAGE_KEY, localResult.customerOrders),
  ]);

  let remoteCleanupRequested = false;

  if (isSupabaseConfigured()) {
    remoteCleanupRequested = true;
    await supabaseFetch('rpc/run_privacy_retention_cleanup', {
      method: 'POST',
      body: {
        retention_input: createRetentionRpcPayload(policy),
      },
    }).catch(() => undefined);
  }

  return {
    adminOrders: localResult.adminOrders,
    appErrorEvents: localResult.appErrorEvents,
    auditEvents: localResult.auditEvents,
    backupRecords: localResult.backupRecords,
    summary: {
      ...localResult.summary,
      remoteCleanupRequested,
    },
  };
};
