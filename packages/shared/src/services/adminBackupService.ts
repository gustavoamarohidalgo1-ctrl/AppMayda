import {
  createAdminBackupPayload,
  shouldCreateAutomaticAdminBackup,
  type AdminBackupPayload,
  type AdminBackupSummary,
} from '../utils/adminBackup';
import type { AdminOrder } from './adminOrderService';
import type { AuditEvent } from './auditService';
import type { CashClosure } from './cashCloseService';
import type { CustomerProfile } from './customerProfileService';
import type { StockMovement } from './inventoryService';
import type { Category, Product } from '../types/shop';
import { isSupabaseConfigured, loadSupabaseSession, supabaseFetch } from './supabaseClient';
import { readJsonStorage, writeJsonStorage } from './storageService';

const ADMIN_BACKUPS_STORAGE_KEY = '@appmayda/admin-backups';
const ADMIN_PRODUCTS_STORAGE_KEY = '@appmayda/admin-products';
const ADMIN_CATEGORIES_STORAGE_KEY = '@appmayda/categories';
const ADMIN_ORDERS_STORAGE_KEY = '@appmayda/admin-orders';
const ADMIN_STOCK_MOVEMENTS_STORAGE_KEY = '@appmayda/stock-movements';
const ADMIN_AUDIT_EVENTS_STORAGE_KEY = '@appmayda/audit-events';
const ADMIN_CUSTOMER_PROFILES_STORAGE_KEY = '@appmayda/customer-profiles';
const ADMIN_CASH_CLOSURES_STORAGE_KEY = '@appmayda/cash-closures';
const MAX_STORED_BACKUPS = 10;

export type StoredAdminBackupRecord = {
  backup: AdminBackupPayload;
  createdAt: string;
  id: string;
  reason: string;
  summary: AdminBackupSummary;
};

type SupabaseBackupRun = {
  app_version?: string | null;
  created_at: string;
  id: string;
  payload: AdminBackupPayload;
  reason: string;
  summary: AdminBackupSummary;
};

const createStoredBackupId = () => {
  const timeSegment = Date.now().toString(36);
  const randomSegment = Math.random().toString(36).slice(2, 8);

  return `backup-${timeSegment}-${randomSegment}`;
};

const fromSupabaseBackupRun = (run: SupabaseBackupRun): StoredAdminBackupRecord => ({
  backup: run.payload,
  createdAt: run.created_at,
  id: run.id,
  reason: run.reason,
  summary: run.summary,
});

const sortBackupRecords = (records: StoredAdminBackupRecord[]) =>
  [...records].sort((first, second) => Date.parse(second.createdAt) - Date.parse(first.createdAt));

const dedupeBackupRecords = (records: StoredAdminBackupRecord[]) => {
  const seen = new Set<string>();

  return sortBackupRecords(records).filter((record) => {
    const key = `${record.reason}:${record.createdAt}:${record.summary.products}:${record.summary.orders}`;

    if (seen.has(key)) {
      return false;
    }

    seen.add(key);
    return true;
  });
};

export const loadStoredAdminBackups = async () => {
  const localRecords = await readJsonStorage<StoredAdminBackupRecord[]>(ADMIN_BACKUPS_STORAGE_KEY, []);

  if (!isSupabaseConfigured()) {
    return sortBackupRecords(localRecords);
  }

  try {
    const remoteRows = await supabaseFetch<SupabaseBackupRun[]>(
      'admin_backup_runs?select=id,created_at,reason,summary,payload,app_version&order=created_at.desc&limit=10',
    );
    const mergedRecords = dedupeBackupRecords([...remoteRows.map(fromSupabaseBackupRun), ...localRecords]).slice(
      0,
      MAX_STORED_BACKUPS,
    );

    await writeJsonStorage(ADMIN_BACKUPS_STORAGE_KEY, mergedRecords).catch(() => undefined);
    return mergedRecords;
  } catch {
    return sortBackupRecords(localRecords);
  }
};

const saveRemoteBackupRun = async (record: StoredAdminBackupRecord, deviceId?: string) => {
  if (!isSupabaseConfigured()) {
    return;
  }

  const session = await loadSupabaseSession();

  if (!session?.email) {
    return;
  }

  await supabaseFetch('admin_backup_runs', {
    method: 'POST',
    headers: { Prefer: 'return=minimal' },
    body: {
      actor_email: session.email,
      app_version: '1.0.0',
      created_at: record.createdAt,
      device_id: deviceId ?? '',
      payload: record.backup,
      reason: record.reason,
      status: 'completed',
      summary: record.summary,
    },
  }).catch(() => undefined);
};

export const saveStoredAdminBackup = async ({
  auditEvents,
  cashClosures,
  categories,
  customerProfiles,
  deviceId,
  orders,
  products,
  reason,
  stockMovements,
}: {
  auditEvents: AuditEvent[];
  cashClosures: CashClosure[];
  categories: Category[];
  customerProfiles: Record<string, CustomerProfile>;
  deviceId?: string;
  orders: AdminOrder[];
  products: Product[];
  reason: string;
  stockMovements: StockMovement[];
}) => {
  const backup = createAdminBackupPayload({
    auditEvents,
    cashClosures,
    categories,
    customerProfiles,
    orders,
    products,
    stockMovements,
  });
  const record: StoredAdminBackupRecord = {
    backup,
    createdAt: backup.createdAt,
    id: createStoredBackupId(),
    reason,
    summary: backup.summary,
  };
  const currentRecords = await loadStoredAdminBackups();
  const nextRecords = [record, ...currentRecords].slice(0, MAX_STORED_BACKUPS);

  await writeJsonStorage(ADMIN_BACKUPS_STORAGE_KEY, nextRecords);
  await saveRemoteBackupRun(record, deviceId);
  return record;
};

export const ensureAutomaticAdminBackup = async ({
  auditEvents,
  cashClosures,
  categories,
  customerProfiles,
  deviceId,
  orders,
  products,
  records,
  stockMovements,
}: {
  auditEvents: AuditEvent[];
  cashClosures: CashClosure[];
  categories: Category[];
  customerProfiles: Record<string, CustomerProfile>;
  deviceId?: string;
  orders: AdminOrder[];
  products: Product[];
  records: StoredAdminBackupRecord[];
  stockMovements: StockMovement[];
}) => {
  if (!shouldCreateAutomaticAdminBackup(records)) {
    return null;
  }

  return saveStoredAdminBackup({
    auditEvents,
    cashClosures,
    categories,
    customerProfiles,
    deviceId,
    orders,
    products,
    reason: 'automatic_daily_snapshot',
    stockMovements,
  });
};

export const restoreLocalAdminBackupPayload = async (payload: AdminBackupPayload) => {
  await Promise.all([
    writeJsonStorage(ADMIN_PRODUCTS_STORAGE_KEY, payload.products),
    writeJsonStorage(ADMIN_CATEGORIES_STORAGE_KEY, payload.categories),
    writeJsonStorage(ADMIN_ORDERS_STORAGE_KEY, payload.orders),
    writeJsonStorage(ADMIN_STOCK_MOVEMENTS_STORAGE_KEY, payload.stockMovements),
    writeJsonStorage(ADMIN_AUDIT_EVENTS_STORAGE_KEY, payload.auditEvents),
    writeJsonStorage(ADMIN_CUSTOMER_PROFILES_STORAGE_KEY, payload.customerProfiles),
    writeJsonStorage(ADMIN_CASH_CLOSURES_STORAGE_KEY, payload.cashClosures),
  ]);

  return payload.summary;
};
