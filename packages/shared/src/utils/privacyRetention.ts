import type { AdminOrder } from '../services/adminOrderService';
import type { StoredAdminBackupRecord } from '../services/adminBackupService';
import type { AuditEvent } from '../services/auditService';
import type { SavedOrder } from '../services/orderService';
import type { AdminReportSnapshot } from './adminPerformance';
import type { AppErrorEvent } from './errorMonitoring';

export type PrivacyRetentionPolicy = {
  appErrorDays: number;
  auditDays: number;
  backupDays: number;
  localBackupMinimum: number;
  paymentHistoryDays: number;
  paymentProofDays: number;
};

export type PrivacyRetentionCleanupSummary = {
  adminOrderProofsRedacted: number;
  appErrorEventsRemoved: number;
  auditEventsRemoved: number;
  backupsRemoved: number;
  customerOrderProofsRedacted: number;
  remoteCleanupRequested: boolean;
};

export type LocalPrivacyRetentionState = {
  adminOrders: AdminOrder[];
  appErrorEvents: AppErrorEvent[];
  auditEvents: AuditEvent[];
  backupRecords: StoredAdminBackupRecord[];
  customerOrders: SavedOrder[];
};

export type LocalPrivacyRetentionResult = LocalPrivacyRetentionState & {
  summary: PrivacyRetentionCleanupSummary;
};

export const DEFAULT_PRIVACY_RETENTION_POLICY: PrivacyRetentionPolicy = {
  appErrorDays: 30,
  auditDays: 365,
  backupDays: 45,
  localBackupMinimum: 3,
  paymentHistoryDays: 365,
  paymentProofDays: 180,
};

const MS_PER_DAY = 24 * 60 * 60 * 1000;

const getTimestamp = (value?: string) => {
  const timestamp = Date.parse(value ?? '');

  return Number.isNaN(timestamp) ? 0 : timestamp;
};

const isOlderThan = (value: string | undefined, now: Date, days: number) => {
  if (days <= 0) {
    return false;
  }

  const timestamp = getTimestamp(value);

  return timestamp > 0 && now.getTime() - timestamp >= days * MS_PER_DAY;
};

const redactAdminOrderProof = (order: AdminOrder): AdminOrder => ({
  ...order,
  paymentProofImageUrl: undefined,
});

const redactCustomerOrderProof = (order: SavedOrder): SavedOrder => ({
  ...order,
  paymentProofFileName: undefined,
  paymentProofImageUrl: undefined,
  paymentProofLocalUri: undefined,
  paymentProofMimeType: undefined,
  paymentProofUploadStatus: order.paymentProofUploadStatus === 'uploaded' ? 'uploaded' : order.paymentProofUploadStatus,
});

export const maskPhoneNumber = (value: string) => {
  const digits = value.replace(/\D/g, '');

  if (digits.length <= 3) {
    return '***';
  }

  return `${'*'.repeat(Math.max(3, digits.length - 3))}${digits.slice(-3)}`;
};

export const createPrivacySafeAdminReportSnapshot = (
  snapshot: AdminReportSnapshot,
): AdminReportSnapshot => ({
  ...snapshot,
  orders: snapshot.orders.map((order) => ({
    ...order,
    customerPhone: maskPhoneNumber(order.customerPhone),
  })),
});

export const applyLocalPrivacyRetention = ({
  adminOrders,
  appErrorEvents,
  auditEvents,
  backupRecords,
  customerOrders,
  now = new Date(),
  policy = DEFAULT_PRIVACY_RETENTION_POLICY,
}: LocalPrivacyRetentionState & {
  now?: Date;
  policy?: PrivacyRetentionPolicy;
}): LocalPrivacyRetentionResult => {
  const nextAppErrorEvents = appErrorEvents.filter((event) => !isOlderThan(event.createdAt, now, policy.appErrorDays));
  const nextAuditEvents = auditEvents.filter((event) => !isOlderThan(event.createdAt, now, policy.auditDays));
  const sortedBackups = [...backupRecords].sort((first, second) => getTimestamp(second.createdAt) - getTimestamp(first.createdAt));
  const nextBackupRecords = sortedBackups.filter(
    (record, index) => index < policy.localBackupMinimum || !isOlderThan(record.createdAt, now, policy.backupDays),
  );
  let adminOrderProofsRedacted = 0;
  let customerOrderProofsRedacted = 0;

  const nextAdminOrders = adminOrders.map((order) => {
    if (
      order.paymentProofImageUrl &&
      ['delivered', 'cancelled'].includes(order.status) &&
      ['verified', 'rejected', 'refunded'].includes(order.paymentStatus) &&
      isOlderThan(order.paymentProofSubmittedAt ?? order.createdAt, now, policy.paymentProofDays)
    ) {
      adminOrderProofsRedacted += 1;
      return redactAdminOrderProof(order);
    }

    return order;
  });

  const nextCustomerOrders = customerOrders.map((order) => {
    if (
      (order.paymentProofImageUrl || order.paymentProofLocalUri || order.paymentProofFileName) &&
      ['delivered', 'cancelled'].includes(order.status) &&
      ['verified', 'rejected', 'refunded'].includes(order.paymentStatus) &&
      isOlderThan(order.paymentProofSubmittedAt ?? order.createdAt, now, policy.paymentProofDays)
    ) {
      customerOrderProofsRedacted += 1;
      return redactCustomerOrderProof(order);
    }

    return order;
  });

  return {
    adminOrders: nextAdminOrders,
    appErrorEvents: nextAppErrorEvents,
    auditEvents: nextAuditEvents,
    backupRecords: nextBackupRecords,
    customerOrders: nextCustomerOrders,
    summary: {
      adminOrderProofsRedacted,
      appErrorEventsRemoved: appErrorEvents.length - nextAppErrorEvents.length,
      auditEventsRemoved: auditEvents.length - nextAuditEvents.length,
      backupsRemoved: backupRecords.length - nextBackupRecords.length,
      customerOrderProofsRedacted,
      remoteCleanupRequested: false,
    },
  };
};

export const createRetentionRpcPayload = (policy: PrivacyRetentionPolicy) => ({
  app_error_days: policy.appErrorDays,
  audit_days: policy.auditDays,
  backup_days: policy.backupDays,
  payment_history_days: policy.paymentHistoryDays,
  payment_proof_days: policy.paymentProofDays,
});
