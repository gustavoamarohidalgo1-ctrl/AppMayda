import assert from 'node:assert/strict';
import test from 'node:test';

import { createCustomerOrderRpcInput } from '../packages/shared/src/utils/customerOrderPayload';

const baseOrder = {
  createdAt: '2026-05-21T15:00:00.000Z',
  customer: {
    address: 'Av. Central 123',
    addressReference: '',
    deliveryZoneId: '',
    deliveryWindow: '',
    name: 'Mayda Flores',
    note: '',
    paymentTiming: 'onDelivery' as const,
    phone: '987654321',
  },
  deliveryMethod: 'delivery' as const,
  id: 'MYD-TEST-001',
  items: [
    {
      productId: 'p-001',
      quantity: 2,
    },
  ],
  paymentMethod: 'Yape' as const,
};

test('customer order RPC payload keeps the stable Supabase contract', () => {
  const payload = createCustomerOrderRpcInput({
    ...baseOrder,
    couponCode: 'MAYDA5',
    deliveryFee: 5,
    discount: 5,
    paymentOperationNumber: '845219',
    paymentProofImageUrl: 'MYD-TEST-001/proof.jpg',
    paymentProofSubmittedAt: '2026-05-21T15:05:00.000Z',
  });

  assert.equal(payload.id, 'MYD-TEST-001');
  assert.equal(payload.customer_name, 'Mayda Flores');
  assert.equal(payload.customer_phone, '987654321');
  assert.equal(payload.delivery_zone_id, 'standard');
  assert.equal(payload.delivery_window, null);
  assert.equal(payload.note, null);
  assert.equal(payload.coupon_code, 'MAYDA5');
  assert.equal(payload.delivery_fee, 5);
  assert.equal(payload.discount_amount, 5);
  assert.equal(payload.payment_status, 'pending');
  assert.equal(payload.payment_operation_number, '845219');
  assert.equal(payload.payment_proof_image_url, 'MYD-TEST-001/proof.jpg');
  assert.equal(payload.payment_proof_submitted_at, '2026-05-21T15:05:00.000Z');
  assert.equal(payload.created_at, '2026-05-21T15:00:00.000Z');
  assert.deepEqual(payload.items, [{ product_id: 'p-001', quantity: 2 }]);
});

test('customer order RPC payload sends zero totals and null coupon by default', () => {
  const payload = createCustomerOrderRpcInput(baseOrder);

  assert.equal(payload.coupon_code, null);
  assert.equal(payload.delivery_fee, 0);
  assert.equal(payload.discount_amount, 0);
  assert.equal(payload.payment_operation_number, null);
  assert.equal(payload.payment_proof_image_url, null);
  assert.equal(payload.payment_proof_submitted_at, null);
});

test('customer order RPC payload always starts payment status pending', () => {
  const payload = createCustomerOrderRpcInput({
    ...baseOrder,
    paymentStatus: 'verified',
  });

  assert.equal(payload.payment_status, 'pending');
});

test('customer order RPC payload does not send local proof file URIs to Supabase', () => {
  const payload = createCustomerOrderRpcInput({
    ...baseOrder,
    paymentProofImageUrl: 'file:///local/payment-proofs/MYD-1.jpg',
    paymentProofSubmittedAt: '2026-05-21T15:05:00.000Z',
  });

  assert.equal(payload.payment_proof_image_url, null);
  assert.equal(payload.payment_proof_submitted_at, '2026-05-21T15:05:00.000Z');
});

test('customer order RPC payload normalizes Supabase proof URLs to private object paths', () => {
  const payload = createCustomerOrderRpcInput({
    ...baseOrder,
    paymentProofImageUrl: 'https://project.supabase.co/storage/v1/object/public/payment-proofs/MYD-1/proof.jpg',
    paymentProofSubmittedAt: '2026-05-21T15:05:00.000Z',
  });

  assert.equal(payload.payment_proof_image_url, 'MYD-1/proof.jpg');
});

test('customer order RPC payload does not persist arbitrary public proof URLs', () => {
  const payload = createCustomerOrderRpcInput({
    ...baseOrder,
    paymentProofImageUrl: 'https://example.com/proof.jpg',
    paymentProofSubmittedAt: '2026-05-21T15:05:00.000Z',
  });

  assert.equal(payload.payment_proof_image_url, null);
});
