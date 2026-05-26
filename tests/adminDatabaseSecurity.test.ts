import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

const rootDir = path.resolve(__dirname, '..', '..');
const schema = fs.readFileSync(path.join(rootDir, 'database/supabase-schema.sql'), 'utf8');
const auditMigration = fs.readFileSync(
  path.join(rootDir, 'database/migrations/018_admin_audit_and_rls_hardening.sql'),
  'utf8',
);
const privacyRetentionMigration = fs.readFileSync(
  path.join(rootDir, 'database/migrations/021_privacy_retention_cleanup.sql'),
  'utf8',
);
const orphanProofRetentionMigration = fs.readFileSync(
  path.join(rootDir, 'database/migrations/024_orphan_payment_proof_retention.sql'),
  'utf8',
);
const paymentProofAttachMigration = fs.readFileSync(
  path.join(rootDir, 'database/migrations/023_customer_payment_proof_attach_rpc.sql'),
  'utf8',
);
const publicRpcRateLimitMigration = fs.readFileSync(
  path.join(rootDir, 'database/migrations/025_public_rpc_rate_limits_and_schema_migrations.sql'),
  'utf8',
);
const edgePaymentProofMigration = fs.readFileSync(
  path.join(rootDir, 'database/migrations/026_edge_payment_proof_upload_and_rate_limit_alerts.sql'),
  'utf8',
);
const operationalHealthMigration = fs.readFileSync(
  path.join(rootDir, 'database/migrations/027_operational_health_panel_and_external_alerts.sql'),
  'utf8',
);
const operationalAlertAcknowledgementsMigration = fs.readFileSync(
  path.join(rootDir, 'database/migrations/028_operational_alert_acknowledgements_and_runbooks.sql'),
  'utf8',
);
const operationalHealthCronMigration = fs.readFileSync(
  path.join(rootDir, 'database/migrations/029_operational_health_cron_and_alert_history.sql'),
  'utf8',
);
const operationalHealthRunsMigration = fs.readFileSync(
  path.join(rootDir, 'database/migrations/030_operational_health_runs_and_deadman.sql'),
  'utf8',
);
const fineGrainedSecurityMigration = fs.readFileSync(
  path.join(rootDir, 'database/migrations/033_fine_grained_admin_security.sql'),
  'utf8',
);
const outboxExecutorService = fs.readFileSync(
  path.join(rootDir, 'packages/shared/src/services/outboxExecutorService.ts'),
  'utf8',
);
const orderService = fs.readFileSync(
  path.join(rootDir, 'packages/shared/src/services/orderService.ts'),
  'utf8',
);

test('admin database audit records critical table changes from Supabase', () => {
  assert.match(schema, /record_admin_table_audit_event/);
  assert.match(schema, /orders_admin_audit/);
  assert.match(schema, /products_admin_audit/);
  assert.match(schema, /stock_movements_admin_audit/);
  assert.match(schema, /cash_closures_admin_audit/);
  assert.match(auditMigration, /jsonb_build_object\([\s\S]*'changed_fields'/);
});

test('order status, payment and courier writes must pass through audited RPC context', () => {
  assert.match(schema, /guard_admin_order_direct_update/);
  assert.match(schema, /use_admin_rpc_for_order_status_payment_or_courier/);
  assert.match(schema, /perform set_config\('appmayda\.admin_rpc', 'true', true\)/);
});

test('RLS narrows audit and inventory mutation access', () => {
  assert.match(schema, /Admins can read audit events/);
  assert.match(schema, /Admins can insert audit events/);
  assert.match(schema, /actor_email = \(auth\.jwt\(\) ->> 'email'\)/);
  assert.match(schema, /Stock managers can read stock movements/);
  assert.doesNotMatch(schema, /create policy "Catalog managers can manage stock movements"/);
  assert.match(schema, /Owners can read cash closures/);
});

test('database supports fine-grained cashier and accountant admin roles', () => {
  assert.match(schema, /role in \('owner', 'seller', 'cashier', 'courier', 'accountant'\)/);
  assert.match(schema, /when 'cashier' then permission_input = any\(array\[[\s\S]*'cash.manage'[\s\S]*'orders.payment.write'/);
  assert.match(schema, /when 'accountant' then permission_input = any\(array\[[\s\S]*'audit.read'[\s\S]*'reports.view'/);
  assert.match(schema, /change_order_payment_status[\s\S]*has_admin_role\(array\['owner', 'seller', 'cashier'\]\)/);
  assert.match(schema, /close_cash_day[\s\S]*has_admin_role\(array\['owner', 'cashier'\]\)/);
  assert.match(schema, /Owners can read cash closures[\s\S]*array\['owner', 'cashier', 'accountant'\]/);
  assert.match(fineGrainedSecurityMigration, /033', 'fine_grained_admin_security'/);
});

test('database stores owner backups and app error events with narrow RLS', () => {
  assert.match(schema, /create table if not exists public\.admin_backup_runs/);
  assert.match(schema, /Owners can insert backup runs/);
  assert.match(schema, /create table if not exists public\.app_error_events/);
  assert.match(schema, /Apps can insert error events/);
  assert.match(schema, /Admins can read app error events/);
});

test('database supports payment review status for stronger reconciliation', () => {
  assert.match(schema, /review_required/);
  assert.match(schema, /payment_status_input not in \('pending', 'review_required', 'verified', 'rejected', 'refunded'\)/);
  assert.match(schema, /payment_status_input in \('review_required', 'rejected', 'refunded'\)/);
});

test('database exposes owner-only privacy retention cleanup', () => {
  assert.match(schema, /run_privacy_retention_cleanup/);
  assert.match(schema, /has_admin_role\(array\['owner'\]\)/);
  assert.match(schema, /payment_proof_image_url = null/);
  assert.match(schema, /storage\.objects/);
  assert.match(schema, /name = any\(\$1\)/);
  assert.match(schema, /storage_orphan_proofs_deleted/);
  assert.match(schema, /not exists \([\s\S]*orders\.payment_proof_image_url = storage_object\.name/);
  assert.match(schema, /privacy_retention_cleanup/);
  assert.match(privacyRetentionMigration, /grant execute on function public\.run_privacy_retention_cleanup\(jsonb\) to authenticated/);
  assert.match(orphanProofRetentionMigration, /storage_orphan_proofs_deleted/);
  assert.match(orphanProofRetentionMigration, /not exists \([\s\S]*orders\.payment_proof_image_url = storage_object\.name/);
});

test('queued customer payment proofs attach through a customer-safe RPC', () => {
  assert.match(schema, /attach_customer_payment_proof/);
  assert.match(schema, /orders_validate_payment_proof_path/);
  assert.match(schema, /payment_proof_order_mismatch/);
  assert.match(schema, /grant execute on function public\.attach_customer_payment_proof\(text, text, text, timestamptz\) to anon, authenticated/);
  assert.match(paymentProofAttachMigration, /attach_customer_payment_proof/);
  assert.match(paymentProofAttachMigration, /validate_order_payment_proof_path/);
  assert.doesNotMatch(schema, /create policy "Customers can upload payment proofs"/);
  assert.match(outboxExecutorService, /attachCustomerPaymentProof/);
  assert.doesNotMatch(outboxExecutorService, /payment_proof_image_url:\s*remotePath/);
  assert.match(orderService, /customerPhone:\s*order\.customer\.phone/);
});

test('public customer RPCs are rate limited without storing raw subjects', () => {
  assert.match(schema, /create table if not exists public\.rpc_rate_limits/);
  assert.match(schema, /subject_hash text not null/);
  assert.match(schema, /get_rpc_rate_limit_subject/);
  assert.match(schema, /assert_rpc_rate_limit/);
  assert.match(schema, /rpc_rate_limit_exceeded/);
  assert.match(schema, /create_customer_order[\s\S]*assert_rpc_rate_limit\([\s\S]*'create_customer_order'/);
  assert.match(schema, /get_customer_order_status[\s\S]*assert_rpc_rate_limit\([\s\S]*'get_customer_order_status'/);
  assert.match(schema, /attach_customer_payment_proof[\s\S]*assert_rpc_rate_limit\([\s\S]*'attach_customer_payment_proof'/);
  assert.match(schema, /Owners can read rpc rate limits/);
  assert.match(schema, /create table if not exists public\.rpc_rate_limit_alerts/);
  assert.match(schema, /Owners can read rpc rate limit alerts/);
  assert.match(schema, /grant execute on function public\.assert_rpc_rate_limit\(text, text, integer, integer\) to service_role/);
  assert.match(publicRpcRateLimitMigration, /rpc_rate_limits/);
  assert.match(publicRpcRateLimitMigration, /rpc_rate_limit_exceeded/);
  assert.match(edgePaymentProofMigration, /rpc_rate_limit_alerts/);
});

test('Supabase records applied schema migrations for drift checks', () => {
  assert.match(schema, /create table if not exists public\.schema_migrations/);
  assert.match(schema, /public_rpc_rate_limits_and_schema_migrations/);
  assert.match(schema, /Owners can read schema migrations/);
  assert.match(publicRpcRateLimitMigration, /insert into public\.schema_migrations/);
  assert.match(publicRpcRateLimitMigration, /\('025', 'public_rpc_rate_limits_and_schema_migrations', 'migration'\)/);
  assert.match(edgePaymentProofMigration, /\('026', 'edge_payment_proof_upload_and_rate_limit_alerts', 'migration'\)/);
  assert.match(operationalHealthMigration, /\('027', 'operational_health_panel_and_external_alerts', 'migration'\)/);
  assert.match(operationalAlertAcknowledgementsMigration, /\('028', 'operational_alert_acknowledgements_and_runbooks', 'migration'\)/);
  assert.match(operationalHealthCronMigration, /\('029', 'operational_health_cron_and_alert_history', 'migration'\)/);
  assert.match(operationalHealthRunsMigration, /\('030', 'operational_health_runs_and_deadman', 'migration'\)/);
  assert.match(fineGrainedSecurityMigration, /\('033', 'fine_grained_admin_security', 'migration'\)/);
});

test('database records external operational alert deliveries owner-only', () => {
  assert.match(schema, /create table if not exists public\.external_alert_deliveries/);
  assert.match(schema, /channel text not null check \(channel in \('email', 'slack', 'webhook', 'whatsapp'\)\)/);
  assert.match(schema, /Owners can read external alert deliveries/);
  assert.match(operationalHealthMigration, /create table if not exists public\.external_alert_deliveries/);
  assert.match(operationalHealthMigration, /grant select on public\.external_alert_deliveries to authenticated/);
});

test('database lets admins acknowledge and resolve operational alerts', () => {
  assert.match(schema, /create table if not exists public\.operational_alert_acknowledgements/);
  assert.match(schema, /alert_source text not null check \(alert_source in \('dashboard', 'health', 'notification'\)\)/);
  assert.match(schema, /status text not null check \(status in \('reviewed', 'resolved', 'ignored'\)\)/);
  assert.match(schema, /unique \(alert_source, alert_key\)/);
  assert.match(schema, /Admins can read operational alert acknowledgements/);
  assert.match(schema, /Admins can insert operational alert acknowledgements/);
  assert.match(schema, /Admins can update operational alert acknowledgements/);
  assert.match(operationalAlertAcknowledgementsMigration, /operational_alert_acknowledgements_set_updated_at/);
});

test('database stores operational alert events for cron history', () => {
  assert.match(schema, /create table if not exists public\.operational_alert_events/);
  assert.match(schema, /occurrence_count integer not null default 1/);
  assert.match(schema, /last_notified_at timestamptz/);
  assert.match(schema, /status text not null default 'open' check \(status in \('open', 'reviewed', 'resolved', 'ignored'\)\)/);
  assert.match(schema, /Admins can read operational alert events/);
  assert.match(schema, /Admins can insert operational alert events/);
  assert.match(schema, /Admins can update operational alert events/);
  assert.match(operationalHealthCronMigration, /operational_alert_events_set_updated_at/);
});

test('database records operational health runs for dead-man monitoring', () => {
  assert.match(schema, /create table if not exists public\.operational_health_runs/);
  assert.match(schema, /status text not null default 'running' check \(status in \('running', 'ok', 'warning', 'failed'\)\)/);
  assert.match(schema, /duration_ms integer check \(duration_ms is null or duration_ms >= 0\)/);
  assert.match(schema, /issues jsonb not null default '\[\]'::jsonb/);
  assert.match(schema, /Admins can read operational health runs/);
  assert.match(operationalHealthRunsMigration, /operational_health_runs_set_updated_at/);
  assert.match(operationalHealthRunsMigration, /grant select on public\.operational_health_runs to authenticated/);
});

test('database locks orders included in closed cash snapshots', () => {
  assert.match(schema, /create table if not exists public\.cash_shifts/);
  assert.match(schema, /cash_difference_reason_required/);
  assert.match(schema, /is_order_locked_by_cash_closure/);
  assert.match(schema, /order_locked_by_cash_closure/);
  assert.match(schema, /Owners can manage cash shifts/);
});
