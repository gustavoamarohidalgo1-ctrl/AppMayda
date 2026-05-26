const fs = require('fs');
const path = require('path');

const rootDir = path.resolve(__dirname, '..');
const migrationsDir = path.join(rootDir, 'database', 'migrations');
const schemaPath = path.join(rootDir, 'database', 'supabase-schema.sql');

const failures = [];

if (!fs.existsSync(migrationsDir)) {
  failures.push('database/migrations no existe.');
}

if (!fs.existsSync(schemaPath)) {
  failures.push('database/supabase-schema.sql no existe.');
}

const migrationFiles = fs.existsSync(migrationsDir)
  ? fs
      .readdirSync(migrationsDir)
      .filter((fileName) => /^\d{3}_.+\.sql$/.test(fileName))
      .sort()
  : [];

if (migrationFiles.length === 0) {
  failures.push('No hay migraciones versionadas con formato 001_nombre.sql.');
}

migrationFiles.forEach((fileName, index) => {
  const expectedPrefix = String(index + 1).padStart(3, '0');

  if (!fileName.startsWith(`${expectedPrefix}_`)) {
    failures.push(`Migracion fuera de secuencia: esperaba ${expectedPrefix}_..., encontre ${fileName}.`);
  }
});

const allMigrations = migrationFiles
  .map((fileName) => fs.readFileSync(path.join(migrationsDir, fileName), 'utf8'))
  .join('\n');
const schema = fs.existsSync(schemaPath) ? fs.readFileSync(schemaPath, 'utf8') : '';
const latestMigration = migrationFiles.at(-1) ?? 'sin migraciones';

[
  'create_customer_order',
  'change_order_status',
  'client_created_at',
  'order_status_history',
  'record_order_status_history',
  'record_server_audit_event',
  'record_admin_table_audit_event',
  'guard_admin_order_direct_update',
  'is_admin_rpc_context',
  'admin_rpc_action_receipts',
  'claim_admin_rpc_action',
  'client_action_id_input',
  'order_courier_assigned',
  'order_courier_history',
  'record_order_courier_history',
  'order_payment_history',
  'payment_proof_image_url',
  'attach_customer_payment_proof',
  'validate_order_payment_proof_path',
  'Payment proofs are readable by admins',
  'Admins can read audit events',
  'Stock managers can read stock movements',
  'Owners can read cash closures',
  'admin_backup_runs',
  'Owners can insert backup runs',
  'app_error_events',
  'Apps can insert error events',
  'change_order_payment_status',
  'duplicate_payment_operation_number',
  'review_required',
  'orders_validate_payment_operation_number',
  'snapshot',
  'cash_day_closed',
  'update_product_patch',
  'record_purchase_restock',
  'has_admin_role',
  'has_admin_permission',
  'risk_level',
  'session_id',
  'promotion_settings',
  'run_privacy_retention_cleanup',
  'privacy_retention_cleanup',
  'storage_orphan_proofs_deleted',
  'rpc_rate_limits',
  'rpc_rate_limit_alerts',
  'assert_rpc_rate_limit',
  'rpc_rate_limit_exceeded',
  'schema_migrations',
  'public_rpc_rate_limits_and_schema_migrations',
  'edge_payment_proof_upload_and_rate_limit_alerts',
  'external_alert_deliveries',
  'operational_health_panel_and_external_alerts',
  'operational_alert_acknowledgements',
  'operational_alert_acknowledgements_and_runbooks',
  'operational_alert_events',
  'operational_health_cron_and_alert_history',
  'operational_health_runs',
  'operational_health_runs_and_deadman',
  'cash_shifts',
  'is_order_locked_by_cash_closure',
  'order_locked_by_cash_closure',
].forEach((token) => {
  if (!allMigrations.includes(token)) {
    failures.push(`Las migraciones no contienen ${token}.`);
  }

  if (!schema.includes(token)) {
    failures.push(`supabase-schema.sql no contiene ${token}; actualiza el schema consolidado antes de publicar.`);
  }
});

if (failures.length > 0) {
  console.error('Migration check failed:');
  failures.forEach((failure) => console.error(`- ${failure}`));
  process.exit(1);
}

console.log(`Migration check passed (${migrationFiles.length} migrations, latest ${latestMigration}).`);
