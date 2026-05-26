const fs = require('fs');
const path = require('path');

const rootDir = path.resolve(__dirname, '..');

const readFile = (relativePath) => fs.readFileSync(path.join(rootDir, relativePath), 'utf8');

const checks = [];

const expectRule = (label, condition, detail) => {
  checks.push({ condition, detail, label });
};

const sql = readFile('database/supabase-schema.sql');
const productService = readFile('packages/shared/src/services/productService.ts');
const orderService = readFile('packages/shared/src/services/orderService.ts');
const supabaseClient = readFile('packages/shared/src/services/supabaseClient.ts');
const adminApp = readFile('apps/admin-app/src/AdminApp.tsx');
const app = readFile('App.tsx');
const customerBootstrap = readFile('src/hooks/customer/useCustomerBootstrap.ts');
const customerCheckout = readFile('src/hooks/customer/useCustomerCheckout.ts');
const customerOrders = readFile('src/hooks/customer/useCustomerOrders.ts');
const customerScreenProps = readFile('src/hooks/customer/useCustomerScreenProps.ts');
const customerHooks = `${customerBootstrap}\n${customerCheckout}\n${customerOrders}\n${customerScreenProps}`;
const customerScreens = [
  'src/screens/customer/CartScreen.tsx',
  'src/screens/customer/CatalogScreen.tsx',
  'src/screens/customer/CheckoutScreen.tsx',
  'src/screens/customer/OrdersScreen.tsx',
].map((relativePath) => readFile(relativePath)).join('\n');
const customerComponents = [
  'src/components/customer/CartPanels.tsx',
  'src/components/customer/CheckoutPanels.tsx',
  'src/components/customer/CustomerAppShell.tsx',
  'src/components/customer/CustomerBaseComponents.tsx',
  'src/components/customer/CustomerProductModal.tsx',
  'src/components/customer/OrderPanels.tsx',
  'src/components/customer/ProductDetailSheet.tsx',
].map((relativePath) => readFile(relativePath)).join('\n');
const adminModules = [
  'apps/admin-app/src/modules/CustomersModule.tsx',
  'apps/admin-app/src/modules/DashboardModule.tsx',
  'apps/admin-app/src/modules/OrdersModule.tsx',
  'apps/admin-app/src/modules/ProductsModule.tsx',
  'apps/admin-app/src/modules/ReportsModule.tsx',
].map((relativePath) => readFile(relativePath)).join('\n');
const adminComponents = [
  'apps/admin-app/src/components/common/AdminCommon.tsx',
  'apps/admin-app/src/components/customers/CustomerComponents.tsx',
  'apps/admin-app/src/components/dashboard/DashboardPanels.tsx',
  'apps/admin-app/src/components/inventory/InventoryComponents.tsx',
  'apps/admin-app/src/components/orders/OrderCard.tsx',
  'apps/admin-app/src/components/orders/OrderCommandPanel.tsx',
  'apps/admin-app/src/components/orders/OrderFilters.tsx',
  'apps/admin-app/src/components/orders/OrderKanbanPanel.tsx',
  'apps/admin-app/src/components/orders/OrderTimelinePanel.tsx',
  'apps/admin-app/src/components/orders/orderPresentation.ts',
  'apps/admin-app/src/components/products/ProductComponents.tsx',
  'apps/admin-app/src/components/sync/SyncPanels.tsx',
].map((relativePath) => readFile(relativePath)).join('\n');
const adminHooks = [
  'apps/admin-app/src/hooks/useAdminBackupRestore.ts',
  'apps/admin-app/src/hooks/useAdminCatalog.ts',
  'apps/admin-app/src/hooks/useAdminDashboard.ts',
  'apps/admin-app/src/hooks/useAdminDataBootstrap.ts',
  'apps/admin-app/src/hooks/useAdminExports.ts',
  'apps/admin-app/src/hooks/useAdminOrderMutations.ts',
  'apps/admin-app/src/hooks/useAdminOrdersController.ts',
  'apps/admin-app/src/hooks/useAdminProductMutations.ts',
  'apps/admin-app/src/hooks/useAdminPromotionsController.ts',
  'apps/admin-app/src/hooks/useAdminSession.ts',
].map((relativePath) => readFile(relativePath)).join('\n');
const clientUi = `${app}\n${customerScreens}\n${customerComponents}\n${customerHooks}`;
const adminUi = `${adminApp}\n${adminModules}\n${adminComponents}\n${adminHooks}`;
const checkoutFlow = readFile('packages/shared/src/hooks/useCheckoutFlow.ts');
const orderStatus = readFile('packages/shared/src/utils/orderStatus.ts');
const pricing = readFile('packages/shared/src/utils/pricing.ts');
const orders = readFile('packages/shared/src/utils/orders.ts');
const customerOrderPayload = readFile('packages/shared/src/utils/customerOrderPayload.ts');
const paymentProof = readFile('packages/shared/src/utils/paymentProof.ts');
const paymentProofService = readFile('packages/shared/src/services/paymentProofService.ts');
const paymentReconciliation = readFile('packages/shared/src/utils/paymentReconciliation.ts');
const operationalIncidents = readFile('packages/shared/src/utils/operationalIncidents.ts');
const operationalHealth = readFile('packages/shared/src/utils/operationalHealth.ts');
const operationalHealthService = readFile('packages/shared/src/services/operationalHealthService.ts');
const operationalNotifications = readFile('packages/shared/src/utils/operationalNotifications.ts');
const privacyRetention = readFile('packages/shared/src/utils/privacyRetention.ts');
const privacyRetentionService = readFile('packages/shared/src/services/privacyRetentionService.ts');
const storageJson = readFile('packages/shared/src/utils/storageJson.ts');
const syncCenter = readFile('packages/shared/src/utils/syncCenter.ts');
const syncCenterPanel = readFile('packages/shared/src/components/SyncCenterPanel.tsx');
const outboxConflictPanel = readFile('packages/shared/src/components/OutboxConflictPanel.tsx');
const outbox = readFile('packages/shared/src/utils/outbox.ts');
const outboxExecutorService = readFile('packages/shared/src/services/outboxExecutorService.ts');
const outboxConflictService = readFile('packages/shared/src/services/outboxConflictService.ts');
const adminRealtimeService = readFile('packages/shared/src/services/adminRealtimeService.ts');
const adminRpcSync = readFile('packages/shared/src/utils/adminRpcSync.ts');
const adminBackup = readFile('packages/shared/src/utils/adminBackup.ts');
const adminBackupService = readFile('packages/shared/src/services/adminBackupService.ts');
const errorMonitoringService = readFile('packages/shared/src/services/errorMonitoringService.ts');
const adminPerformance = readFile('packages/shared/src/utils/adminPerformance.ts');
const adminPermissions = readFile('packages/shared/src/utils/adminPermissions.ts');
const adminOperationalSecurity = readFile('packages/shared/src/utils/adminOperationalSecurity.ts');
const adminSecurity = readFile('packages/shared/src/config/adminSecurity.ts');
const auditService = readFile('packages/shared/src/services/auditService.ts');
const supabaseRealtime = readFile('packages/shared/src/utils/supabaseRealtime.ts');
const cashClose = readFile('packages/shared/src/utils/cashClose.ts');
const cashCloseService = readFile('packages/shared/src/services/cashCloseService.ts');
const adminAuthService = readFile('packages/shared/src/services/adminAuthService.ts');
const adminOrderService = readFile('packages/shared/src/services/adminOrderService.ts');
const inventoryService = readFile('packages/shared/src/services/inventoryService.ts');
const inventoryPlanning = readFile('packages/shared/src/utils/inventoryPlanning.ts');
const inventoryConsistency = readFile('packages/shared/src/utils/inventoryConsistency.ts');
const customerCatalog = readFile('packages/shared/src/utils/customerCatalog.ts');
const customerExperience = readFile('packages/shared/src/utils/customerExperience.ts');
const useCartHook = readFile('packages/shared/src/hooks/useCart.ts');
const productSync = readFile('packages/shared/src/utils/productSync.ts');
const purchaseService = readFile('packages/shared/src/services/purchaseService.ts');
const syncDiagnostics = readFile('packages/shared/src/utils/syncDiagnostics.ts');
const checkReleaseEnv = readFile('scripts/check-release-env.js');
const checkMigrations = readFile('scripts/check-migrations.js');
const stagingSupabaseScript = readFile('scripts/check-staging-supabase.js');
const edgePaymentProofFunction = readFile('supabase/functions/create-payment-proof-upload/index.ts');
const dispatchOperationalAlertFunction = readFile('supabase/functions/dispatch-operational-alert/index.ts');
const runOperationalHealthFunction = readFile('supabase/functions/run-operational-health-check/index.ts');
const supabaseFunctionsConfig = readFile('supabase/config.toml');
const healthCronScript = readFile('scripts/run-operational-health-check.js');
const healthCronWorkflow = readFile('.github/workflows/operational-health-cron.yml');
const smokeTest = readFile('scripts/smoke-test.js');
const playwrightConfig = readFile('playwright.config.ts');
const clientE2e = readFile('e2e/client.spec.ts');
const adminE2e = readFile('e2e/admin.spec.ts');
const visualSmokeE2e = readFile('e2e/visual-smoke.spec.ts');
const envExample = readFile('.env.example');
const appJson = JSON.parse(readFile('app.json'));
const packageJson = JSON.parse(readFile('package.json'));
const tsconfig = JSON.parse(readFile('tsconfig.json'));
const migrationFiles = fs
  .readdirSync(path.join(rootDir, 'database', 'migrations'))
  .filter((fileName) => /^\d{3}_.+\.sql$/.test(fileName))
  .sort()
  .map((fileName) => `database/migrations/${fileName}`);
const latestMigrationVersion = migrationFiles.at(-1)?.match(/\/(\d{3})_/)?.[1] ?? '';
const expectedMigrationVersionPattern = new RegExp(
  `EXPECTED_SCHEMA_MIGRATION_VERSION = '${latestMigrationVersion}'`,
);
const migrations = migrationFiles.map((relativePath) => readFile(relativePath)).join('\n');

const catalogViewSql = sql.match(
  /create or replace view public\.catalog_products as([\s\S]*?)create table if not exists public\.orders/i,
)?.[1] ?? '';

expectRule(
  'Public catalog view only exposes active products',
  /where\s+active\s+=\s+true/i.test(catalogViewSql),
  'catalog_products must filter active products.',
);
expectRule(
  'Public catalog view does not expose product cost',
  !/\bcost\b/i.test(catalogViewSql),
  'catalog_products must not include cost.',
);
expectRule(
  'Anonymous users cannot read the private products table directly',
  /revoke select on public\.products from anon/i.test(sql),
  'products select should be revoked from anon.',
);
expectRule(
  'The client reads from catalog_products',
  /catalog_products\?select=\$\{PUBLIC_PRODUCT_SELECT\}/.test(productService),
  'loadProducts should use catalog_products unless private fields are requested.',
);
expectRule(
  'Admin product loads can include private fields',
  /loadProducts\(\{\s*includePrivateFields:\s*true\s*\}\)/.test(adminUi),
  'AdminApp should explicitly request private product fields.',
);
expectRule(
  'Orders carry coupon codes to the server',
  /createCustomerOrderRpcInput/.test(orderService) && /coupon_code:\s*order\.couponCode\s*\?\?\s*null/.test(customerOrderPayload),
  'Order RPC input should include coupon_code.',
);
expectRule(
  'Payment proofs are private and opened through signed URLs',
  /payment-proofs[\s\S]*false/.test(sql) &&
    /Payment proofs are readable by admins/.test(sql) &&
    /Payment proofs are readable by admins/.test(migrations) &&
    /getPaymentProofStoragePath/.test(paymentProof) &&
    /createSignedPaymentProofUrl/.test(paymentProofService) &&
    /payment_proof_image_url:\s*getPaymentProofStoragePath/.test(customerOrderPayload),
  'Payment proof images should be stored as private object paths and opened with short-lived admin signed URLs.',
);
expectRule(
  'Queued customer payment proofs attach through an RLS-safe RPC',
  /attach_customer_payment_proof/.test(sql) &&
    /attach_customer_payment_proof/.test(migrations) &&
    /validate_order_payment_proof_path/.test(sql) &&
    !/create policy "Customers can upload payment proofs"/.test(sql) &&
    /customerPhone:\s*order\.customer\.phone/.test(orderService) &&
    /attachCustomerPaymentProof/.test(outboxExecutorService) &&
    !/payment_proof_image_url:\s*remotePath/.test(outboxExecutorService),
  'Customer proof retry should validate order ID + phone and avoid direct orders PATCH from the anonymous client.',
);
expectRule(
  'Customer payment proof uploads are issued by an Edge Function',
  /createSignedUploadUrl/.test(edgePaymentProofFunction) &&
    /assert_rpc_rate_limit/.test(edgePaymentProofFunction) &&
    /normalizePhone\(order\.customer_phone\) !== phone/.test(edgePaymentProofFunction) &&
    /payment_proof_already_attached/.test(edgePaymentProofFunction) &&
    /SUPABASE_SERVICE_ROLE_KEY/.test(edgePaymentProofFunction) &&
    /functions\/v1\/create-payment-proof-upload/.test(paymentProofService) &&
    /method:\s*'PUT'/.test(paymentProofService) &&
    /signedUpload\.objectPath/.test(paymentProofService) &&
    /\[functions\.create-payment-proof-upload\]/.test(supabaseFunctionsConfig),
  'Payment proof bytes should be uploaded only through a validated signed upload URL issued by Supabase Edge Functions.',
);
expectRule(
  'Public customer RPCs are rate limited in Supabase',
  /create table if not exists public\.rpc_rate_limits/.test(sql) &&
    /get_rpc_rate_limit_subject/.test(sql) &&
    /assert_rpc_rate_limit/.test(sql) &&
    /rpc_rate_limit_exceeded/.test(sql) &&
    /create table if not exists public\.rpc_rate_limit_alerts/.test(sql) &&
    /Owners can read rpc rate limit alerts/.test(sql) &&
    /create_customer_order[\s\S]*assert_rpc_rate_limit\([\s\S]*'create_customer_order'/.test(sql) &&
    /get_customer_order_status[\s\S]*assert_rpc_rate_limit\([\s\S]*'get_customer_order_status'/.test(sql) &&
    /attach_customer_payment_proof[\s\S]*assert_rpc_rate_limit\([\s\S]*'attach_customer_payment_proof'/.test(sql) &&
    /X-AppMayda-Client-Id/.test(supabaseClient) &&
    /rpc_rate_limits/.test(migrations) &&
    /rpc_rate_limit_alerts/.test(migrations) &&
    /rpc_rate_limit_exceeded/.test(checkMigrations),
  'Public order, status lookup and proof attach RPCs should throttle by device/IP header or normalized phone hash.',
);
expectRule(
  'Supabase schema migrations are recorded in the real database',
  /create table if not exists public\.schema_migrations/.test(sql) &&
    /Owners can read schema migrations/.test(sql) &&
    /public_rpc_rate_limits_and_schema_migrations/.test(migrations) &&
    /schema_migrations\?select=version,name/.test(stagingSupabaseScript) &&
    /schema_migrations/.test(checkMigrations),
  'The real database should expose owner-readable schema_migrations rows so staging and production drift can be detected.',
);
expectRule(
  'Admin has a unified operational health panel',
  /buildOperationalHealthSummary/.test(operationalHealth) &&
    expectedMigrationVersionPattern.test(operationalHealth) &&
    expectedMigrationVersionPattern.test(runOperationalHealthFunction) &&
    /rpcRateLimitAlerts/.test(operationalHealthService) &&
    /schema_migrations\?select=version,name,source,applied_at/.test(operationalHealthService) &&
    /external_alert_deliveries\?select=/.test(operationalHealthService) &&
    /operational_alert_acknowledgements\?select=/.test(operationalHealthService) &&
    /isOperationalAlertClosed/.test(operationalHealth) &&
    /OperationalHealthPanel/.test(adminUi) &&
    /OperationalAlertActionModal/.test(adminUi) &&
    /onRefreshOperationalHealth/.test(adminUi) &&
    /operationalHealthSummary/.test(adminApp),
  'Dashboard should consolidate RPC abuse, failed outbox, recent errors, backups, migrations and pending payment proofs.',
);
expectRule(
  'Operational alerts can be reviewed, resolved or ignored with runbooks',
  /create table if not exists public\.operational_alert_acknowledgements/.test(sql) &&
    /status text not null check \(status in \('reviewed', 'resolved', 'ignored'\)\)/.test(sql) &&
    /Admins can read operational alert acknowledgements/.test(sql) &&
    /Admins can insert operational alert acknowledgements/.test(sql) &&
    /Admins can update operational alert acknowledgements/.test(sql) &&
    /operational_alert_acknowledgements_and_runbooks/.test(migrations) &&
    /saveOperationalAlertAcknowledgement/.test(operationalHealthService) &&
    /acknowledgementKey/.test(operationalHealth) &&
    /notificationRunbooks/.test(operationalNotifications) &&
    /AlertRunbook/.test(adminUi) &&
    /onSaveOperationalAlertStatus/.test(adminUi),
  'Admin should persist alert status with actor/note/date and show operational runbooks per alert.',
);
expectRule(
  'External operational alerts are dispatched and audited',
  /create table if not exists public\.external_alert_deliveries/.test(sql) &&
    /Owners can read external alert deliveries/.test(sql) &&
    /operational_health_panel_and_external_alerts/.test(migrations) &&
    /APPMAYDA_ALERT_WEBHOOK_URL/.test(dispatchOperationalAlertFunction) &&
    /APPMAYDA_ALERT_SLACK_WEBHOOK_URL/.test(dispatchOperationalAlertFunction) &&
    /APPMAYDA_ALERT_EMAIL_WEBHOOK_URL/.test(dispatchOperationalAlertFunction) &&
    /APPMAYDA_ALERT_WHATSAPP_WEBHOOK_URL/.test(dispatchOperationalAlertFunction) &&
    /admin_users/.test(dispatchOperationalAlertFunction) &&
    /external_alert_deliveries/.test(dispatchOperationalAlertFunction) &&
    /functions\/v1\/dispatch-operational-alert/.test(operationalHealthService) &&
    /\[functions\.dispatch-operational-alert\]/.test(supabaseFunctionsConfig),
  'Owners and sellers should be able to send audited external alerts through Slack, email, WhatsApp Business or a generic webhook.',
);
expectRule(
  'Operational health can run automatically and preserve alert history',
  /create table if not exists public\.operational_alert_events/.test(sql) &&
    /create table if not exists public\.operational_health_runs/.test(sql) &&
    /operational_health_cron_and_alert_history/.test(migrations) &&
    /operational_health_runs_and_deadman/.test(migrations) &&
    /APPMAYDA_HEALTH_CHECK_SECRET/.test(runOperationalHealthFunction) &&
    /APPMAYDA_HEALTH_DEADMAN_MINUTES/.test(runOperationalHealthFunction) &&
    /operational_alert_events/.test(runOperationalHealthFunction) &&
    /operational_health_runs/.test(runOperationalHealthFunction) &&
    /health-cron-deadman/.test(runOperationalHealthFunction) &&
    /external_alert_deliveries/.test(runOperationalHealthFunction) &&
    /last_notified_at/.test(runOperationalHealthFunction) &&
    /functions\/v1\/run-operational-health-check/.test(healthCronScript) &&
    packageJson.scripts?.['health:cron'] === 'node scripts/run-operational-health-check.js' &&
    /cron: "\*\/15 \* \* \* \*"/.test(healthCronWorkflow) &&
    /OperationalAlertHistoryPanel/.test(adminUi) &&
    /OperationalHealthRunsPanel/.test(adminUi) &&
    /buildOperationalAlertHistory/.test(operationalHealth) &&
    /\[functions\.run-operational-health-check\]/.test(supabaseFunctionsConfig),
  'Supabase or CI should run health checks on a schedule, notify externally, and keep alert history with recurrence/open-time details.',
);
expectRule(
  'Privacy retention prunes orphan payment proof storage objects',
  /storage_orphan_proofs_deleted/.test(sql) &&
    /storage_orphan_proofs_deleted/.test(migrations) &&
    /orders\.payment_proof_image_url = storage_object\.name/.test(sql) &&
    /run_privacy_retention_cleanup/.test(readFile('packages/shared/src/services/privacyRetentionService.ts')) &&
    /storage_orphan_proofs_deleted/.test(checkMigrations),
  'Retention cleanup should delete old payment-proof objects that are no longer linked to any order.',
);
expectRule(
  'Expo ImagePicker permissions are explicit for customer payment proofs',
  JSON.stringify(appJson.expo?.plugins ?? []).includes('expo-image-picker') &&
    JSON.stringify(appJson.expo?.plugins ?? []).includes('comprobantes de pago') &&
    JSON.stringify(appJson.expo?.plugins ?? []).includes('"cameraPermission":false') &&
    JSON.stringify(appJson.expo?.plugins ?? []).includes('"microphonePermission":false'),
  'The customer app should declare photo-library permission copy and block unused camera/microphone permissions.',
);
expectRule(
  'Server validates coupon code before discounting',
  /requested_coupon_code[\s\S]*requested_coupon_code\s*<>\s*stored_coupon_code/i.test(sql),
  'create_customer_order should compare requested_coupon_code with stored_coupon_code.',
);
expectRule(
  'Supabase sessions refresh before expiry',
  /grant_type=refresh_token/.test(supabaseClient) && /SESSION_REFRESH_WINDOW_SECONDS/.test(supabaseClient),
  'supabaseClient should refresh stored sessions.',
);
expectRule(
  'Supabase requests retry after an auth refresh',
  /response\.status\s*===\s*401/.test(supabaseClient) && /executeSupabaseRequest/.test(supabaseClient),
  'supabaseFetch should retry once after a 401.',
);
expectRule(
  'Admin order updates patch one order',
  /saveAdminOrderPatch/.test(adminUi) && /saveAdminOrderPatch/.test(readFile('packages/shared/src/services/adminOrderService.ts')),
  'Admin order actions should patch one order instead of rewriting all remote orders.',
);
expectRule(
  'Order status transitions are centralized',
  /ORDER_STATUS_TRANSITIONS/.test(orderStatus) &&
    /canTransitionOrderStatus/.test(adminUi) &&
    /getNextOperationalOrderStatus/.test(adminUi),
  'Admin order status changes should use shared transition rules.',
);
expectRule(
  'Supabase blocks invalid order status transitions',
  /validate_order_status_transition/.test(sql) &&
    /invalid_order_status_transition/.test(sql) &&
    /orders_validate_status_transition/.test(sql),
  'Supabase should reject dangerous order status jumps.',
);
expectRule(
  'Checkout pricing is centralized',
  /calculateCheckoutPricing/.test(pricing) &&
    /calculateCouponDiscount/.test(pricing) &&
    /calculateCartSubtotal/.test(pricing) &&
    /useCheckoutFlow/.test(app) &&
    /calculateCheckoutPricing/.test(checkoutFlow),
  'Checkout totals should be calculated through packages/shared/src/utils/pricing.ts.',
);
expectRule(
  'WhatsApp order summaries include discounts',
  /discount\?: number/.test(orders) && /Descuento: -/.test(orders) && /discount: order\.discount/.test(customerOrders),
  'Order messages should show discount lines when a coupon was applied.',
);
expectRule(
  'Local JSON storage is read through the safe storage helper',
  /parseJsonValue/.test(readFile('packages/shared/src/services/storageService.ts')) &&
    /ParseJsonResult/.test(storageJson) &&
    /readJsonStorage/.test(readFile('packages/shared/src/services/orderService.ts')) &&
    /readJsonStorage/.test(readFile('packages/shared/src/services/productService.ts')) &&
    (/readJsonStorage/.test(app) || /readJsonStorage/.test(customerBootstrap)),
  'Critical services should use readJsonStorage for corrupt AsyncStorage recovery.',
);
expectRule(
  'Mutable Supabase tables keep updated_at fresh',
  /create or replace function public\.set_updated_at/.test(sql) &&
    /products_set_updated_at/.test(sql) &&
    /orders_set_updated_at/.test(sql) &&
    /promotion_settings_set_updated_at/.test(sql),
  'products, orders and promotion_settings should have updated_at triggers.',
);
expectRule(
  'Root typecheck excludes the separate admin app project',
  Array.isArray(tsconfig.exclude) && tsconfig.exclude.includes('apps/admin-app'),
  'Root tsconfig should exclude apps/admin-app; admin:typecheck covers it separately.',
);
expectRule(
  'Domain tests are wired into validation',
  packageJson.scripts?.['test:domain'] === 'node scripts/run-domain-tests.js' &&
    /test:domain/.test(packageJson.scripts?.validate ?? ''),
  'validate should execute the domain test runner.',
);
expectRule(
  'Domain tests cover critical business rules',
  [
    'tests/pricing.test.ts',
    'tests/orderStatus.test.ts',
    'tests/storageJson.test.ts',
    'tests/checkout.test.ts',
    'tests/customerOrderPayload.test.ts',
    'tests/syncCenter.test.ts',
    'tests/outbox.test.ts',
    'tests/cashClose.test.ts',
    'tests/adminRpcSync.test.ts',
    'tests/adminPermissions.test.ts',
    'tests/customerCatalog.test.ts',
    'tests/customerExperience.test.ts',
    'tests/inventoryConsistency.test.ts',
    'tests/productSync.test.ts',
    'tests/syncDiagnostics.test.ts',
    'tests/supabaseRealtime.test.ts',
    'tests/adminOperationalSecurity.test.ts',
    'tests/adminDatabaseSecurity.test.ts',
    'tests/adminBackup.test.ts',
    'tests/paymentReconciliation.test.ts',
    'tests/errorMonitoring.test.ts',
    'tests/adminPerformance.test.ts',
    'tests/externalAlerts.test.ts',
    'tests/operationalHealth.test.ts',
    'tests/operationalIncidents.test.ts',
    'tests/operationalNotifications.test.ts',
    'tests/privacyRetention.test.ts',
    'tests/paymentProofEdgeFunction.test.ts',
  ].every((relativePath) => fs.existsSync(path.join(rootDir, relativePath))),
  'Expected tests for pricing, order status, storage, checkout, Supabase payloads, sync center, outbox, cash close, admin RPCs and realtime.',
);
expectRule(
  'Supabase changes have versioned migrations',
  migrationFiles.every((relativePath) => fs.existsSync(path.join(rootDir, relativePath))) &&
    /catalog_products/.test(migrations) &&
    /validate_order_status_transition/.test(migrations) &&
    /create_customer_order/.test(migrations) &&
    /requested_coupon_code/.test(migrations) &&
    /change_order_status/.test(migrations) &&
    /close_cash_day/.test(migrations) &&
    /supabase_realtime/.test(migrations) &&
    /update_product_patch/.test(migrations) &&
    /record_purchase_restock/.test(migrations) &&
    /record_server_audit_event/.test(migrations) &&
    /claim_admin_rpc_action/.test(migrations) &&
    /client_action_id_input/.test(migrations) &&
    /order_courier_history/.test(migrations) &&
    /snapshot/.test(migrations) &&
    /insufficient_admin_role/.test(migrations) &&
    /has_admin_permission/.test(migrations) &&
    /record_admin_table_audit_event/.test(migrations) &&
    /guard_admin_order_direct_update/.test(migrations) &&
    /admin_backup_runs/.test(migrations) &&
    /app_error_events/.test(migrations) &&
    /review_required/.test(migrations) &&
    /run_privacy_retention_cleanup/.test(migrations) &&
    /rpc_rate_limits/.test(migrations) &&
    /rpc_rate_limit_alerts/.test(migrations) &&
    /schema_migrations/.test(migrations) &&
    /external_alert_deliveries/.test(migrations) &&
    /operational_alert_acknowledgements/.test(migrations) &&
    /operational_alert_events/.test(migrations) &&
    /operational_health_runs/.test(migrations) &&
    /cash_shifts/.test(migrations) &&
    /is_order_locked_by_cash_closure/.test(migrations),
  'Catalog security, status rules, coupon validation, admin operations and realtime should exist as migrations.',
);
expectRule(
  'Admin audit and RLS hardening are enforced in SQL',
  /record_admin_table_audit_event/.test(sql) &&
    /orders_guard_direct_admin_update/.test(sql) &&
    /Admins can read audit events/.test(sql) &&
    /Stock managers can read stock movements/.test(sql) &&
    /Owners can read cash closures/.test(sql) &&
    /perform set_config\('appmayda\.admin_rpc', 'true', true\)/.test(sql),
  'Critical admin changes should be audited by database triggers and sensitive writes should be narrowed.',
);
expectRule(
  'Sync center exposes retry state and readable history',
  /calculateOrderSyncSummary/.test(syncCenter) &&
    /getReadableSyncError/.test(syncCenter) &&
    /appendSyncEvent/.test(readFile('packages/shared/src/services/syncCenterService.ts')) &&
    /SyncCenterPanel/.test(clientUi) &&
    /SyncCenterPanel/.test(adminUi),
  'Customer and admin apps should show sync status, retries and event history.',
);
expectRule(
  'Internal design system base exists',
  [
    'packages/shared/src/components/ui/Button.tsx',
    'packages/shared/src/components/ui/Card.tsx',
    'packages/shared/src/components/ui/Badge.tsx',
    'packages/shared/src/components/ui/EmptyState.tsx',
    'packages/shared/src/components/ui/StatTile.tsx',
    'packages/shared/src/components/ui/SectionHeader.tsx',
  ].every((relativePath) => fs.existsSync(path.join(rootDir, relativePath))) &&
    /Button/.test(syncCenterPanel) &&
    /StatTile/.test(syncCenterPanel),
  'Shared UI primitives should exist and be used by the sync center.',
);
expectRule(
  'Advanced outbox supports retry backoff and conflict states',
  /calculateOutboxBackoffMs/.test(outbox) &&
    /markOutboxConflict/.test(outbox) &&
    /markOutboxAttemptStarted/.test(outbox) &&
    /recoverStaleSyncingEntries/.test(outbox) &&
    /isSequentialOutboxAction/.test(outbox) &&
    /applyOutboxConflictResolution/.test(outbox) &&
    /sortOutboxEntriesForAttempt/.test(outbox) &&
    /upsertOutboxEntry/.test(readFile('packages/shared/src/services/outboxService.ts')) &&
    /customer_order_create/.test(orderService),
  'Outbox should support priorities, backoff, conflicts and queued customer orders.',
);
expectRule(
  'Outbox conflicts can be resolved from admin UI',
  /OutboxConflictPanel/.test(adminUi) &&
    /use_local/.test(outboxConflictPanel) &&
    /discard/.test(outboxConflictPanel) &&
    /retry/.test(outboxConflictPanel) &&
    /manual/.test(outboxConflictPanel) &&
    /resolveOutboxConflictEntry/.test(outboxConflictService) &&
    /applyOutboxConflictResolution/.test(outbox),
  'Admin should expose conflict actions to use local state, discard, retry or mark manual resolution.',
);
expectRule(
  'Real outbox executor processes admin actions',
  /processOutboxQueue/.test(outboxExecutorService) &&
    /admin_cash_close/.test(outboxExecutorService) &&
    /admin_customer_note/.test(outboxExecutorService) &&
    /admin_purchase_entry/.test(outboxExecutorService) &&
    /admin_product_patch/.test(outboxExecutorService) &&
    /admin_product_upsert/.test(outboxExecutorService) &&
    /admin_stock_adjustment/.test(outboxExecutorService) &&
    /admin_courier_assignment/.test(outboxExecutorService) &&
    /markOutboxAttemptStarted/.test(outboxExecutorService) &&
    /markOutboxConflict/.test(outboxExecutorService) &&
    /processOutboxQueue/.test(customerHooks) &&
    /processOutboxQueue/.test(adminUi),
  'Client and admin should run queued outbox actions and mark success, retry or conflict.',
);
expectRule(
  'Admin RPCs are used with local outbox fallback',
  /syncOrderStatusRpc/.test(adminOrderService) &&
    /syncStockAdjustmentRpc/.test(inventoryService) &&
    /syncCashCloseRpc/.test(cashCloseService) &&
    /rpc\/change_order_status/.test(adminRpcSync) &&
    /rpc\/cancel_order/.test(adminRpcSync) &&
    /rpc\/assign_courier/.test(adminRpcSync) &&
    /rpc\/adjust_stock/.test(adminRpcSync) &&
    /rpc\/close_cash_day/.test(adminRpcSync) &&
    /admin_order_status_change/.test(adminRpcSync) &&
    /admin_courier_assignment/.test(adminRpcSync) &&
    /admin_stock_adjustment/.test(adminRpcSync),
  'Admin status, courier and stock changes should use Supabase RPCs first and queue fallback actions.',
);
expectRule(
  'Inventory product edits use per-product patches with updated_at protection',
  /saveProductPatch/.test(productService) &&
    /saveProductRecord/.test(productService) &&
    /createProductPatchRpcBody/.test(productSync) &&
    /isProductConcurrencyError/.test(productSync) &&
    /rpc\/update_product_patch/.test(productService) &&
    /product_changed_since_loaded/.test(migrations) &&
    /saveProductPatch/.test(adminUi) &&
    !/await persistProducts\(nextProducts\);\n\s*const product = nextProducts\.find/.test(adminUi),
  'Product edit and visibility changes should patch one product and reject stale updated_at writes.',
);
expectRule(
  'Restock purchases are transactional and outbox-compatible',
  /rpc\/record_purchase_restock/.test(purchaseService) &&
    /rpc\/record_purchase_restock/.test(outboxExecutorService) &&
    /admin_purchase_entry/.test(outbox) &&
    /record_purchase_restock/.test(migrations),
  'Purchase entries should be persisted through one RPC that also adjusts stock.',
);
expectRule(
  'Inventory reconciliation exists in admin',
  /buildInventoryReconciliation/.test(inventoryConsistency) &&
    /InventoryReconciliationPanel/.test(adminUi) &&
    /loadRemoteProductSnapshots/.test(productService) &&
    /remote_mismatch/.test(inventoryConsistency) &&
    /movement_mismatch/.test(inventoryConsistency),
  'Admin should compare local stock, Supabase stock, movement history and pending inventory outbox.',
);
expectRule(
  'Sync diagnostics are visible and exportable',
    /buildSyncDiagnostics/.test(syncDiagnostics) &&
    /createSyncDiagnosticsCsv/.test(syncDiagnostics) &&
    /SyncDiagnosticsPanel/.test(adminUi) &&
    /exportSyncDiagnostics/.test(adminUi) &&
    /staleOutboxCount/.test(syncDiagnostics),
  'Admin should expose grouped sync errors, pending outbox counts, stale queue alerts and support export.',
);
expectRule(
  'Admin local login is protected by environment flags',
  /EXPO_PUBLIC_ENABLE_LOCAL_ADMIN/.test(adminSecurity) &&
    /EXPO_PUBLIC_ADMIN_DEMO_PIN/.test(adminSecurity) &&
    (/isLocalAdminModeEnabled/.test(adminApp) ||
      /isLocalAdminModeEnabled/.test(readFile('apps/admin-app/src/hooks/useAdminSession.ts'))) &&
    /LOCAL_ADMIN_PIN/.test(adminApp) &&
    !/ADMIN_PIN\s*=\s*['"]1234['"]/.test(adminApp) &&
    /EXPO_PUBLIC_ENABLE_LOCAL_ADMIN=false/.test(envExample) &&
    /EXPO_PUBLIC_ADMIN_DEMO_PIN=/.test(envExample),
  'The demo PIN should not be hardcoded; local admin access must be enabled explicitly by environment.',
);
expectRule(
  'Admin sessions migrate away from AsyncStorage when SecureStore is available',
  /SecureStore\.setItemAsync\(SUPABASE_SESSION_KEY, legacySession\)/.test(supabaseClient) &&
    /AsyncStorage\.removeItem\(SUPABASE_SESSION_KEY\)/.test(supabaseClient) &&
    /SecureStore\.setItemAsync\(SUPABASE_SESSION_KEY, value\)/.test(supabaseClient) &&
    /SecureStore\.setItemAsync\(ADMIN_LOCAL_SESSION_KEY, serializedSession\)/.test(adminAuthService) &&
    /AsyncStorage\.removeItem\(ADMIN_LOCAL_SESSION_KEY\)/.test(adminAuthService),
  'Supabase sessions should be stored in SecureStore and legacy AsyncStorage copies should be removed.',
);
expectRule(
  'Admin role permissions are centralized and enforced',
  /canRoleAccessTab/.test(adminPermissions) &&
    /canRolePerform/.test(adminPermissions) &&
    /product\.price\.write/.test(adminPermissions) &&
    /product\.stock\.write/.test(adminPermissions) &&
    /reports\.view/.test(adminPermissions) &&
    /team\.manage/.test(adminPermissions) &&
    /canRoleManageOrderDetails/.test(adminPermissions) &&
    /canRoleChangeOrderStatus/.test(adminPermissions) &&
    /currentStatus === 'ready' && nextStatus === 'delivered'/.test(adminPermissions) &&
    /Order managers can update orders/.test(sql) &&
    /has_admin_permission/.test(sql) &&
    /insufficient_admin_role/.test(sql),
  'Owner, seller and courier permissions should be centralized in TypeScript and hardened in SQL.',
);
expectRule(
  'Advanced admin security protects destructive operations',
  /ADMIN_LOGIN_LOCK_MAX_ATTEMPTS/.test(adminOperationalSecurity) &&
    /getAdminSessionExpiryStatus/.test(adminOperationalSecurity) &&
    /buildStrongConfirmationPhrase/.test(adminOperationalSecurity) &&
    /StrongConfirmationModal/.test(adminApp) &&
    /sessionExpiryStatus\.label/.test(adminApp) &&
    /admin_login_locked/.test(adminApp) &&
    /deviceId/.test(auditService) &&
    /session_id/.test(sql) &&
    /risk_level/.test(sql),
  'Admin login lockout, visible session expiry, strong confirmations and device/session audit fields should exist.',
);
expectRule(
  'Admin performance scales large lists and reports',
  /paginateItems/.test(adminPerformance) &&
    /indexAdminProducts/.test(adminPerformance) &&
    /indexAdminOrders/.test(adminPerformance) &&
    /splitAdminOrdersByLifecycle/.test(adminPerformance) &&
    /buildAdminReportSnapshot/.test(adminPerformance) &&
    /optimizeProductImageUrl/.test(adminPerformance) &&
    /PaginationControls/.test(adminUi) &&
    /paginatedProducts\.items/.test(adminUi) &&
    /paginatedOrders\.items/.test(adminUi) &&
    /reportSnapshot \?/.test(adminUi),
  'Admin should paginate product/order rendering, index searches, separate active/historical orders, optimize images and generate heavy reports on demand.',
);
expectRule(
  'Admin backup and recovery center protects business data',
  /createAdminBackupPayload/.test(adminBackup) &&
    /cashClosures/.test(adminBackup) &&
    /parseAdminBackupJson/.test(adminBackup) &&
    /createCatalogRestorePreview/.test(adminBackup) &&
    /createStockMovementsCsv/.test(adminBackup) &&
    /runAdminBackupRecoveryDrill/.test(adminBackup) &&
    /saveStoredAdminBackup/.test(adminBackupService) &&
    /ensureAutomaticAdminBackup/.test(adminBackupService) &&
    /restoreLocalAdminBackupPayload/.test(adminBackupService) &&
    /admin_backup_runs/.test(sql) &&
    /Owners can insert backup runs/.test(sql) &&
    /renderBackupCenter/.test(adminApp) &&
    /backup_auto_created/.test(adminUi) &&
    /automatic_before_csv_import/.test(adminUi) &&
    /requestCatalogRestore/.test(adminUi) &&
    /requestFullLocalRestore/.test(adminUi) &&
    /runRecoveryDrill/.test(adminUi) &&
    /backup_recovery_drill_run/.test(adminUi) &&
    /restore_catalog/.test(adminOperationalSecurity) &&
    /restore_full_backup/.test(adminOperationalSecurity) &&
    /backup\.manage/.test(adminPermissions),
  'Admin should export full backups, store automatic recovery points locally/remotely, validate restore payloads, restore catalog/local data with confirmation and expose a recovery guide.',
);
expectRule(
  'App observability records customer and admin errors',
  /recordAppErrorEvent/.test(errorMonitoringService) &&
    /loadAppErrorEvents/.test(errorMonitoringService) &&
    /summarizeAppErrorEvents/.test(errorMonitoringService) &&
    /app_error_events/.test(sql) &&
    /Apps can insert error events/.test(sql) &&
    /recordCustomerError/.test(app) &&
    /recordAdminError/.test(adminApp) &&
    /appErrorEvents/.test(adminUi),
  'Client and admin should persist support-friendly error events with screen/action/entity/version context.',
);
expectRule(
  'Payment reconciliation flags Yape and Plin risks',
  /buildPaymentReconciliationReport/.test(paymentReconciliation) &&
    /duplicate_operation_number/.test(paymentReconciliation) &&
    /duplicate_payment_proof/.test(paymentReconciliation) &&
    /missing_payment_evidence/.test(paymentReconciliation) &&
    /review_required/.test(paymentReconciliation) &&
    /paymentReconciliationReport/.test(adminUi) &&
    /Conciliacion Yape\/Plin/.test(adminUi) &&
    /Enviar a revision/.test(adminUi) &&
    /review_required/.test(sql),
  'Admin should flag duplicate digital payments, missing evidence, stale reconciliation and expose a review-required status.',
);
expectRule(
  'Operational incidents and privacy retention are actionable',
  /buildOperationalIncidentCenter/.test(operationalIncidents) &&
    /payment_review/.test(operationalIncidents) &&
    /app_error/.test(operationalIncidents) &&
    /outbox/.test(operationalIncidents) &&
    /stock_critical/.test(operationalIncidents) &&
    /createPrivacySafeAdminReportSnapshot/.test(privacyRetention) &&
    /applyLocalPrivacyRetention/.test(privacyRetention) &&
    /runPrivacyRetentionCleanup/.test(privacyRetentionService) &&
    /run_privacy_retention_cleanup/.test(sql) &&
    /OperationalIncidentCenterPanel/.test(adminUi) &&
    /PrivacyRetentionPanel/.test(adminUi) &&
    /runPrivacyRetentionCleanupNow/.test(adminApp),
  'Admin should consolidate operational incidents and enforce privacy retention/redaction.',
);
expectRule(
  'Operational notifications are generated and shareable',
  /buildOperationalNotifications/.test(operationalNotifications) &&
    /payment_review_stale/.test(operationalNotifications) &&
    /delayed_order/.test(operationalNotifications) &&
    /stock_critical/.test(operationalNotifications) &&
    /outbox_failed/.test(operationalNotifications) &&
    /rate_limit_abuse/.test(operationalNotifications) &&
    /error_spike/.test(operationalNotifications) &&
    /staging_failure/.test(operationalNotifications) &&
    /slack/.test(operationalNotifications) &&
    /webhook/.test(operationalNotifications) &&
    /backup_error/.test(operationalNotifications) &&
    /privacy_retention_error/.test(operationalNotifications) &&
    /createOperationalNotificationWhatsappUrl/.test(operationalNotifications) &&
    /createOperationalNotificationEmailUrl/.test(operationalNotifications) &&
    /sendExternalOperationalAlert/.test(adminApp) &&
    /OperationalNotificationsPanel/.test(adminUi) &&
    /operationalNotifications/.test(adminApp),
  'Admin should automatically surface urgent operational notifications and support WhatsApp/email handoff.',
);
expectRule(
  'Customer cart catalog helpers are extracted from App',
  /sanitizeStoredCart/.test(customerCatalog) &&
    /sanitizeStoredFavorites/.test(customerCatalog) &&
    /applySoldItemsToCatalog/.test(customerCatalog) &&
    /createMessageItemsFromOrder/.test(customerCatalog) &&
    /useCart/.test(useCartHook) &&
    /hydrateCartFromStorage/.test(useCartHook) &&
    !/const sanitizeStoredCart/.test(app) &&
    !/const applySoldItemsToCatalog/.test(app),
  'Cart hydration, persistence and historical order item helpers should live outside App.tsx.',
);
expectRule(
  'Customer experience helpers are testable and wired into the client',
  /deriveCustomerAddresses/.test(customerExperience) &&
    /upsertCustomerAddress/.test(customerExperience) &&
    /buildRepeatOrderLines/.test(customerExperience) &&
    /buildReplacementSuggestions/.test(customerExperience) &&
    /mergeCartLinesWithStock/.test(customerExperience) &&
    /CUSTOMER_ADDRESSES_STORAGE_KEY/.test(customerHooks) &&
    /FastCheckoutPanel/.test(clientUi) &&
    /ReplacementSuggestionsPanel/.test(clientUi) &&
    /CouponBox/.test(clientUi) &&
    /lastOrder=/.test(clientUi),
  'Client should support frequent addresses, quick checkout, repeat-order stock caps, replacements, visible cart coupons and improved order lookup.',
);
expectRule(
  'Admin realtime refreshes orders and products',
  /subscribeAdminRealtime/.test(adminRealtimeService) &&
    /createSupabaseRealtimeUrl/.test(supabaseRealtime) &&
    /createRealtimeJoinMessage/.test(supabaseRealtime) &&
    /isRealtimePostgresChangeMessage/.test(supabaseRealtime) &&
    /loadAdminOrders/.test(adminUi) &&
    /loadProducts\(\{\s*includePrivateFields:\s*true\s*\}\)/.test(adminUi) &&
    /RealtimeStatusPanel/.test(adminUi),
  'Admin should subscribe to Supabase realtime for orders and products and show connection status.',
);
expectRule(
  'Cash close foundation is persisted and testable',
  /calculateCashCloseDraft/.test(cashClose) &&
    /saveCashClosure/.test(cashCloseService) &&
    /closeCashDay/.test(adminApp) &&
    /close_cash_day/.test(migrations),
  'Admin should be able to persist cash closures locally and through the Supabase RPC.',
);
expectRule(
  'Cash close screen captures counted totals, notes, history and CSV',
  /cashCountDraft/.test(adminApp) &&
    /cashCloseNote/.test(adminApp) &&
    /cashClosures/.test(adminApp) &&
    /cashClosurePreview/.test(adminApp) &&
    /exportCashClosuresCsv/.test(adminApp) &&
    /countedTotal/.test(cashCloseService) &&
    /difference/.test(cashCloseService),
  'Cash close UI should collect real counted totals and export closure history.',
);
expectRule(
  'Cash shifts lock closed orders and require difference reasons',
  /createCashShift/.test(cashClose) &&
    /closeCashShift/.test(cashClose) &&
    /isCashDifferenceReasonRequired/.test(cashClose) &&
    /isOrderLockedByCashClosure/.test(cashClose) &&
    /cashDifferenceReason/.test(adminUi) &&
    /openCashShift/.test(adminUi) &&
    /getCashClosureForOrder/.test(readFile('apps/admin-app/src/hooks/useAdminOrderMutations.ts')) &&
    /cash_shifts/.test(sql) &&
    /cash_difference_reason_required/.test(sql) &&
    /is_order_locked_by_cash_closure/.test(sql) &&
    /order_locked_by_cash_closure/.test(sql),
  'Cash operations should open/close shifts, require reasons for differences and prevent edits to closed-cash orders.',
);
expectRule(
  'Inventory purchase entries and suggestions exist',
  /calculateSuggestedPurchaseQuantity/.test(inventoryPlanning) &&
    /savePurchaseEntry/.test(readFile('packages/shared/src/services/purchaseService.ts')) &&
    /createPurchaseEntry/.test(adminUi) &&
    /inventory_purchases/.test(migrations),
  'Restock actions should create purchase-entry foundations.',
);
expectRule(
  'CRM customer notes are persisted',
  /saveCustomerNote/.test(readFile('packages/shared/src/services/customerProfileService.ts')) &&
    /customerNoteInput/.test(
      `${adminApp}\n${readFile('apps/admin-app/src/components/customers/CustomerComponents.tsx')}`,
    ) &&
    /customer_profiles/.test(migrations),
  'Admin CRM should support internal customer notes.',
);
expectRule(
  'Supabase staging validation exercises real RLS, proof, order and stock flows',
  packageJson.scripts?.['staging:supabase'] === 'node scripts/check-staging-supabase.js' &&
    /SUPABASE_STAGING_CONFIRM/.test(stagingSupabaseScript) &&
    /schema_migrations\?select=version,name/.test(stagingSupabaseScript) &&
    /rpc\/create_customer_order/.test(stagingSupabaseScript) &&
    /functions\/v1/.test(stagingSupabaseScript) &&
    /create-payment-proof-upload/.test(stagingSupabaseScript) &&
    /Anonymous direct payment-proof storage upload is blocked/.test(stagingSupabaseScript) &&
    /storage\/v1\/object\/payment-proofs/.test(stagingSupabaseScript) &&
    /Anonymous direct orders PATCH is blocked by RLS/.test(stagingSupabaseScript) &&
    /rpc\/attach_customer_payment_proof/.test(stagingSupabaseScript) &&
    /rpc\/cancel_order/.test(stagingSupabaseScript) &&
    /Stock was not restored/.test(stagingSupabaseScript) &&
    /SUPABASE_STAGING_ALERT_WEBHOOK_URL/.test(stagingSupabaseScript) &&
    /SUPABASE_STAGING_ADMIN_EMAIL/.test(envExample),
  'Staging should verify a real Supabase order, proof upload, RLS block, admin cancel and stock restoration.',
);
expectRule(
  'Safe release preflight is wired into scripts and CI',
  packageJson.scripts?.['release:preflight']?.includes('npm run validate') &&
    packageJson.scripts?.['release:env'] === 'node scripts/check-release-env.js production' &&
    packageJson.scripts?.['release:migrations'] === 'node scripts/check-migrations.js' &&
    packageJson.scripts?.['release:preflight']?.includes('npm run e2e:web') &&
    packageJson.scripts?.['e2e:build'] === 'node scripts/build-e2e-web.js' &&
    packageJson.scripts?.['e2e:web']?.includes('playwright test') &&
    packageJson.scripts?.['e2e:visual']?.includes('playwright test --project=visual-smoke') &&
    packageJson.scripts?.smoke === 'node scripts/smoke-test.js' &&
    /EXPO_PUBLIC_ENABLE_LOCAL_ADMIN/.test(checkReleaseEnv) &&
    /EXPO_PUBLIC_ADMIN_DEMO_PIN/.test(checkReleaseEnv) &&
    /update_product_patch/.test(checkMigrations) &&
    /record_purchase_restock/.test(checkMigrations) &&
    /storage_orphan_proofs_deleted/.test(checkMigrations) &&
    /rpc_rate_limit_exceeded/.test(checkMigrations) &&
    /rpc_rate_limit_alerts/.test(checkMigrations) &&
    /schema_migrations/.test(checkMigrations) &&
    /external_alert_deliveries/.test(checkMigrations) &&
    /operational_alert_acknowledgements/.test(checkMigrations) &&
    /operational_alert_events/.test(checkMigrations) &&
    /operational_health_runs/.test(checkMigrations) &&
    packageJson.scripts?.['health:cron'] === 'node scripts/run-operational-health-check.js' &&
    /renderCheckout/.test(smokeTest) &&
    /webServer/.test(playwrightConfig) &&
    /catalogo -> carrito -> cupon -> checkout/.test(clientE2e) &&
    /MYD-E2E-LOOKUP/.test(clientE2e) &&
    /admin inicia sesion local/.test(adminE2e) &&
    /screenshot/.test(visualSmokeE2e) &&
    fs.existsSync(path.join(rootDir, '.github/workflows/validate.yml')) &&
    fs.existsSync(path.join(rootDir, 'docs/release-checklist.md')) &&
    /npm run staging:supabase/.test(readFile('docs/release-checklist.md')) &&
    /dispatch-operational-alert/.test(readFile('docs/release-checklist.md')) &&
    /run-operational-health-check/.test(readFile('docs/release-checklist.md')),
  'Release should require validate, env checks, migration checks, smoke checks, browser E2E, CI and a publishing checklist.',
);

const failures = checks.filter((check) => !check.condition);

if (failures.length > 0) {
  console.error('Business rule verification failed:');
  failures.forEach((failure) => {
    console.error(`- ${failure.label}: ${failure.detail}`);
  });
  process.exit(1);
}

console.log(`Business rule verification passed (${checks.length} checks).`);
