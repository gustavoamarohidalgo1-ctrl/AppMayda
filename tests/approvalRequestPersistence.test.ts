import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

const rootDir = process.cwd();
const approvalService = fs.readFileSync(
  path.join(rootDir, 'packages/shared/src/services/approvalRequestService.ts'),
  'utf8',
);
const schema = fs.readFileSync(path.join(rootDir, 'database/supabase-schema.sql'), 'utf8');

test('approval requests resolve through atomic Supabase RPC with audit', () => {
  assert.match(approvalService, /rpc\/resolve_approval_request/);
  assert.match(approvalService, /resolveApprovalRequestWithRpc/);
  assert.match(schema, /create or replace function public\.resolve_approval_request/);
  assert.match(schema, /approval_request_approved_rpc/);
  assert.match(schema, /approval_request_rejected_rpc/);
});
