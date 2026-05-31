import assert from 'node:assert/strict';
import test from 'node:test';

import {
  createRealtimeHeartbeatMessage,
  createRealtimeJoinMessage,
  createSupabaseRealtimeUrl,
  getRealtimePostgresChangeTable,
  isRealtimePostgresChangeMessage,
  parseRealtimeMessage,
  adminRealtimeTables,
} from '../packages/shared/src/utils/supabaseRealtime';

test('supabase realtime url uses websocket protocol and anon key', () => {
  assert.equal(
    createSupabaseRealtimeUrl({
      anonKey: 'anon key',
      supabaseUrl: 'https://project.supabase.co/',
    }),
    'wss://project.supabase.co/realtime/v1/websocket?apikey=anon%20key&vsn=1.0.0',
  );
});

test('supabase realtime join message subscribes to a public table', () => {
  const message = createRealtimeJoinMessage({
    accessToken: 'token',
    ref: '2',
    table: 'orders',
  });

  assert.equal(message.event, 'phx_join');
  assert.equal(message.topic, 'realtime:public:orders');
  assert.equal(message.ref, '2');
});

test('supabase realtime parser detects postgres table changes', () => {
  const parsedMessage = parseRealtimeMessage(JSON.stringify({
    event: 'postgres_changes',
    payload: {
      data: {
        table: 'products',
        type: 'UPDATE',
      },
    },
  }));

  assert.equal(isRealtimePostgresChangeMessage(parsedMessage, 'products'), true);
  assert.equal(getRealtimePostgresChangeTable(parsedMessage), 'products');
  assert.equal(isRealtimePostgresChangeMessage(parsedMessage, 'orders'), false);
  assert.equal(parseRealtimeMessage('not-json'), null);
  assert.deepEqual(createRealtimeHeartbeatMessage('3'), {
    event: 'heartbeat',
    payload: {},
    ref: '3',
    topic: 'phoenix',
  });
});

test('admin realtime table list covers multi-admin operational domains', () => {
  assert.equal(adminRealtimeTables.includes('approval_requests'), true);
  assert.equal(adminRealtimeTables.includes('order_claims'), true);
  assert.equal(adminRealtimeTables.includes('admin_permission_overrides'), true);
  assert.equal(adminRealtimeTables.includes('inventory_lots'), true);
  assert.equal(adminRealtimeTables.includes('cash_shifts'), true);
  assert.equal(adminRealtimeTables.includes('stock_movements'), true);
  assert.equal(adminRealtimeTables.includes('products'), true);
  assert.equal(adminRealtimeTables.includes('admin_presence'), true);
  assert.equal(adminRealtimeTables.includes('admin_record_locks'), true);
  assert.equal(adminRealtimeTables.includes('admin_remote_config'), true);
  assert.equal(adminRealtimeTables.includes('pos_receipts'), true);
  assert.equal(adminRealtimeTables.includes('report_snapshots'), true);
});
