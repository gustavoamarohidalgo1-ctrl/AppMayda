import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

const rootDir = path.resolve(__dirname, '..', '..');
const packageJson = JSON.parse(fs.readFileSync(path.join(rootDir, 'package.json'), 'utf8')) as {
  scripts?: Record<string, string>;
};
const stagingScript = fs.readFileSync(path.join(rootDir, 'scripts/check-staging-supabase.js'), 'utf8');
const stagingBackupDrillScript = fs.readFileSync(path.join(rootDir, 'scripts/check-staging-backup-recovery.js'), 'utf8');
const releaseChecklist = fs.readFileSync(path.join(rootDir, 'docs/release-checklist.md'), 'utf8');
const envExample = fs.readFileSync(path.join(rootDir, '.env.example'), 'utf8');

test('staging Supabase check exercises real order, proof, RLS and stock flows', () => {
  assert.equal(packageJson.scripts?.['staging:supabase'], 'node scripts/check-staging-supabase.js');
  assert.match(stagingScript, /SUPABASE_STAGING_CONFIRM/);
  assert.match(stagingScript, /I_AM_USING_STAGING/);
  assert.match(stagingScript, /schema_migrations\?select=version,name/);
  assert.match(stagingScript, /schema_migrations missing versions/);
  assert.match(stagingScript, /rpc\/create_customer_order/);
  assert.match(stagingScript, /storage\/v1\/object\/payment-proofs/);
  assert.match(stagingScript, /Anonymous direct payment-proof storage upload is blocked/);
  assert.match(stagingScript, /functions\/v1/);
  assert.match(stagingScript, /create-payment-proof-upload/);
  assert.match(stagingScript, /PUT signed payment proof upload URL/);
  assert.match(stagingScript, /Anonymous direct orders PATCH is blocked by RLS/);
  assert.match(stagingScript, /rpc\/attach_customer_payment_proof/);
  assert.match(stagingScript, /rpc\/change_order_status/);
  assert.match(stagingScript, /rpc\/cancel_order/);
  assert.match(stagingScript, /Stock was not restored/);
  assert.match(stagingScript, /storage_orphan_proofs_deleted/);
  assert.match(stagingScript, /SUPABASE_STAGING_ALERT_WEBHOOK_URL/);
  assert.match(stagingScript, /Supabase staging check failed/);
  assert.match(envExample, /SUPABASE_STAGING_ADMIN_EMAIL=/);
  assert.match(envExample, /SUPABASE_STAGING_CONFIRM=/);
  assert.match(envExample, /SUPABASE_STAGING_ALERT_WEBHOOK_URL=/);
  assert.match(releaseChecklist, /npm run staging:supabase/);
  assert.match(releaseChecklist, /SUPABASE_STAGING_ALERT_WEBHOOK_URL/);
});

test('staging backup recovery drill validates critical restorable datasets', () => {
  assert.equal(packageJson.scripts?.['staging:backup-drill'], 'node scripts/check-staging-backup-recovery.js');
  assert.match(packageJson.scripts?.['staging:full'] ?? '', /staging:backup-drill/);
  assert.match(stagingBackupDrillScript, /validateStagingBackupRecoveryEnv/);
  assert.match(stagingBackupDrillScript, /products\?select=\*/);
  assert.match(stagingBackupDrillScript, /orders\?select=\*,order_items/);
  assert.match(stagingBackupDrillScript, /cash_closures\?select=\*/);
  assert.match(stagingBackupDrillScript, /customer_profiles\?select=\*/);
  assert.match(stagingBackupDrillScript, /stock_movements\?select=\*/);
  assert.match(stagingBackupDrillScript, /pagos/);
  assert.match(stagingBackupDrillScript, /staging-backup-drill-report\.json/);
  assert.match(releaseChecklist, /npm run staging:backup-drill/);
  assert.match(envExample, /staging:backup-drill/);
});
