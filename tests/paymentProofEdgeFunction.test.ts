import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

const rootDir = path.resolve(__dirname, '..', '..');
const edgeFunction = fs.readFileSync(
  path.join(rootDir, 'supabase/functions/create-payment-proof-upload/index.ts'),
  'utf8',
);
const supabaseConfig = fs.readFileSync(path.join(rootDir, 'supabase/config.toml'), 'utf8');
const paymentProofService = fs.readFileSync(
  path.join(rootDir, 'packages/shared/src/services/paymentProofService.ts'),
  'utf8',
);
const customerCheckoutHook = fs.readFileSync(
  path.join(rootDir, 'src/hooks/customer/useCustomerCheckout.ts'),
  'utf8',
);
const outboxExecutorService = fs.readFileSync(
  path.join(rootDir, 'packages/shared/src/services/outboxExecutorService.ts'),
  'utf8',
);

test('payment proof upload uses a validated Edge Function signed URL', () => {
  assert.match(edgeFunction, /createSignedUploadUrl/);
  assert.match(edgeFunction, /assert_rpc_rate_limit/);
  assert.match(edgeFunction, /create_payment_proof_upload/);
  assert.match(edgeFunction, /normalizePhone\(order\.customer_phone\) !== phone/);
  assert.match(edgeFunction, /payment_proof_not_required/);
  assert.match(edgeFunction, /payment_proof_already_attached/);
  assert.match(edgeFunction, /idempotencyKey/);
  assert.match(edgeFunction, /alreadyUploaded/);
  assert.match(edgeFunction, /alreadyAttached/);
  assert.match(edgeFunction, /findStorageObject/);
  assert.match(edgeFunction, /SUPABASE_SERVICE_ROLE_KEY/);
  assert.match(supabaseConfig, /\[functions\.create-payment-proof-upload\]/);
  assert.match(supabaseConfig, /verify_jwt = false/);
});

test('customer app uploads proof bytes only to the returned signed URL', () => {
  assert.match(paymentProofService, /functions\/v1\/create-payment-proof-upload/);
  assert.match(paymentProofService, /method:\s*'PUT'/);
  assert.match(paymentProofService, /signedUpload\.objectPath/);
  assert.match(paymentProofService, /createPaymentProofUploadKey/);
  assert.match(paymentProofService, /isDuplicateStorageObjectError/);
  assert.match(paymentProofService, /alreadyUploaded/);
  assert.match(paymentProofService, /'X-AppMayda-Client-Id'/);
  assert.doesNotMatch(paymentProofService, /storage\/v1\/object\/\$\{PAYMENT_PROOF_BUCKET\}\/\$\{objectPath\}/);
  assert.match(outboxExecutorService, /customerPhone,\s*\n\s*fileName: proofPayload\.fileName/);
  assert.match(outboxExecutorService, /inFlightOutboxEntryIds/);
});

test('customer checkout saves the order before syncing payment proof bytes', () => {
  assert.doesNotMatch(customerCheckoutHook, /\buploadPaymentProofImage\b/);
  assert.match(customerCheckoutHook, /paymentProofLocalUri:\s*persistedPaymentProofImage\?\.uri/);
  assert.match(customerCheckoutHook, /saveOrderDraft\(savedOrder,[\s\S]*processOutboxQueue\(3\)/);
});
