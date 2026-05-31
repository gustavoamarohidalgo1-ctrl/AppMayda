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
const multiStorePaymentLedgerMigration = fs.readFileSync(
  path.join(rootDir, 'database/migrations/034_multi_store_and_digital_payment_ledger.sql'),
  'utf8',
);
const adminRpcIndexesMigration = fs.readFileSync(
  path.join(rootDir, 'database/migrations/040_admin_rpc_indexes_immutable_audit_snapshots.sql'),
  'utf8',
);
const adminPlatformMigration = fs.readFileSync(
  path.join(rootDir, 'database/migrations/041_admin_platform_flags_observability_inbox_warehouse_stores.sql'),
  'utf8',
);
const adminActionControlMigration = fs.readFileSync(
  path.join(rootDir, 'database/migrations/042_admin_entity_timeline_conflicts_commands_bulk_undo_sla.sql'),
  'utf8',
);
const adminAutomationMigration = fs.readFileSync(
  path.join(rootDir, 'database/migrations/043_admin_rules_catalog_picking_bank_purchase_customer_profit.sql'),
  'utf8',
);
const adminGrowthIntelligenceMigration = fs.readFileSync(
  path.join(rootDir, 'database/migrations/044_admin_growth_intelligence_snapshots.sql'),
  'utf8',
);
const adminOptimizationMigration = fs.readFileSync(
  path.join(rootDir, 'database/migrations/045_admin_optimization_snapshots.sql'),
  'utf8',
);
const ownerCopilotMigration = fs.readFileSync(
  path.join(rootDir, 'database/migrations/046_owner_copilot_snapshots.sql'),
  'utf8',
);
const adminReliabilityMigration = fs.readFileSync(
  path.join(rootDir, 'database/migrations/047_admin_reliability_training.sql'),
  'utf8',
);
const adminGovernanceMigration = fs.readFileSync(
  path.join(rootDir, 'database/migrations/048_admin_governance_controls.sql'),
  'utf8',
);
const adminFinancialControlMigration = fs.readFileSync(
  path.join(rootDir, 'database/migrations/049_admin_financial_control.sql'),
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
  assert.match(multiStorePaymentLedgerMigration, /\('034', 'multi_store_and_digital_payment_ledger', 'migration'\)/);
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

test('database is prepared for multi-store operations and digital payment ledger reconciliation', () => {
  assert.match(schema, /create table if not exists public\.stores/);
  assert.match(schema, /store_id text not null default 'main' references public\.stores/);
  assert.match(schema, /create table if not exists public\.digital_payment_ledger/);
  assert.match(schema, /cash_closures_store_business_date_key/);
  assert.match(schema, /digital_payment_ledger_operation_unique_idx/);
  assert.match(schema, /Payment operators can read digital ledger/);
  assert.match(schema, /Owners can manage stores/);
  assert.match(multiStorePaymentLedgerMigration, /alter table public\.cash_closures[\s\S]*drop constraint if exists cash_closures_business_date_key/);
  assert.match(multiStorePaymentLedgerMigration, /create unique index if not exists cash_closures_store_business_date_key/);
  assert.match(multiStorePaymentLedgerMigration, /create trigger digital_payment_ledger_admin_audit/);
});

test('database exposes specialized admin RPCs and indexes for server-side pages', () => {
  assert.match(adminRpcIndexesMigration, /get_admin_dashboard_summary/);
  assert.match(adminRpcIndexesMigration, /get_admin_order_page/);
  assert.match(adminRpcIndexesMigration, /get_admin_product_page/);
  assert.match(adminRpcIndexesMigration, /get_finance_summary/);
  assert.match(adminRpcIndexesMigration, /orders_store_status_created_idx/);
  assert.match(adminRpcIndexesMigration, /orders_store_payment_status_created_idx/);
  assert.match(adminRpcIndexesMigration, /orders_store_customer_phone_idx/);
  assert.match(adminRpcIndexesMigration, /products_store_category_active_idx/);
  assert.match(adminRpcIndexesMigration, /products_store_stock_idx/);
  assert.match(schema, /\('040', 'admin_rpc_indexes_immutable_audit_snapshots', 'bootstrap'\)/);
});

test('database supports field permissions, immutable critical audit and snapshot jobs', () => {
  assert.match(adminRpcIndexesMigration, /has_admin_field_permission/);
  assert.match(adminRpcIndexesMigration, /field:.*\|\| field_input/);
  assert.match(adminRpcIndexesMigration, /admin_critical_audit_events/);
  assert.match(adminRpcIndexesMigration, /prevent_admin_critical_audit_mutation/);
  assert.match(adminRpcIndexesMigration, /admin_critical_audit_is_append_only/);
  assert.match(adminRpcIndexesMigration, /record_admin_critical_table_audit_event/);
  assert.match(adminRpcIndexesMigration, /run_admin_report_snapshot_job/);
  assert.match(adminRpcIndexesMigration, /grant execute on function public\.run_admin_report_snapshot_job/);
});

test('database supports scoped feature flags observability inbox and granular approvals', () => {
  assert.match(adminPlatformMigration, /create table if not exists public\.admin_feature_flag_rules/);
  assert.match(adminPlatformMigration, /resolve_admin_feature_flags/);
  assert.match(adminPlatformMigration, /create table if not exists public\.business_observability_events/);
  assert.match(adminPlatformMigration, /refresh_business_observability/);
  assert.match(adminPlatformMigration, /create table if not exists public\.internal_notifications/);
  assert.match(adminPlatformMigration, /create table if not exists public\.approval_policy_rules/);
  assert.match(adminPlatformMigration, /request_granular_approval/);
  assert.match(schema, /\('041', 'admin_platform_flags_observability_inbox_warehouse_stores', 'bootstrap'\)/);
});

test('database supports light warehouse summaries and full multi-store scope controls', () => {
  assert.match(adminPlatformMigration, /create table if not exists public\.daily_sales_summary/);
  assert.match(adminPlatformMigration, /create table if not exists public\.product_margin_summary/);
  assert.match(adminPlatformMigration, /create table if not exists public\.customer_summary/);
  assert.match(adminPlatformMigration, /create table if not exists public\.cash_summary/);
  assert.match(adminPlatformMigration, /refresh_light_data_warehouse/);
  assert.match(adminPlatformMigration, /create table if not exists public\.admin_store_scopes/);
  assert.match(adminPlatformMigration, /create table if not exists public\.store_transfer_requests/);
  assert.match(adminPlatformMigration, /get_admin_store_context/);
  assert.match(adminPlatformMigration, /request_store_transfer/);
});

test('database supports entity timelines conflicts commands bulk undo and order SLA', () => {
  assert.match(adminActionControlMigration, /create table if not exists public\.entity_timeline_events/);
  assert.match(adminActionControlMigration, /get_entity_timeline/);
  assert.match(adminActionControlMigration, /create table if not exists public\.offline_conflict_records/);
  assert.match(adminActionControlMigration, /resolve_offline_conflict/);
  assert.match(adminActionControlMigration, /create table if not exists public\.admin_command_palette_actions/);
  assert.match(adminActionControlMigration, /get_admin_command_palette/);
  assert.match(adminActionControlMigration, /create table if not exists public\.admin_bulk_action_runs/);
  assert.match(adminActionControlMigration, /register_admin_bulk_action/);
  assert.match(adminActionControlMigration, /create table if not exists public\.admin_undo_actions/);
  assert.match(adminActionControlMigration, /apply_admin_undo_action/);
  assert.match(adminActionControlMigration, /create table if not exists public\.order_sla_events/);
  assert.match(adminActionControlMigration, /refresh_order_sla_events/);
  assert.match(schema, /\('042', 'admin_entity_timeline_conflicts_commands_bulk_undo_sla', 'bootstrap'\)/);
});

test('database supports operational rules catalog versions picking bank reconciliation purchase recommendations and customer profit snapshots', () => {
  assert.match(adminAutomationMigration, /create table if not exists public\.admin_operational_rules/);
  assert.match(adminAutomationMigration, /evaluate_admin_operational_rules/);
  assert.match(adminAutomationMigration, /create table if not exists public\.catalog_version_events/);
  assert.match(adminAutomationMigration, /record_catalog_version_event/);
  assert.match(adminAutomationMigration, /create table if not exists public\.order_picking_workflow_events/);
  assert.match(adminAutomationMigration, /create table if not exists public\.bank_payment_transactions/);
  assert.match(adminAutomationMigration, /match_bank_payment_transactions/);
  assert.match(adminAutomationMigration, /create table if not exists public\.purchase_recommendation_runs/);
  assert.match(adminAutomationMigration, /create table if not exists public\.customer_profitability_snapshots/);
  assert.match(schema, /\('043', 'admin_rules_catalog_picking_bank_purchase_customer_profit', 'bootstrap'\)/);
});

test('database supports growth intelligence snapshots and decision telemetry', () => {
  assert.match(adminGrowthIntelligenceMigration, /create table if not exists public\.promotion_intelligence_snapshots/);
  assert.match(adminGrowthIntelligenceMigration, /save_promotion_intelligence_snapshot/);
  assert.match(adminGrowthIntelligenceMigration, /create table if not exists public\.demand_forecast_snapshots/);
  assert.match(adminGrowthIntelligenceMigration, /save_demand_forecast_snapshot/);
  assert.match(adminGrowthIntelligenceMigration, /create table if not exists public\.loss_shrinkage_cases/);
  assert.match(adminGrowthIntelligenceMigration, /upsert_loss_shrinkage_case/);
  assert.match(adminGrowthIntelligenceMigration, /create table if not exists public\.owner_decision_records/);
  assert.match(adminGrowthIntelligenceMigration, /record_owner_decision_record/);
  assert.match(adminGrowthIntelligenceMigration, /create table if not exists public\.operational_simulation_runs/);
  assert.match(adminGrowthIntelligenceMigration, /save_operational_simulation_run/);
  assert.match(adminGrowthIntelligenceMigration, /create table if not exists public\.business_health_score_snapshots/);
  assert.match(adminGrowthIntelligenceMigration, /save_business_health_score_snapshot/);
  assert.match(adminGrowthIntelligenceMigration, /\('044', 'admin_growth_intelligence_snapshots', 'migration'\)/);
  assert.match(schema, /\('044', 'admin_growth_intelligence_snapshots', 'bootstrap'\)/);
});

test('database supports admin optimization snapshots for pricing experiments risk routes suppliers catalog customers and budget', () => {
  assert.match(adminOptimizationMigration, /create table if not exists public\.admin_optimization_snapshots/);
  assert.match(adminOptimizationMigration, /save_admin_optimization_snapshot/);
  assert.match(adminOptimizationMigration, /'dynamic_pricing'/);
  assert.match(adminOptimizationMigration, /'promotion_experiment'/);
  assert.match(adminOptimizationMigration, /'order_risk_score'/);
  assert.match(adminOptimizationMigration, /'courier_route_plan'/);
  assert.match(adminOptimizationMigration, /'supplier_360'/);
  assert.match(adminOptimizationMigration, /'catalog_quality'/);
  assert.match(adminOptimizationMigration, /'customer_risk'/);
  assert.match(adminOptimizationMigration, /'weekly_operating_budget'/);
  assert.match(adminOptimizationMigration, /\('045', 'admin_optimization_snapshots', 'migration'\)/);
  assert.match(schema, /\('045', 'admin_optimization_snapshots', 'bootstrap'\)/);
});

test('database supports owner copilot snapshots for decisions cash alerts close compliance stores and replenishment', () => {
  assert.match(ownerCopilotMigration, /create table if not exists public\.owner_copilot_snapshots/);
  assert.match(ownerCopilotMigration, /save_owner_copilot_snapshot/);
  assert.match(ownerCopilotMigration, /'owner_copilot'/);
  assert.match(ownerCopilotMigration, /'cash_priority'/);
  assert.match(ownerCopilotMigration, /'predictive_alerts'/);
  assert.match(ownerCopilotMigration, /'guided_day_close'/);
  assert.match(ownerCopilotMigration, /'pending_decisions'/);
  assert.match(ownerCopilotMigration, /'compliance_control'/);
  assert.match(ownerCopilotMigration, /'store_risk_map'/);
  assert.match(ownerCopilotMigration, /'auto_replenishment'/);
  assert.match(ownerCopilotMigration, /\('046', 'owner_copilot_snapshots', 'migration'\)/);
  assert.match(schema, /\('046', 'owner_copilot_snapshots', 'bootstrap'\)/);
});

test('database supports admin reliability snapshots support cases and training progress', () => {
  assert.match(adminReliabilityMigration, /create table if not exists public\.admin_reliability_snapshots/);
  assert.match(adminReliabilityMigration, /save_admin_reliability_snapshot/);
  assert.match(adminReliabilityMigration, /'data_contracts'/);
  assert.match(adminReliabilityMigration, /'operational_replay'/);
  assert.match(adminReliabilityMigration, /'role_change_simulation'/);
  assert.match(adminReliabilityMigration, /'internal_support'/);
  assert.match(adminReliabilityMigration, /'safe_debug_bundle'/);
  assert.match(adminReliabilityMigration, /'synthetic_monitoring'/);
  assert.match(adminReliabilityMigration, /'release_gate'/);
  assert.match(adminReliabilityMigration, /'team_training'/);
  assert.match(adminReliabilityMigration, /create table if not exists public\.admin_internal_support_cases/);
  assert.match(adminReliabilityMigration, /create table if not exists public\.team_training_progress/);
  assert.match(adminReliabilityMigration, /\('047', 'admin_reliability_training', 'migration'\)/);
  assert.match(schema, /\('047', 'admin_reliability_training', 'bootstrap'\)/);
});

test('database supports admin governance controls for config incidents evidence releases and dependencies', () => {
  assert.match(adminGovernanceMigration, /create table if not exists public\.admin_governance_snapshots/);
  assert.match(adminGovernanceMigration, /save_admin_governance_snapshot/);
  assert.match(adminGovernanceMigration, /'config_governance'/);
  assert.match(adminGovernanceMigration, /'change_risk'/);
  assert.match(adminGovernanceMigration, /'operational_debt'/);
  assert.match(adminGovernanceMigration, /'major_incident_book'/);
  assert.match(adminGovernanceMigration, /'evidence_engine'/);
  assert.match(adminGovernanceMigration, /'release_quality'/);
  assert.match(adminGovernanceMigration, /'critical_dependencies'/);
  assert.match(adminGovernanceMigration, /'evidence_retention'/);
  assert.match(adminGovernanceMigration, /create table if not exists public\.admin_config_change_records/);
  assert.match(adminGovernanceMigration, /create table if not exists public\.major_incident_records/);
  assert.match(adminGovernanceMigration, /create table if not exists public\.evidence_retention_policies/);
  assert.match(adminGovernanceMigration, /\('048', 'admin_governance_controls', 'migration'\)/);
  assert.match(schema, /\('048', 'admin_governance_controls', 'bootstrap'\)/);
});

test('database supports admin financial control for inventory cash goals emergency and duplicate detection', () => {
  assert.match(adminFinancialControlMigration, /create table if not exists public\.admin_financial_control_snapshots/);
  assert.match(adminFinancialControlMigration, /save_admin_financial_control_snapshot/);
  assert.match(adminFinancialControlMigration, /'inventory_ledger'/);
  assert.match(adminFinancialControlMigration, /'inventory_valuation'/);
  assert.match(adminFinancialControlMigration, /'cost_center'/);
  assert.match(adminFinancialControlMigration, /'product_profitability'/);
  assert.match(adminFinancialControlMigration, /'projected_cash_control'/);
  assert.match(adminFinancialControlMigration, /'goals_bonus'/);
  assert.match(adminFinancialControlMigration, /'emergency_mode'/);
  assert.match(adminFinancialControlMigration, /'duplicate_control'/);
  assert.match(adminFinancialControlMigration, /create table if not exists public\.inventory_ledger_entries/);
  assert.match(adminFinancialControlMigration, /create table if not exists public\.cost_center_entries/);
  assert.match(adminFinancialControlMigration, /create table if not exists public\.team_goal_periods/);
  assert.match(adminFinancialControlMigration, /create table if not exists public\.duplicate_review_cases/);
  assert.match(adminFinancialControlMigration, /\('049', 'admin_financial_control', 'migration'\)/);
  assert.match(schema, /\('049', 'admin_financial_control', 'bootstrap'\)/);
});
