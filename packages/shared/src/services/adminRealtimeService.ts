import {
  adminRealtimeTables,
  createRealtimeHeartbeatMessage,
  createRealtimeJoinMessage,
  createSupabaseRealtimeUrl,
  getRealtimePostgresChangeTable,
  parseRealtimeMessage,
  type RealtimeTable,
} from '../utils/supabaseRealtime';
import {
  isSupabaseConfigured,
  loadSupabaseSession,
  supabaseConfig,
} from './supabaseClient';

type AdminRealtimeStatus = 'connected' | 'connecting' | 'disabled' | 'error';

type SubscribeAdminRealtimeOptions = {
  onApprovalsChanged?: () => void;
  onClaimsChanged?: () => void;
  onConfigChanged?: () => void;
  onFinanceChanged?: () => void;
  onInventoryChanged?: () => void;
  onOrdersChanged: () => void;
  onPermissionsChanged?: () => void;
  onPresenceChanged?: () => void;
  onProductsChanged: () => void;
  onReportsChanged?: () => void;
  onSyncChanged?: () => void;
  onStatusChange?: (status: AdminRealtimeStatus) => void;
};

type AdminRealtimeUnsubscribe = () => void;

const HEARTBEAT_INTERVAL_MS = 25000;
const orderTables = new Set<RealtimeTable>([
  'orders',
  'order_courier_history',
  'order_payment_history',
  'order_status_history',
]);
const productTables = new Set<RealtimeTable>(['products']);
const inventoryTables = new Set<RealtimeTable>([
  'inventory_lots',
  'inventory_purchases',
  'products',
  'stock_movements',
]);
const financeTables = new Set<RealtimeTable>([
  'cash_closures',
  'cash_shifts',
  'digital_payment_ledger',
  'operating_expenses',
  'pos_receipts',
]);
const syncTables = new Set<RealtimeTable>([
  'admin_rpc_action_receipts',
  'audit_events',
  'cash_closures',
  'cash_shifts',
  'digital_payment_ledger',
  'inventory_lots',
  'inventory_purchases',
  'order_claims',
  'orders',
  'pos_receipts',
  'products',
  'report_snapshots',
  'stock_movements',
]);

const serializeMessage = (message: unknown) => JSON.stringify(message);

export const subscribeAdminRealtime = async ({
  onApprovalsChanged,
  onClaimsChanged,
  onConfigChanged,
  onFinanceChanged,
  onInventoryChanged,
  onOrdersChanged,
  onPermissionsChanged,
  onPresenceChanged,
  onProductsChanged,
  onReportsChanged,
  onSyncChanged,
  onStatusChange,
}: SubscribeAdminRealtimeOptions): Promise<AdminRealtimeUnsubscribe> => {
  if (!isSupabaseConfigured()) {
    onStatusChange?.('disabled');
    return () => undefined;
  }

  onStatusChange?.('connecting');

  const session = await loadSupabaseSession();
  const accessToken = session?.accessToken ?? supabaseConfig.anonKey;
  const socket = new WebSocket(createSupabaseRealtimeUrl({
    anonKey: supabaseConfig.anonKey,
    supabaseUrl: supabaseConfig.url,
  }));
  let refCounter = 1;
  let heartbeat: ReturnType<typeof setInterval> | undefined;
  let isClosed = false;
  const nextRef = () => String(refCounter += 1);
  const send = (message: unknown) => {
    if (socket.readyState === WebSocket.OPEN) {
      socket.send(serializeMessage(message));
    }
  };
  const joinTable = (table: RealtimeTable) => {
    send(createRealtimeJoinMessage({
      accessToken,
      ref: nextRef(),
      table,
    }));
  };

  socket.onopen = () => {
    if (isClosed) {
      return;
    }

    onStatusChange?.('connected');
    adminRealtimeTables.forEach(joinTable);
    heartbeat = setInterval(() => {
      send(createRealtimeHeartbeatMessage(nextRef()));
    }, HEARTBEAT_INTERVAL_MS);
  };

  socket.onmessage = (event) => {
    const message = parseRealtimeMessage(event.data);
    const table = getRealtimePostgresChangeTable(message);

    if (!table) {
      return;
    }

    if (orderTables.has(table)) {
      onOrdersChanged();
    }

    if (productTables.has(table)) {
      onProductsChanged();
    }

    if (table === 'approval_requests') {
      onApprovalsChanged?.();
    }

    if (table === 'order_claims') {
      onClaimsChanged?.();
    }

    if (financeTables.has(table)) {
      onFinanceChanged?.();
    }

    if (inventoryTables.has(table)) {
      onInventoryChanged?.();
    }

    if (table === 'admin_permission_overrides' || table === 'admin_users') {
      onPermissionsChanged?.();
    }

    if (table === 'admin_presence' || table === 'admin_record_locks') {
      onPresenceChanged?.();
    }

    if (table === 'admin_remote_config') {
      onConfigChanged?.();
    }

    if (table === 'report_snapshots') {
      onReportsChanged?.();
    }

    if (syncTables.has(table)) {
      onSyncChanged?.();
    }
  };

  socket.onerror = () => {
    if (!isClosed) {
      onStatusChange?.('error');
    }
  };

  socket.onclose = () => {
    if (heartbeat) {
      clearInterval(heartbeat);
    }

    if (!isClosed) {
      onStatusChange?.('disabled');
    }
  };

  return () => {
    isClosed = true;

    if (heartbeat) {
      clearInterval(heartbeat);
    }

    socket.close();
  };
};
