export type RealtimeTable =
  | 'orders'
  | 'order_courier_history'
  | 'order_payment_history'
  | 'order_status_history'
  | 'products';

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
