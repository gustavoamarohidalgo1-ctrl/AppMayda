import assert from 'node:assert/strict';
import test from 'node:test';

import {
  reconcileCustomerOrderCreateSync,
  type SavedOrder,
  type SupabaseCustomerOrderStatus,
} from '../packages/shared/src/utils/customerOrderSync';

const queuedOrder: SavedOrder = {
  createdAt: '2026-05-21T15:00:00.000Z',
  customer: {
    address: 'Av. Central 123',
    addressReference: 'Piso 2',
    deliveryZoneId: 'standard',
    deliveryWindow: '18:00 - 19:00',
    name: 'Ana Flores',
    note: 'Sin bolsa',
    paymentTiming: 'now',
    phone: '987654321',
  },
  deliveryFee: 5,
  deliveryMethod: 'delivery',
  discount: 0,
  id: 'MYD-QUEUED-1',
  items: [
    {
      price: 20,
      productId: 'p-001',
      productName: 'Producto local',
      quantity: 1,
    },
  ],
  lastSyncAttemptAt: '2026-05-21T15:01:00.000Z',
  paymentMethod: 'Yape',
  paymentOperationNumber: '845219',
  paymentProofFileName: 'proof.jpg',
  paymentProofLocalUri: 'file:///payment-proofs/proof.jpg',
  paymentProofMimeType: 'image/jpeg',
  paymentProofSubmittedAt: '2026-05-21T15:02:00.000Z',
  paymentProofUploadStatus: 'queued',
  paymentStatus: 'pending',
  status: 'pending',
  subtotal: 20,
  syncError: 'Network request failed',
  syncStatus: 'queued',
  total: 25,
};

const confirmedRemoteOrder: SupabaseCustomerOrderStatus = {
  address_reference: 'Piso 2',
  client_created_at: queuedOrder.createdAt,
  created_at: '2026-05-21T15:03:00.000Z',
  customer_address: 'Av. Central 123',
  customer_name: 'Ana Flores',
  customer_phone: '987654321',
  delivery_fee: 6,
  delivery_method: 'delivery',
  delivery_window: '18:00 - 19:00',
  delivery_zone_id: 'express',
  discount_amount: 2,
  id: queuedOrder.id,
  items: [
    {
      price: 22,
      product_id: 'p-001',
      product_name: 'Producto confirmado',
      quantity: 1,
    },
  ],
  note: 'Sin bolsa',
  payment_method: 'Yape',
  payment_operation_number: '845219',
  payment_status: 'pending',
  payment_timing: 'now',
  status: 'pending',
  subtotal: 22,
  total: 26,
};

test('customer order create sync reconciles queued local order from outbox RPC result', () => {
  const { nextOrders, syncedOrder } = reconcileCustomerOrderCreateSync({
    orderId: queuedOrder.id,
    remoteOrder: confirmedRemoteOrder,
    storedOrders: [
      queuedOrder,
      {
        ...queuedOrder,
        id: 'MYD-OTHER',
        syncStatus: 'synced',
      },
    ],
    syncedAt: '2026-05-21T15:04:00.000Z',
  });

  assert.equal(nextOrders.length, 2);
  assert.equal(nextOrders[0].id, queuedOrder.id);
  assert.equal(syncedOrder.syncStatus, 'synced');
  assert.equal(syncedOrder.syncError, undefined);
  assert.equal(syncedOrder.lastSyncAttemptAt, '2026-05-21T15:04:00.000Z');
  assert.equal(syncedOrder.customer.deliveryZoneId, 'express');
  assert.equal(syncedOrder.deliveryFee, 6);
  assert.equal(syncedOrder.discount, 2);
  assert.equal(syncedOrder.subtotal, 22);
  assert.equal(syncedOrder.total, 26);
  assert.deepEqual(syncedOrder.items, [
    {
      price: 22,
      productId: 'p-001',
      productName: 'Producto confirmado',
      quantity: 1,
    },
  ]);
  assert.equal(syncedOrder.paymentProofLocalUri, queuedOrder.paymentProofLocalUri);
  assert.equal(syncedOrder.paymentProofUploadStatus, 'queued');
});

test('customer order create sync can restore a local order from remote response when storage was pruned', () => {
  const { nextOrders, syncedOrder } = reconcileCustomerOrderCreateSync({
    orderId: confirmedRemoteOrder.id,
    remoteOrder: confirmedRemoteOrder,
    storedOrders: [],
    syncedAt: '2026-05-21T15:04:00.000Z',
  });

  assert.equal(nextOrders.length, 1);
  assert.equal(nextOrders[0], syncedOrder);
  assert.equal(syncedOrder.id, confirmedRemoteOrder.id);
  assert.equal(syncedOrder.customer.phone, '987654321');
  assert.equal(syncedOrder.syncStatus, 'synced');
  assert.equal(syncedOrder.items[0].productName, 'Producto confirmado');
});
