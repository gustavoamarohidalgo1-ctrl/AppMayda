import {
  createRealtimeHeartbeatMessage,
  createRealtimeJoinMessage,
  createSupabaseRealtimeUrl,
  isRealtimePostgresChangeMessage,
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
  onOrdersChanged: () => void;
  onProductsChanged: () => void;
  onStatusChange?: (status: AdminRealtimeStatus) => void;
};

type AdminRealtimeUnsubscribe = () => void;

const HEARTBEAT_INTERVAL_MS = 25000;

const serializeMessage = (message: unknown) => JSON.stringify(message);

export const subscribeAdminRealtime = async ({
  onOrdersChanged,
  onProductsChanged,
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
    joinTable('orders');
    joinTable('order_courier_history');
    joinTable('order_payment_history');
    joinTable('order_status_history');
    joinTable('products');
    heartbeat = setInterval(() => {
      send(createRealtimeHeartbeatMessage(nextRef()));
    }, HEARTBEAT_INTERVAL_MS);
  };

  socket.onmessage = (event) => {
    const message = parseRealtimeMessage(event.data);

    if (isRealtimePostgresChangeMessage(message, 'orders')) {
      onOrdersChanged();
    }

    if (isRealtimePostgresChangeMessage(message, 'order_status_history')) {
      onOrdersChanged();
    }

    if (isRealtimePostgresChangeMessage(message, 'order_courier_history')) {
      onOrdersChanged();
    }

    if (isRealtimePostgresChangeMessage(message, 'order_payment_history')) {
      onOrdersChanged();
    }

    if (isRealtimePostgresChangeMessage(message, 'products')) {
      onProductsChanged();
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
