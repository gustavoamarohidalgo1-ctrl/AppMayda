import assert from 'node:assert/strict';
import test from 'node:test';

import {
  createCashClosureRpcBody,
  syncCashCloseRpc,
  syncOrderStatusRpc,
  syncPaymentStatusRpc,
  syncStockAdjustmentRpc,
  type AdminRpcSyncDependencies,
} from '../packages/shared/src/utils/adminRpcSync';

const createMockDependencies = ({
  configured = true,
  shouldFail = false,
}: {
  configured?: boolean;
  shouldFail?: boolean;
} = {}) => {
  const rpcCalls: Array<{ body?: unknown; path: string }> = [];
  const queuedEntries: unknown[] = [];
  const syncEvents: unknown[] = [];
  const dependencies: AdminRpcSyncDependencies = {
    enqueueOutbox: async (entry) => {
      queuedEntries.push(entry);
    },
    isSupabaseConfigured: () => configured,
    recordSyncEvent: async (event) => {
      syncEvents.push(event);
    },
    rpcFetch: async (path, options) => {
      rpcCalls.push({ body: options?.body, path });

      if (shouldFail) {
        throw new Error('RPC failed');
      }
    },
  };

  return {
    dependencies,
    queuedEntries,
    rpcCalls,
    syncEvents,
  };
};

test('admin RPC sync calls change_order_status with stable payload', async () => {
  const { dependencies, queuedEntries, rpcCalls } = createMockDependencies();
  const result = await syncOrderStatusRpc(
    { clientActionId: 'act-status-1', orderId: 'MYD-1', status: 'confirmed' },
    dependencies,
  );

  assert.equal(result.mode, 'remote');
  assert.equal(rpcCalls[0].path, 'rpc/change_order_status');
  assert.deepEqual(rpcCalls[0].body, {
    client_action_id_input: 'act-status-1',
    order_id_input: 'MYD-1',
    status_input: 'confirmed',
  });
  assert.equal(queuedEntries.length, 0);
});

test('admin RPC sync queues order status fallback when Supabase fails', async () => {
  const { dependencies, queuedEntries, syncEvents } = createMockDependencies({ shouldFail: true });
  const result = await syncOrderStatusRpc(
    { clientActionId: 'act-status-2', orderId: 'MYD-2', status: 'cancelled' },
    dependencies,
  );

  assert.equal(result.mode, 'queued');
  assert.equal(result.error, 'RPC failed');
  assert.deepEqual(queuedEntries[0], {
    actionType: 'admin_order_status_change',
    entityId: 'MYD-2',
    payload: {
      clientActionId: 'act-status-2',
      orderId: 'MYD-2',
      status: 'cancelled',
    },
    operationId: 'act-status-2',
    priority: 'high',
  });
  assert.equal(syncEvents.length, 1);
});

test('admin RPC sync calls payment status RPC with note and queues fallback', async () => {
  const success = createMockDependencies();
  await syncPaymentStatusRpc(
    {
      clientActionId: 'act-payment-1',
      note: 'Operacion validada',
      orderId: 'MYD-3',
      paymentStatus: 'verified',
    },
    success.dependencies,
  );

  assert.equal(success.rpcCalls[0].path, 'rpc/change_order_payment_status');
  assert.deepEqual(success.rpcCalls[0].body, {
    client_action_id_input: 'act-payment-1',
    note_input: 'Operacion validada',
    order_id_input: 'MYD-3',
    payment_status_input: 'verified',
  });

  const failure = createMockDependencies({ shouldFail: true });
  const result = await syncPaymentStatusRpc(
    {
      clientActionId: 'act-payment-2',
      note: 'No coincide',
      orderId: 'MYD-4',
      paymentStatus: 'rejected',
    },
    failure.dependencies,
  );

  assert.equal(result.mode, 'queued');
  assert.deepEqual(failure.queuedEntries[0], {
    actionType: 'admin_payment_status_change',
    entityId: 'MYD-4',
    operationId: 'act-payment-2',
    payload: {
      clientActionId: 'act-payment-2',
      note: 'No coincide',
      orderId: 'MYD-4',
      paymentStatus: 'rejected',
    },
    priority: 'high',
  });
});

test('admin RPC sync treats payment review status as high priority', async () => {
  const failure = createMockDependencies({ shouldFail: true });
  const result = await syncPaymentStatusRpc(
    {
      clientActionId: 'act-payment-review',
      note: 'Comprobante duplicado',
      orderId: 'MYD-5',
      paymentStatus: 'review_required',
    },
    failure.dependencies,
  );

  assert.equal(result.mode, 'queued');
  assert.deepEqual(failure.queuedEntries[0], {
    actionType: 'admin_payment_status_change',
    entityId: 'MYD-5',
    operationId: 'act-payment-review',
    payload: {
      clientActionId: 'act-payment-review',
      note: 'Comprobante duplicado',
      orderId: 'MYD-5',
      paymentStatus: 'review_required',
    },
    priority: 'high',
  });
});

test('admin RPC sync calls adjust_stock and queues fallback on errors', async () => {
  const success = createMockDependencies();
  await syncStockAdjustmentRpc(
    {
      clientActionId: 'act-stock-1',
      productId: 'p-001',
      productName: 'Arroz',
      quantityDelta: 4,
      reason: 'Entrada',
    },
    success.dependencies,
  );

  assert.equal(success.rpcCalls[0].path, 'rpc/adjust_stock');
  assert.deepEqual(success.rpcCalls[0].body, {
    client_action_id_input: 'act-stock-1',
    product_id_input: 'p-001',
    quantity_delta: 4,
    reason_input: 'Entrada',
  });

  const failure = createMockDependencies({ shouldFail: true });
  const result = await syncStockAdjustmentRpc(
    {
      clientActionId: 'act-stock-2',
      productId: 'p-001',
      productName: 'Arroz',
      quantityDelta: -1,
      reason: 'Merma',
    },
    failure.dependencies,
  );

  assert.equal(result.mode, 'queued');
  assert.deepEqual(failure.queuedEntries[0], {
    actionType: 'admin_stock_adjustment',
    entityId: 'p-001',
    payload: {
      clientActionId: 'act-stock-2',
      productId: 'p-001',
      productName: 'Arroz',
      quantityDelta: -1,
      reason: 'Merma',
    },
    operationId: 'act-stock-2',
    priority: 'high',
  });
});

test('admin RPC sync builds close_cash_day body and queues closure fallback', async () => {
  const closure = {
    businessDate: '2026-05-21',
    clientActionId: 'act-cash-1',
    closedAt: '2026-05-21T23:00:00.000Z',
    countedTotal: 98,
    difference: -2,
    expectedTotal: 100,
    id: 'cash-2026-05-21',
    notes: 'Falto sencillo',
    payments: [
      {
        countedTotal: 98,
        difference: -2,
        expectedTotal: 100,
        method: 'Efectivo',
      },
    ],
  };
  const success = createMockDependencies();

  await syncCashCloseRpc(closure, success.dependencies);

  assert.equal(success.rpcCalls[0].path, 'rpc/close_cash_day');
  assert.deepEqual(success.rpcCalls[0].body, createCashClosureRpcBody(closure));

  const failure = createMockDependencies({ shouldFail: true });
  const result = await syncCashCloseRpc(closure, failure.dependencies);

  assert.equal(result.mode, 'queued');
  assert.deepEqual(failure.queuedEntries[0], {
    actionType: 'admin_cash_close',
    entityId: 'cash-2026-05-21',
    operationId: 'act-cash-1',
    payload: closure,
    priority: 'high',
  });
});
