import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

const rootDir = process.cwd();
const orderClaimService = fs.readFileSync(
  path.join(rootDir, 'packages/shared/src/services/orderClaimService.ts'),
  'utf8',
);
const schema = fs.readFileSync(path.join(rootDir, 'database/supabase-schema.sql'), 'utf8');

test('order claims and return workflows persist to Supabase', () => {
  assert.match(orderClaimService, /order_claims\?select=\*/);
  assert.match(orderClaimService, /return_refund_workflow/);
  assert.match(orderClaimService, /on_conflict=id/);
  assert.match(schema, /create table if not exists public\.order_claims/);
  assert.match(schema, /return_refund_workflow jsonb/);
  assert.match(schema, /Order claims are readable by admins/);
});
