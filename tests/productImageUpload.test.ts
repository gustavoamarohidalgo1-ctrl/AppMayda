import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

const rootDir = process.cwd();
const productImageService = fs.readFileSync(
  path.join(rootDir, 'packages/shared/src/services/productImageService.ts'),
  'utf8',
);
const productImageFunction = fs.readFileSync(
  path.join(rootDir, 'supabase/functions/create-product-image-upload/index.ts'),
  'utf8',
);
const supabaseConfig = fs.readFileSync(path.join(rootDir, 'supabase/config.toml'), 'utf8');
const schema = fs.readFileSync(path.join(rootDir, 'database/supabase-schema.sql'), 'utf8');

test('product images use signed upload URLs and orphan cleanup RPC', () => {
  assert.match(productImageService, /functions\/v1\/create-product-image-upload/);
  assert.match(productImageService, /signedUpload\.signedUrl/);
  assert.match(productImageService, /rpc\/cleanup_orphan_product_images/);
  assert.doesNotMatch(productImageService, /storage\/v1\/object\/\$\{PRODUCT_IMAGE_BUCKET\}/);
  assert.match(productImageFunction, /createSignedUploadUrl/);
  assert.match(productImageFunction, /assert_rpc_rate_limit/);
  assert.match(productImageFunction, /insufficient_admin_permission/);
  assert.match(supabaseConfig, /\[functions\.create-product-image-upload\]/);
  assert.match(schema, /create or replace function public\.cleanup_orphan_product_images/);
});
