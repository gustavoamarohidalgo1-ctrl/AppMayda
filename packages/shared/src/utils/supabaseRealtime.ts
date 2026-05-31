export type RealtimeTable =
  | 'admin_permission_overrides'
  | 'admin_presence'
  | 'admin_record_locks'
  | 'admin_remote_config'
  | 'admin_rpc_action_receipts'
  | 'admin_users'
  | 'approval_requests'
  | 'audit_events'
  | 'cash_closures'
  | 'cash_shifts'
  | 'digital_payment_ledger'
  | 'inventory_lots'
  | 'inventory_purchases'
  | 'orders'
  | 'order_claims'
  | 'order_courier_history'
  | 'order_payment_history'
  | 'order_status_history'
  | 'operating_expenses'
  | 'products'
  | 'pos_receipts'
  | 'report_snapshots'
  | 'stock_movements';

export const adminRealtimeTables = [
  'orders',
  'order_status_history',
  'order_courier_history',
  'order_payment_history',
  'products',
  'approval_requests',
  'order_claims',
  'stock_movements',
  'cash_closures',
  'cash_shifts',
  'inventory_purchases',
  'inventory_lots',
  'operating_expenses',
  'digital_payment_ledger',
  'pos_receipts',
  'admin_presence',
  'admin_record_locks',
  'admin_remote_config',
  'report_snapshots',
  'admin_permission_overrides',
  'admin_users',
  'audit_events',
  'admin_rpc_action_receipts',
] as const satisfies readonly RealtimeTable[];

export type RealtimeMessage = {
  event?: string;
  payload?: Record<string, unknown> & {
    data?: {
      table?: string;
      type?: string;
    };
    response?: {
      postgres_changes?: Array<{
        table: string;
      }>;
    };
  };
  ref?: string;
  topic?: string;
};

export const createSupabaseRealtimeUrl = ({
  anonKey,
  supabaseUrl,
}: {
  anonKey: string;
  supabaseUrl: string;
}) => {
  const websocketUrl = supabaseUrl
    .replace(/^https:/, 'wss:')
    .replace(/^http:/, 'ws:')
    .replace(/\/$/, '');

  return `${websocketUrl}/realtime/v1/websocket?apikey=${encodeURIComponent(anonKey)}&vsn=1.0.0`;
};

export const createRealtimeJoinMessage = ({
  accessToken,
  ref,
  table,
}: {
  accessToken: string;
  ref: string;
  table: RealtimeTable;
}): RealtimeMessage => ({
  event: 'phx_join',
  payload: {
    access_token: accessToken,
    config: {
      broadcast: { ack: false },
      postgres_changes: [
        {
          event: '*',
          schema: 'public',
          table,
        },
      ],
      presence: { key: '' },
    },
  },
  ref,
  topic: `realtime:public:${table}`,
});

export const createRealtimeHeartbeatMessage = (ref: string): RealtimeMessage => ({
  event: 'heartbeat',
  payload: {},
  ref,
  topic: 'phoenix',
});

export const parseRealtimeMessage = (rawMessage: unknown): RealtimeMessage | null => {
  if (typeof rawMessage !== 'string') {
    return null;
  }

  try {
    const parsedMessage = JSON.parse(rawMessage);

    if (!parsedMessage || typeof parsedMessage !== 'object') {
      return null;
    }

    return parsedMessage as RealtimeMessage;
  } catch {
    return null;
  }
};

export const isRealtimePostgresChangeMessage = (
  message: RealtimeMessage | null,
  table: RealtimeTable,
) => message?.event === 'postgres_changes' && message.payload?.data?.table === table;

export const getRealtimePostgresChangeTable = (
  message: RealtimeMessage | null,
): RealtimeTable | null => {
  if (message?.event !== 'postgres_changes') {
    return null;
  }

  const table = message.payload?.data?.table;

  return adminRealtimeTables.includes(table as RealtimeTable) ? table as RealtimeTable : null;
};
