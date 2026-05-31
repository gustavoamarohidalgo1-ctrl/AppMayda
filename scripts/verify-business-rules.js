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
const appErrorBoundary = readFile('packages/shared/src/components/AppErrorBoundary.tsx');
const auditTrailPanel = readFile('apps/admin-app/src/components/AuditTrailPanel.tsx');
const adminModules = [
  'apps/admin-app/src/modules/CustomersModule.tsx',
  'apps/admin-app/src/modules/DashboardModule.tsx',
  'apps/admin-app/src/modules/FinancialReconciliationModule.tsx',
  'apps/admin-app/src/modules/OrdersModule.tsx',
  'apps/admin-app/src/modules/PurchasesModule.tsx',
  'apps/admin-app/src/modules/ProductsModule.tsx',
  'apps/admin-app/src/modules/PromotionsModule.tsx',
  'apps/admin-app/src/modules/ReportsModule.tsx',
  'apps/admin-app/src/modules/TeamModule.tsx',
].map((relativePath) => readFile(relativePath)).join('\n');
const adminComponents = [
  'apps/admin-app/src/components/common/AdminCommon.tsx',
  'apps/admin-app/src/components/common/AdminObservabilityStrip.tsx',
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
  'apps/admin-app/src/hooks/useAdminApprovalInbox.ts',
  'apps/admin-app/src/hooks/useAdminBackupRestore.ts',
  'apps/admin-app/src/hooks/useAdminCatalog.ts',
  'apps/admin-app/src/hooks/useAdminDashboard.ts',
  'apps/admin-app/src/hooks/useAdminDataBootstrap.ts',
  'apps/admin-app/src/hooks/useAdminExports.ts',
  'apps/admin-app/src/hooks/useAdminOperationalHealth.ts',
  'apps/admin-app/src/hooks/useAdminOrderMutations.ts',
  'apps/admin-app/src/hooks/useAdminOrdersController.ts',
  'apps/admin-app/src/hooks/useAdminProductMutations.ts',
  'apps/admin-app/src/hooks/useAdminPromotionsController.ts',
  'apps/admin-app/src/hooks/useAdminReportsController.ts',
  'apps/admin-app/src/hooks/useAdminSession.ts',
  'apps/admin-app/src/hooks/useStrongConfirmationController.ts',
].map((relativePath) => readFile(relativePath)).join('\n');
const clientUi = `${app}\n${customerScreens}\n${customerComponents}\n${customerHooks}`;
const adminSupport = readFile('apps/admin-app/src/adminAppSupport.ts');
const adminUi = `${adminApp}\n${adminSupport}\n${adminModules}\n${adminComponents}\n${adminHooks}`;
const checkoutFlow = readFile('packages/shared/src/hooks/useCheckoutFlow.ts');
const orderStatus = readFile('packages/shared/src/utils/orderStatus.ts');
const pricing = readFile('packages/shared/src/utils/pricing.ts');
const pricingMargin = readFile('packages/shared/src/utils/pricingMargin.ts');
const competitivePricing = readFile('packages/shared/src/utils/competitivePricing.ts');
const campaignAttribution = readFile('packages/shared/src/utils/campaignAttribution.ts');
const channelCostCenter = readFile('packages/shared/src/utils/channelCostCenter.ts');
const orders = readFile('packages/shared/src/utils/orders.ts');
const customerOrderPayload = readFile('packages/shared/src/utils/customerOrderPayload.ts');
const paymentProof = readFile('packages/shared/src/utils/paymentProof.ts');
const paymentProofService = readFile('packages/shared/src/services/paymentProofService.ts');
const paymentReconciliation = readFile('packages/shared/src/utils/paymentReconciliation.ts');
const postSaleExperience = readFile('packages/shared/src/utils/postSaleExperience.ts');
const productCategoryProfitability = readFile('packages/shared/src/utils/productCategoryProfitability.ts');
const projectedCashFlow = readFile('packages/shared/src/utils/projectedCashFlow.ts');
const operationalIncidents = readFile('packages/shared/src/utils/operationalIncidents.ts');
const operationalHealth = readFile('packages/shared/src/utils/operationalHealth.ts');
const operationalHealthService = readFile('packages/shared/src/services/operationalHealthService.ts');
const operationalNotifications = readFile('packages/shared/src/utils/operationalNotifications.ts');
const orderPreparationQuality = readFile('packages/shared/src/utils/orderPreparationQuality.ts');
const privacyRetention = readFile('packages/shared/src/utils/privacyRetention.ts');
const privacyRetentionService = readFile('packages/shared/src/services/privacyRetentionService.ts');
const storageJson = readFile('packages/shared/src/utils/storageJson.ts');
const syncCenter = readFile('packages/shared/src/utils/syncCenter.ts');
const syncCenterPanel = readFile('packages/shared/src/components/SyncCenterPanel.tsx');
const outboxConflictPanel = readFile('packages/shared/src/components/OutboxConflictPanel.tsx');
const outboxQueuePanel = readFile('packages/shared/src/components/OutboxQueuePanel.tsx');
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
const adminSecurityGovernance = readFile('packages/shared/src/utils/adminSecurityGovernance.ts');
const adminOperationalSecurity = readFile('packages/shared/src/utils/adminOperationalSecurity.ts');
const actionCompliance = readFile('packages/shared/src/utils/actionCompliance.ts');
const approvalWorkflow = readFile('packages/shared/src/utils/approvalWorkflow.ts');
const supportCenter = readFile('packages/shared/src/utils/supportCenter.ts');
const advancedInventory = readFile('packages/shared/src/utils/advancedInventory.ts');
const advancedPromotions = readFile('packages/shared/src/utils/advancedPromotions.ts');
const advancedOrderQuality = readFile('packages/shared/src/utils/orderQualityControl.ts');
const financialReconciliation = readFile('packages/shared/src/utils/financialReconciliation.ts');
const catalogQuality = readFile('packages/shared/src/utils/catalogQuality.ts');
const customerProfitability = readFile('packages/shared/src/utils/customerProfitability.ts');
const demandForecast = readFile('packages/shared/src/utils/demandForecast.ts');
const intelligentPurchasing = readFile('packages/shared/src/utils/intelligentPurchasing.ts');
const lossShrinkage = readFile('packages/shared/src/utils/lossShrinkage.ts');
const operationalAnomaly = readFile('packages/shared/src/utils/operationalAnomaly.ts');
const operationalEventLedger = readFile('packages/shared/src/utils/operationalEventLedger.ts');
const operationalDecisionSimulator = readFile('packages/shared/src/utils/operationalDecisionSimulator.ts');
const operationalTasks = readFile('packages/shared/src/utils/operationalTasks.ts');
const operationalSla = readFile('packages/shared/src/utils/operationalSla.ts');
const optimalAssortment = readFile('packages/shared/src/utils/optimalAssortment.ts');
const postMortemCenter = readFile('packages/shared/src/utils/postMortemCenter.ts');
const promotionExperimentation = readFile('packages/shared/src/utils/promotionExperimentation.ts');
const procureToPay = readFile('packages/shared/src/utils/procureToPay.ts');
const returnsRefunds = readFile('packages/shared/src/utils/returnsRefunds.ts');
const roleOperationsApp = readFile('packages/shared/src/utils/roleOperationsApp.ts');
const salesCatalogHealth = readFile('packages/shared/src/utils/salesCatalogHealth.ts');
const staffPlanning = readFile('packages/shared/src/utils/staffPlanning.ts');
const supplierAccountsPayable = readFile('packages/shared/src/utils/supplierAccountsPayable.ts');
const supplier360 = readFile('packages/shared/src/utils/supplier360.ts');
const sunatCompliance = readFile('packages/shared/src/utils/sunatCompliance.ts');
const multiStoreOperations = readFile('packages/shared/src/utils/multiStoreOperations.ts');
const appConfig = readFile('packages/shared/src/config/appConfig.ts');
const featureFlags = readFile('packages/shared/src/utils/featureFlags.ts');
const goalsBonuses = readFile('packages/shared/src/utils/goalsBonuses.ts');
const ownerDecisionBook = readFile('packages/shared/src/utils/ownerDecisionBook.ts');
const ownerReplenishmentRules = readFile('packages/shared/src/utils/ownerReplenishmentRules.ts');
const storeRiskMap = readFile('packages/shared/src/utils/storeRiskMap.ts');
const adminSecurity = readFile('packages/shared/src/config/adminSecurity.ts');
const auditService = readFile('packages/shared/src/services/auditService.ts');
const supabaseRealtime = readFile('packages/shared/src/utils/supabaseRealtime.ts');
const cashClose = readFile('packages/shared/src/utils/cashClose.ts');
const cashCloseService = readFile('packages/shared/src/services/cashCloseService.ts');
const adminAuthService = readFile('packages/shared/src/services/adminAuthService.ts');
const adminOrderService = readFile('packages/shared/src/services/adminOrderService.ts');
const saveAdminOrdersBody = adminOrderService.match(
  /export const saveAdminOrders[\s\S]*?;\n\nexport const saveAdminOrderPatch/,
)?.[0] ?? '';
const inventoryService = readFile('packages/shared/src/services/inventoryService.ts');
const inventoryPlanning = readFile('packages/shared/src/utils/inventoryPlanning.ts');
const inventoryConsistency = readFile('packages/shared/src/utils/inventoryConsistency.ts');
const inventoryBatchExpiry = readFile('packages/shared/src/utils/inventoryBatchExpiry.ts');
const customerCatalog = readFile('packages/shared/src/utils/customerCatalog.ts');
const customerExperience = readFile('packages/shared/src/utils/customerExperience.ts');
const useCartHook = readFile('packages/shared/src/hooks/useCart.ts');
const productSync = readFile('packages/shared/src/utils/productSync.ts');
const purchaseService = readFile('packages/shared/src/services/purchaseService.ts');
const syncDiagnostics = readFile('packages/shared/src/utils/syncDiagnostics.ts');
const checkReleaseEnv = readFile('scripts/check-release-env.js');
const checkMigrations = readFile('scripts/check-migrations.js');
const envValidation = readFile('scripts/env-validation.js');
const stagingSeedScript = readFile('scripts/seed-staging-supabase.js');
const stagingSupabaseScript = readFile('scripts/check-staging-supabase.js');
const stagingBackupDrillScript = readFile('scripts/check-staging-backup-recovery.js');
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
const mobileE2eCheck = readFile('scripts/check-mobile-e2e.js');
const maestroClientCheckout = readFile('.maestro/client-checkout.yaml');
const maestroClientNetwork = readFile('.maestro/client-offline-online.yaml');
const maestroAdminLogin = readFile('.maestro/admin-login.yaml');
const maestroReadme = readFile('.maestro/README.md');
const stagingRunbook = readFile('docs/staging-runbook.md');
const releaseWorkflow = readFile('.github/workflows/validate.yml');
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
  'Customer payment proof uploads are idempotent across retries',
  /createPaymentProofUploadKey/.test(paymentProofService) &&
    /idempotencyKey/.test(paymentProofService) &&
    /isDuplicateStorageObjectError/.test(paymentProofService) &&
    /alreadyUploaded/.test(edgePaymentProofFunction) &&
    /alreadyAttached/.test(edgePaymentProofFunction) &&
    /findStorageObject/.test(edgePaymentProofFunction) &&
    /inFlightOutboxEntryIds/.test(outboxExecutorService) &&
    /paymentProofUploadKey/.test(readFile('src/hooks/customer/useCustomerCheckout.ts')) &&
    /comprobante ya subido sin duplicar/.test(clientE2e) &&
    /duplicateUploadAttempts/.test(clientE2e),
  'Payment proof retry should reuse a stable upload key, resume uploaded objects and avoid duplicate outbox execution.',
);
expectRule(
  'Customer payment proof upload failures can be retried from outbox',
  /retryFailedOutboxEntriesNow/.test(readFile('packages/shared/src/services/outboxService.ts')) &&
    /retryFailedOutboxEntriesNow/.test(customerOrders) &&
    /failUploadAttempts/.test(clientE2e) &&
    /comprobante Yape fallido/.test(clientE2e) &&
    /paymentProofOutboxStatuses:\s*\['failed'\]/.test(clientE2e) &&
    /paymentProofUploadStatus:\s*'uploaded'/.test(clientE2e),
  'A failed customer proof upload should stay in outbox and succeed when the customer taps retry.',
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
    'tests/approvalWorkflow.test.ts',
    'tests/adminPermissions.test.ts',
    'tests/customerCatalog.test.ts',
    'tests/customerExperience.test.ts',
    'tests/advancedGrowthEngines.test.ts',
    'tests/financialReconciliation.test.ts',
    'tests/inventoryConsistency.test.ts',
    'tests/multiStoreOperations.test.ts',
    'tests/productSync.test.ts',
    'tests/syncDiagnostics.test.ts',
    'tests/supabaseRealtime.test.ts',
    'tests/adminOperationalSecurity.test.ts',
    'tests/adminDatabaseSecurity.test.ts',
    'tests/adminBackup.test.ts',
    'tests/supportCenter.test.ts',
    'tests/paymentReconciliation.test.ts',
    'tests/catalogQuality.test.ts',
    'tests/demandForecast.test.ts',
    'tests/operationalDecisionSimulator.test.ts',
    'tests/pricingMargin.test.ts',
    'tests/procureToPay.test.ts',
    'tests/supplierAccountsPayable.test.ts',
    'tests/supplier360.test.ts',
    'tests/sunatCompliance.test.ts',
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
  'Admin outbox queue is visible and actionable',
  /OutboxQueuePanel/.test(adminUi) &&
    /admin-outbox-queue-panel/.test(outboxQueuePanel) &&
    /sortOutboxEntriesForDisplay/.test(outboxQueuePanel) &&
    /Ultimo error/.test(outboxQueuePanel) &&
    /Proximo reintento/.test(outboxQueuePanel) &&
    /Reintentar/.test(outboxQueuePanel) &&
    /Descartar/.test(outboxQueuePanel) &&
    /resolveOutboxEntry/.test(readFile('apps/admin-app/src/hooks/useAdminDataBootstrap.ts')),
  'Admin should show queued, failed and conflicting outbox entries with retry/discard controls.',
);
expectRule(
  'Admin local login is protected by environment flags',
  /EXPO_PUBLIC_ENABLE_LOCAL_ADMIN/.test(appConfig) &&
    /EXPO_PUBLIC_ADMIN_DEMO_PIN/.test(appConfig) &&
    /appConfig\.admin/.test(adminSecurity) &&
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
  'Admin permission visibility explains active and blocked actions',
  /AdminBlockedActionLine/.test(adminSecurityGovernance) &&
    /currentRoleBlockedActions/.test(adminSecurityGovernance) &&
    /blockedActions/.test(adminSecurityGovernance) &&
    /Acciones bloqueadas para tu rol/.test(adminUi) &&
    /admin-current-blocked-actions/.test(adminUi) &&
    /Bloqueos visibles/.test(adminUi) &&
    /admin-member-permissions/.test(adminUi) &&
    /Pide a un dueno cambiar el rol/.test(adminSecurityGovernance) &&
    /currentRoleBlockedActions/.test(readFile('tests/adminSecurityGovernance.test.ts')),
  'Admin team/security UI should show current role permissions, blocked actions and plain reasons for each role.',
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
  'High-risk approvals require owner, reason and strong confirmation',
  /stock_adjustment_large/.test(approvalWorkflow) &&
    /order_cancel/.test(approvalWorkflow) &&
    /backup_restore/.test(approvalWorkflow) &&
    /validateCriticalApprovalReason/.test(approvalWorkflow) &&
    /createCriticalApprovalRequest/.test(approvalWorkflow) &&
    /approveCriticalApprovalRequest/.test(approvalWorkflow) &&
    /approve_stock_adjustment/.test(adminOperationalSecurity) &&
    /strong-confirmation-reason-input/.test(adminUi) &&
    /requiresOwnerApproval/.test(adminUi) &&
    /approval_reason/.test(adminUi) &&
    /shouldRequireLargeStockAdjustmentApproval/.test(adminUi) &&
    /backup_restore/.test(adminUi) &&
    /order_cancel/.test(adminUi),
  'Price, product archive, stock adjustment, cash difference, role, cancellation and restore actions should require owner approval, reason and exact phrase confirmation.',
);
expectRule(
  'Admin audit center filters and highlights critical changes',
  /AuditRiskFilter/.test(auditTrailPanel) &&
    /entityQuery/.test(auditTrailPanel) &&
    /admin-audit-critical-center/.test(auditTrailPanel) &&
    /Cambios criticos/.test(auditTrailPanel) &&
    /isCriticalAuditEvent/.test(auditTrailPanel) &&
    /payment/.test(auditTrailPanel) &&
    /cash/.test(auditTrailPanel) &&
    /admin_user/.test(auditTrailPanel) &&
    /stock/.test(auditTrailPanel) &&
    /restore/.test(auditTrailPanel),
  'Audit center should highlight critical payment, cash, stock, role and restore changes with filters by risk, actor, entity and store.',
);
expectRule(
  'Admin order support 360 joins operational context',
  /buildOrderSupport360Report/.test(supportCenter) &&
    /Support360Report/.test(supportCenter) &&
    /paymentProof/.test(supportCenter) &&
    /cashClosure/.test(supportCenter) &&
    /whatsappEvents/.test(supportCenter) &&
    /appErrors/.test(supportCenter) &&
    /outboxEntries/.test(supportCenter) &&
    /stockMovements/.test(supportCenter) &&
    /syncEvents/.test(supportCenter) &&
    /Support360Panel/.test(adminUi) &&
    /admin-order-support-360/.test(adminUi) &&
    /support360Report/.test(adminApp) &&
    /order_whatsapp_opened/.test(adminUi) &&
    /buildOrderSupport360Report/.test(readFile('tests/supportCenter.test.ts')),
  'Orders screen should search by order ID or phone and show order, customer, proof, cash, stock, audit, sync, errors, WhatsApp history and recommended actions.',
);
expectRule(
  'Returns and refunds center formalizes post-sale resolution',
  /buildReturnsRefundsReport/.test(returnsRefunds) &&
    /refundExposure/.test(returnsRefunds) &&
    /approvalRequired/.test(returnsRefunds) &&
    /stockAction/.test(returnsRefunds) &&
    /paymentAction/.test(returnsRefunds) &&
    /paymentProofStatus/.test(returnsRefunds) &&
    /auditCount/.test(returnsRefunds) &&
    /returnsRefundsReport/.test(adminApp) &&
    /admin-returns-refunds-center/.test(adminUi) &&
    /Devoluciones y reembolsos/.test(adminUi) &&
    /returns and refunds report formalizes/.test(readFile('tests/returnsRefunds.test.ts')),
  'Orders should formalize replacements, coupons and refunds by crossing claims, payment proof state, stock actions, cash closure, approvals, evidence and audit history.',
);
expectRule(
  'Orders expose a complete pick-pack-dispatch workflow',
  /buildPickPackDispatchReport/.test(orderPreparationQuality) &&
    /deliveryEvidenceUri/.test(orderPreparationQuality) &&
    /PickPackDispatchReport/.test(orderPreparationQuality) &&
    /pickPackDispatchReport/.test(adminApp) &&
    /Pick, pack y despacho/.test(adminUi) &&
    /Foto entrega/.test(adminUi) &&
    /buildPickPackDispatchReport/.test(readFile('tests/orderPreparationQuality.test.ts')),
  'Order operations should show pick, pack, dispatch, responsible, SLA, missing items, substitutions, delivery evidence and preparer error control.',
);
expectRule(
  'Multi-store operations include transfer suggestions and store scope metrics',
  /buildMultiStoreOperationsReport/.test(multiStoreOperations) &&
    /buildStoreTransferSuggestions/.test(multiStoreOperations) &&
    /createStoreTransferStockMovements/.test(multiStoreOperations) &&
    /transferOpportunityCount/.test(multiStoreOperations) &&
    /permissionSummary/.test(multiStoreOperations) &&
    /multiStoreOperationsReport/.test(adminApp) &&
    /admin-multi-store-operations/.test(adminUi) &&
    /Stock, caja, permisos y transferencias/.test(adminUi) &&
    /buildMultiStoreOperationsReport/.test(readFile('tests/multiStoreOperations.test.ts')),
  'Admin should summarize stock, cash, orders, users, reports and permissions by store and alert when one store can cover another store shortage.',
);
expectRule(
  'Feature flags support controlled rollout by environment, role, store and user',
  /FeatureFlagRule/.test(featureFlags) &&
    /environments/.test(featureFlags) &&
    /roles/.test(featureFlags) &&
    /storeIds/.test(featureFlags) &&
    /userEmails/.test(featureFlags) &&
    /rolloutPercent/.test(featureFlags) &&
    /parseFeatureFlagConfig/.test(featureFlags) &&
    /createFeatureFlagReport/.test(featureFlags) &&
    /EXPO_PUBLIC_FEATURE_FLAGS/.test(appConfig) &&
    /EXPO_PUBLIC_APP_ENV/.test(appConfig) &&
    /featureFlagReport/.test(adminApp) &&
    /feature-flags/.test(adminApp) &&
    /canUseAdvancedPromotions/.test(adminApp) &&
    /canUseFinancialReconciliation/.test(adminApp) &&
    /canUseBackupRecoveryDrill/.test(adminApp) &&
    /environment, role, store and user rollout rules/.test(readFile('tests/featureFlags.test.ts')),
  'Feature flags should be configurable from Expo public env and evaluated against environment, role, store, user and rollout percent.',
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
    /criticalReadiness/.test(adminBackup) &&
    /minimumCriticalCounts/.test(adminBackup) &&
    /Dataset critico/.test(adminBackup) &&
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
    /createErrorBoundaryMetadata/.test(errorMonitoringService) &&
    /componentDidCatch/.test(appErrorBoundary) &&
    /app-error-boundary-retry/.test(appErrorBoundary) &&
    /summarizeAppErrorEvents/.test(errorMonitoringService) &&
    /app_error_events/.test(sql) &&
    /Apps can insert error events/.test(sql) &&
    /customer_error_boundary_caught/.test(app) &&
    /admin_error_boundary_caught/.test(adminUi) &&
    /recordCustomerError/.test(app) &&
    /recordAdminError/.test(adminApp) &&
    /appErrorEvents/.test(adminUi),
  'Client and admin should persist support-friendly error events with screen/action/entity/version context and catch render crashes at the app root.',
);
expectRule(
  'Admin exposes a persistent production observability strip',
  /adminObservability/.test(adminApp) &&
    /AdminObservabilityStrip/.test(adminUi) &&
    /admin-observability-strip/.test(adminUi) &&
    /APPMAYDA_APP_VERSION/.test(adminApp) &&
    /EXPECTED_SCHEMA_MIGRATION_VERSION/.test(adminApp) &&
    /syncDiagnostics/.test(adminApp) &&
    /operationalHealthSummary/.test(adminApp) &&
    /operationalHealthRuns/.test(adminApp) &&
    /roleLabels\[adminRole\]/.test(adminApp) &&
    /AppPanel/.test(adminUi) &&
    /AppBadge/.test(adminUi) &&
    /admin-observability-strip/.test(adminE2e),
  'Admin shell should show remote/local mode, last sync, app/schema versions, Edge health, active role and recent errors using shared UI primitives.',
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
  'Admin payment approval flow is explicit, noted and audited',
  /paymentApprovalActions/.test(adminUi) &&
    /Aprobar pago/.test(adminUi) &&
    /Enviar a revision/.test(adminUi) &&
    /Rechazar pago/.test(adminUi) &&
    /payment-review-note/.test(adminUi) &&
    /Nota requerida/.test(adminUi) &&
    /approval_action/.test(adminUi) &&
    /paid/.test(adminUi) &&
    /order_payment_status_changed/.test(adminUi) &&
    /CAMBIAR PAGO/.test(adminOperationalSecurity) &&
    /payment-approve-button/.test(adminE2e) &&
    /change_payment_status_confirmed/.test(adminE2e),
  'Admin should approve, review or reject Yape/Plin proofs only with a note, strong confirmation and audit trail.',
);
expectRule(
  'Admin bulk order snapshots cannot PATCH remote orders directly',
  /saveAdminOrderPatch/.test(adminOrderService) &&
    /syncOrderStatusRpc/.test(adminOrderService) &&
    /syncPaymentStatusRpc/.test(adminOrderService) &&
    /syncCourierAssignmentRpc/.test(adminOrderService) &&
    /Guardado masivo remoto bloqueado por seguridad/.test(saveAdminOrdersBody) &&
    !/supabaseFetch\(`orders\?id=eq/.test(saveAdminOrdersBody) &&
    /No se pudo cargar pedidos remotos; el admin esta usando respaldo local/.test(adminOrderService),
  'Critical admin order writes should use audited RPC helpers; full snapshots stay local and remote fallback must be visible in sync events.',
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
    /sendExternalOperationalAlert/.test(adminUi) &&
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
  'Advanced inventory predicts stockouts and supplier replenishment',
  /buildAdvancedInventoryReport/.test(advancedInventory) &&
    /physicalStock/.test(advancedInventory) &&
    /reservedStock/.test(advancedInventory) &&
    /availableStock/.test(advancedInventory) &&
    /predictedStockoutDays/.test(advancedInventory) &&
    /recommendedPurchaseQuantity/.test(advancedInventory) &&
    /recommendedSupplierName/.test(advancedInventory) &&
    /turnoverRate/.test(advancedInventory) &&
    /stockoutRisk/.test(advancedInventory) &&
    /admin-advanced-inventory-stockout/.test(adminUi) &&
    /Quiebre/.test(adminUi) &&
    /Proveedor/.test(adminUi) &&
    /recommendedSupplierName/.test(readFile('tests/advancedGrowthEngines.test.ts')),
  'Inventory should separate physical/reserved/available stock and surface rotation, waste, expiration, purchase suggestions, supplier and stockout prediction.',
);
expectRule(
  'Advanced finance reconciliation crosses operational money flows',
  /buildAdvancedFinancialReconciliationReport/.test(financialReconciliation) &&
    /cash_closure/.test(financialReconciliation) &&
    /digital_payment/.test(financialReconciliation) &&
    /expense/.test(financialReconciliation) &&
    /purchase/.test(financialReconciliation) &&
    /conciliated/.test(financialReconciliation) &&
    /duplicated/.test(financialReconciliation) &&
    /missing/.test(financialReconciliation) &&
    /observed/.test(financialReconciliation) &&
    /pending/.test(financialReconciliation) &&
    /advancedFinancialReconciliationReport/.test(adminApp) &&
    /admin-advanced-financial-reconciliation/.test(adminUi) &&
    /Pedidos, caja, pagos, compras y gastos/.test(adminUi) &&
    /buildAdvancedFinancialReconciliationReport/.test(readFile('tests/financialReconciliation.test.ts')),
  'Finance should cross orders, cash closures, Yape/Plin, refunds, expenses, purchases and differences with conciliated/observed/pending/missing/duplicated states.',
);
expectRule(
  'Operational tasks center assigns work with evidence and closure',
  /buildOperationalTasksReport/.test(operationalTasks) &&
    /OperationalTaskLine/.test(operationalTasks) &&
    /assignedTo/.test(operationalTasks) &&
    /closeChecklist/.test(operationalTasks) &&
    /evidence/.test(operationalTasks) &&
    /payments/.test(operationalTasks) &&
    /suppliers/.test(operationalTasks) &&
    /sync/.test(operationalTasks) &&
    /operationalTasksReport/.test(adminApp) &&
    /admin-operational-tasks-center/.test(adminUi) &&
    /Responsables, evidencia y cierre/.test(adminUi) &&
    /operational tasks turn alerts into assigned work/.test(readFile('tests/operationalTasks.test.ts')),
  'Operational alerts, stockouts, observed orders, payment issues, cash differences, supplier risks and sync failures should become assignable tasks with evidence and close steps.',
);
expectRule(
  'Operational anomaly engine detects fraud-like patterns with risk scores',
  /buildOperationalAnomalyReport/.test(operationalAnomaly) &&
    /stock_adjustment_pattern/.test(operationalAnomaly) &&
    /discount_outlier/.test(operationalAnomaly) &&
    /duplicate_payment_proof/.test(operationalAnomaly) &&
    /cash_close_difference/.test(operationalAnomaly) &&
    /claim_cluster/.test(operationalAnomaly) &&
    /role_change/.test(operationalAnomaly) &&
    /supplier_overprice/.test(operationalAnomaly) &&
    /riskScore/.test(operationalAnomaly) &&
    /operationalAnomalyReport/.test(adminApp) &&
    /admin-operational-anomaly-engine/.test(adminUi) &&
    /Antifraude operativo/.test(adminUi) &&
    /operational anomaly engine scores fraud/.test(readFile('tests/operationalAnomaly.test.ts')),
  'Dashboard should detect unusual stock adjustments, discounts, cancellations, duplicate proofs, suspicious cash closes, repeated claims, role changes and supplier overprice with a risk score and recommended actions.',
);
expectRule(
  'Action compliance engine audits sensitive action permissions and execution path',
  /buildActionComplianceReport/.test(actionCompliance) &&
    /roleCompliant/.test(actionCompliance) &&
    /storeCompliant/.test(actionCompliance) &&
    /approvalRequired/.test(actionCompliance) &&
    /auditGenerated/.test(actionCompliance) &&
    /reasonWritten/.test(actionCompliance) &&
    /limitRespected/.test(actionCompliance) &&
    /rpcCompliant/.test(actionCompliance) &&
    /actionComplianceReport/.test(adminApp) &&
    /admin-action-compliance-engine/.test(adminUi) &&
    /Cumplimiento por accion/.test(adminUi) &&
    /action compliance report checks role/.test(readFile('tests/actionCompliance.test.ts')),
  'Dashboard should show whether sensitive actions comply with role, store scope, approval, audit, reason, limits and RPC/local execution requirements.',
);
expectRule(
  'Post-mortem center opens cases from severe operational failures',
  /buildPostMortemReport/.test(postMortemCenter) &&
    /rootCauseHypothesis/.test(postMortemCenter) &&
    /preventiveAction/.test(postMortemCenter) &&
    /followUpAt/.test(postMortemCenter) &&
    /claim_cost/.test(postMortemCenter) &&
    /stockout/.test(postMortemCenter) &&
    /cash_difference/.test(postMortemCenter) &&
    /sync_failure/.test(postMortemCenter) &&
    /postMortemReport/.test(adminApp) &&
    /admin-postmortem-center/.test(adminUi) &&
    /Post-mortem operativo/.test(adminUi) &&
    /post mortem report opens cases/.test(readFile('tests/postMortemCenter.test.ts')),
  'Dashboard should turn severe crashes, costly claims, stockouts, cash differences, sync failures and payment incidents into post-mortem cases with root cause, owner, preventive action and follow-up date.',
);
expectRule(
  'Role operations app gives preparers and couriers focused task lists',
  /buildRoleOperationsReport/.test(roleOperationsApp) &&
    /RoleOperationsTask/.test(roleOperationsApp) &&
    /scanRequired/.test(roleOperationsApp) &&
    /evidenceRequired/.test(roleOperationsApp) &&
    /cashToCollect/.test(roleOperationsApp) &&
    /offlineReady/.test(roleOperationsApp) &&
    /routeHint/.test(roleOperationsApp) &&
    /roleOperationsReport/.test(adminApp) &&
    /admin-role-operations-app/.test(adminUi) &&
    /Preparador y repartidor/.test(adminUi) &&
    /role operations app creates simple/.test(readFile('tests/roleOperationsApp.test.ts')),
  'Dashboard should expose simple role-based work queues for preparation and dispatch, including scan/confirmation, evidence, route, cash collection, incidents and offline state.',
);
expectRule(
  'Operational SLA tracks flow deadlines and estimated penalties',
  /buildOperationalSlaReport/.test(operationalSla) &&
    /new_order/.test(operationalSla) &&
    /payment/.test(operationalSla) &&
    /preparation/.test(operationalSla) &&
    /dispatch/.test(operationalSla) &&
    /claim/.test(operationalSla) &&
    /purchase/.test(operationalSla) &&
    /cash_close/.test(operationalSla) &&
    /penaltyEstimate/.test(operationalSla) &&
    /operationalSlaReport/.test(adminApp) &&
    /admin-operational-sla-center/.test(adminUi) &&
    /Semaforos por flujo y responsable/.test(adminUi) &&
    /operational SLA report tracks flow deadlines/.test(readFile('tests/operationalSla.test.ts')),
  'Admin should expose SLA targets, semaphores, deadlines, owners and estimated penalties across order, payment, preparation, dispatch, claim, supplier, purchase and cash flows.',
);
expectRule(
  'Owner decision book records critical decisions and outcomes',
  /buildOwnerDecisionBookReport/.test(ownerDecisionBook) &&
    /promotion_approval/.test(ownerDecisionBook) &&
    /price_change/.test(ownerDecisionBook) &&
    /large_purchase/.test(ownerDecisionBook) &&
    /stock_adjustment/.test(ownerDecisionBook) &&
    /cash_difference/.test(ownerDecisionBook) &&
    /role_change/.test(ownerDecisionBook) &&
    /backup_restore/.test(ownerDecisionBook) &&
    /outcomeStatus/.test(ownerDecisionBook) &&
    /ownerDecisionBookReport/.test(adminApp) &&
    /admin-owner-decision-book/.test(adminUi) &&
    /Decisiones, impacto y resultado/.test(adminUi) &&
    /owner decision book records critical decisions/.test(readFile('tests/ownerDecisionBook.test.ts')),
  'Dashboard should keep a decision book for owner approvals, sensitive changes, expected impact, responsible person and later outcome.',
);
expectRule(
  'Staff planning recommends role coverage by demand slot',
  /buildStaffPlanningReport/.test(staffPlanning) &&
    /cashierCount/.test(staffPlanning) &&
    /preparerCount/.test(staffPlanning) &&
    /courierCount/.test(staffPlanning) &&
    /supportCount/.test(staffPlanning) &&
    /demandForecastReport/.test(staffPlanning) &&
    /staffPlanningReport/.test(adminApp) &&
    /admin-staff-planning-demand/.test(adminUi) &&
    /Personal por demanda y franja/.test(adminUi) &&
    /staff planning suggests people/.test(readFile('tests/staffPlanning.test.ts')),
  'Dashboard should suggest cashier, preparer, courier and support staffing by time slot using historical orders and forecast demand.',
);
expectRule(
  'Store risk map scores operational risk by branch',
  /buildStoreRiskMapReport/.test(storeRiskMap) &&
    /stockRiskCount/.test(storeRiskMap) &&
    /cashDifference/.test(storeRiskMap) &&
    /delayedOrderCount/.test(storeRiskMap) &&
    /paymentIssueCount/.test(storeRiskMap) &&
    /supplierIssueCount/.test(storeRiskMap) &&
    /claimCount/.test(storeRiskMap) &&
    /syncIssueCount/.test(storeRiskMap) &&
    /permissionIssueCount/.test(storeRiskMap) &&
    /storeRiskMapReport/.test(adminApp) &&
    /admin-store-risk-map/.test(adminUi) &&
    /Score operativo por sucursal/.test(adminUi) &&
    /store risk map scores branches/.test(readFile('tests/storeRiskMap.test.ts')),
  'Dashboard should combine stock, cash, delayed orders, payments, suppliers, claims, sync, permissions and sales into a store-level risk score.',
);
expectRule(
  'Loss and shrinkage engine tracks costs, causes and prevention',
  /buildLossShrinkageReport/.test(lossShrinkage) &&
    /expiration/.test(lossShrinkage) &&
    /breakage/.test(lossShrinkage) &&
    /preparation_error/.test(lossShrinkage) &&
    /excessive_discount/.test(lossShrinkage) &&
    /refund_return/.test(lossShrinkage) &&
    /internal_theft_risk/.test(lossShrinkage) &&
    /rootCause/.test(lossShrinkage) &&
    /lossShrinkageReport/.test(adminApp) &&
    /admin-loss-shrinkage-engine/.test(adminUi) &&
    /Costo, causa raiz y prevencion/.test(adminUi) &&
    /loss and shrinkage report groups/.test(readFile('tests/lossShrinkage.test.ts')),
  'Dashboard should quantify mermas by expiration, breakage, prep errors, discounts, returns, stockouts, cash differences and internal-risk signals with owners and preventive actions.',
);
expectRule(
  'Goals and bonuses engine scores people by role and store',
  /buildGoalsBonusesReport/.test(goalsBonuses) &&
    /sales/.test(goalsBonuses) &&
    /margin/.test(goalsBonuses) &&
    /quality/.test(goalsBonuses) &&
    /punctuality/.test(goalsBonuses) &&
    /recovery/.test(goalsBonuses) &&
    /cashBalanced/.test(goalsBonuses) &&
    /bonusAmount/.test(goalsBonuses) &&
    /goalsBonusesReport/.test(adminApp) &&
    /admin-goals-bonuses-engine/.test(adminUi) &&
    /Ventas, margen, calidad y caja/.test(adminUi) &&
    /goals and bonuses calculate progress/.test(readFile('tests/goalsBonuses.test.ts')),
  'Team module should calculate goals and bonus eligibility by sales, margin, quality, punctuality, customer recovery, errors and cash balance per role/store.',
);
expectRule(
  'Customer profitability calculates real margin and segment value',
  /buildCustomerProfitabilityReport/.test(customerProfitability) &&
    /realMarginRate/.test(customerProfitability) &&
    /futureValueEstimate/.test(customerProfitability) &&
    /discountAmount/.test(customerProfitability) &&
    /deliveryCost/.test(customerProfitability) &&
    /claimCost/.test(customerProfitability) &&
    /customerProfitabilityReport/.test(adminApp) &&
    /admin-customer-profitability-engine/.test(adminUi) &&
    /Margen real por cliente y segmento/.test(adminUi) &&
    /customer profitability calculates real margin/.test(readFile('tests/customerProfitability.test.ts')),
  'Customer module should calculate real profitability by customer and segment, including discounts, delivery cost, claims and future value.',
);
expectRule(
  'Post-sale experience center measures recovery and operational satisfaction',
  /buildPostSaleExperienceReport/.test(postSaleExperience) &&
    /repurchaseAfterClaim/.test(postSaleExperience) &&
    /responseHours/.test(postSaleExperience) &&
    /returnRefundCount/.test(postSaleExperience) &&
    /paymentIssueCount/.test(postSaleExperience) &&
    /substitutionCount/.test(postSaleExperience) &&
    /postSaleExperienceReport/.test(adminApp) &&
    /admin-post-sale-experience/.test(adminUi) &&
    /Experiencia postventa/.test(adminUi) &&
    /post sale experience measures claims/.test(readFile('tests/postSaleExperience.test.ts')),
  'Customer module should measure post-sale experience across claims, delays, substitutions, observed payment proofs, returns/refunds, response time, repurchase and recovered/lost customers.',
);
expectRule(
  'Advanced order quality tracks causes, responsible people and prevention',
  /buildAdvancedOrderQualityReport/.test(advancedOrderQuality) &&
    /pre_dispatch/.test(advancedOrderQuality) &&
    /post_dispatch/.test(advancedOrderQuality) &&
    /payment_proof/.test(advancedOrderQuality) &&
    /responsibleRanking/.test(advancedOrderQuality) &&
    /preventiveAction/.test(advancedOrderQuality) &&
    /advancedOrderQualityReport/.test(adminApp) &&
    /admin-order-quality-control/.test(adminUi) &&
    /Control avanzado de calidad/.test(adminUi) &&
    /advanced order quality ranks/.test(readFile('tests/orderQualityControl.test.ts')),
  'Orders should track missing products, substitutions, claims, delays, payment proof issues, evidence gaps, responsible people, cost impact and preventive actions.',
);
expectRule(
  'Advanced promotion engine governs profitability, stock and calendar rollout',
  /buildAdvancedPromotionReport/.test(advancedPromotions) &&
    /two_for_one/.test(advancedPromotions) &&
    /volume_discount/.test(advancedPromotions) &&
    /combo_dynamic/.test(advancedPromotions) &&
    /crm_segment/.test(advancedPromotions) &&
    /weekdayRuleCount/.test(advancedPromotions) &&
    /maxStockToCommit/.test(advancedPromotions) &&
    /autoBlockReason/.test(advancedPromotions) &&
    /stockLimitedCount/.test(advancedPromotions) &&
    /advancedPromotionReport/.test(adminApp) &&
    /Auto bloqueo/.test(adminUi) &&
    /Stock limite/.test(adminUi) &&
    /advanced promotion engine evaluates 2x1/.test(readFile('tests/advancedPromotions.test.ts')),
  'Promotions should cover profitable volume, controlled 2x1, dynamic combos, segment coupons, weekday/calendar rules, stock limits and automatic margin/stock blocks.',
);
expectRule(
  'Promotion A/B experimentation compares test groups against controls',
  /buildPromotionExperimentReport/.test(promotionExperimentation) &&
    /controlOrderCount/.test(promotionExperimentation) &&
    /marginDelta/.test(promotionExperimentation) &&
    /repurchaseDelta/.test(promotionExperimentation) &&
    /stockoutCount/.test(promotionExperimentation) &&
    /claimCount/.test(promotionExperimentation) &&
    /promotionExperimentReport/.test(adminApp) &&
    /admin-promotion-ab-experiments/.test(adminUi) &&
    /Control, margen y recompra/.test(adminUi) &&
    /promotion experimentation compares test and control/.test(readFile('tests/promotionExperimentation.test.ts')),
  'Promotions should run A/B experiments by product, segment and store with control groups, margin, repurchase, stockout and claim signals before rollout.',
);
expectRule(
  'Campaign attribution links WhatsApp and promotions to margin outcomes',
  /buildCampaignAttributionReport/.test(campaignAttribution) &&
    /segment_whatsapp/.test(campaignAttribution) &&
    /messageCount/.test(campaignAttribution) &&
    /couponOrderCount/.test(campaignAttribution) &&
    /repurchaseCount/.test(campaignAttribution) &&
    /claimCount/.test(campaignAttribution) &&
    /campaignAttributionReport/.test(adminApp) &&
    /admin-campaign-attribution/.test(adminUi) &&
    /Atribucion comercial/.test(adminUi) &&
    /campaign attribution measures WhatsApp/.test(readFile('tests/campaignAttribution.test.ts')),
  'Promotions should attribute campaign and WhatsApp activity to orders, revenue, real margin, coupon usage, repurchase and claims before scaling.',
);
expectRule(
  'Channel cost center compares profitability by WhatsApp delivery and customer type',
  /buildChannelCostCenterReport/.test(channelCostCenter) &&
    /whatsapp/.test(channelCostCenter) &&
    /delivery/.test(channelCostCenter) &&
    /pickup/.test(channelCostCenter) &&
    /campaign/.test(channelCostCenter) &&
    /recurrent_customer/.test(channelCostCenter) &&
    /new_customer/.test(channelCostCenter) &&
    /deliveryCost/.test(channelCostCenter) &&
    /operationalCost/.test(channelCostCenter) &&
    /repurchaseCount/.test(channelCostCenter) &&
    /channelCostCenterReport/.test(adminApp) &&
    /admin-channel-cost-center/.test(adminUi) &&
    /Costos por canal/.test(adminUi) &&
    /channel cost center compares WhatsApp/.test(readFile('tests/channelCostCenter.test.ts')),
  'Reports should measure margin by channel, including WhatsApp, store, delivery, pickup, campaign, recurrent and new customers with delivery, discount, claim, payment issue, operational cost and repurchase signals.',
);
expectRule(
  'Demand forecast projects calendar demand for purchases and staffing',
  /buildDemandForecastReport/.test(demandForecast) &&
    /quincena\/fin de mes/.test(demandForecast) &&
    /manual_weather/.test(demandForecast) &&
    /holiday/.test(demandForecast) &&
    /campaign/.test(demandForecast) &&
    /staffingHint/.test(demandForecast) &&
    /demandForecastReport/.test(adminApp) &&
    /admin-demand-forecast-calendar/.test(adminUi) &&
    /Demanda, stock y dotacion/.test(adminUi) &&
    /demand forecast combines calendar/.test(readFile('tests/demandForecast.test.ts')),
  'Dashboard should forecast demand by product, weekday, fortnight/month-end, holidays, campaigns and manual weather with stock and staffing signals.',
);
expectRule(
  'Supplier 360 profiles price, delivery, debt and alternatives',
  /buildSupplier360Report/.test(supplier360) &&
    /deliveryComplianceRate/.test(supplier360) &&
    /averageLeadTimeDays/.test(supplier360) &&
    /priceTrend/.test(supplier360) &&
    /alternativeSupplierName/.test(supplier360) &&
    /differenceAmount/.test(supplier360) &&
    /creditNoteAmount/.test(supplier360) &&
    /supplier360Report/.test(adminApp) &&
    /admin-supplier-360/.test(adminUi) &&
    /Precios, cumplimiento y alternativas/.test(adminUi) &&
    /supplier 360 ranks providers/.test(readFile('tests/supplier360.test.ts')),
  'Purchases should expose supplier price history, delivery compliance, invoice differences, credit notes, debt, products, ranking and alternative suppliers.',
);
expectRule(
  'Real-time pricing protects margin, discounts and supplier cost trend',
  /buildPricingGuardReport/.test(pricingMargin) &&
    /evaluatePromotionMarginGuard/.test(pricingMargin) &&
    /maximumSafeDiscountAmount/.test(pricingMargin) &&
    /historicalCostCoverageCount/.test(pricingMargin) &&
    /sellAtLossRisk/.test(pricingMargin) &&
    /supplierTrendRate/.test(pricingMargin) &&
    /purchases: visiblePurchaseEntries/.test(adminApp) &&
    /Costo sube/.test(adminUi) &&
    /desc\. max/.test(adminUi) &&
    /pricing guard uses purchase history/.test(readFile('tests/pricingMargin.test.ts')),
  'Pricing should alert low margins on products, combos, promotions and discounts, include suggested price, historical cost, supplier trend and loss risk.',
);
expectRule(
  'Competitive pricing engine weighs competitor prices against margin, stock and rotation',
  /buildCompetitivePricingReport/.test(competitivePricing) &&
    /CompetitorPriceObservation/.test(competitivePricing) &&
    /build_combo/.test(competitivePricing) &&
    /pause_promo/.test(competitivePricing) &&
    /priceGapRate/.test(competitivePricing) &&
    /observationSource/.test(competitivePricing) &&
    /competitivePricingReport/.test(adminApp) &&
    /admin-competitive-pricing-engine/.test(adminUi) &&
    /Precios con competencia/.test(adminUi) &&
    /competitive pricing suggests lower/.test(readFile('tests/competitivePricing.test.ts')),
  'Products should compare key competitor prices with margin floor, stock and rotation to suggest hold, raise, lower, combo or promo pause actions.',
);
expectRule(
  'Supplier accounts payable tracks partial payments and committed cash flow',
  /SupplierPaymentRecord/.test(supplierAccountsPayable) &&
    /partialPaidAmount/.test(supplierAccountsPayable) &&
    /committedCashFlowAmount/.test(supplierAccountsPayable) &&
    /remainingAmount/.test(supplierAccountsPayable) &&
    /paymentStatus/.test(supplierAccountsPayable) &&
    /Pago parcial/.test(adminUi) &&
    /Caja comp\./.test(adminUi) &&
    /deuda/.test(adminUi) &&
    /supplier payable report tracks partial payments/.test(readFile('tests/supplierAccountsPayable.test.ts')),
  'Purchases should expose provider debt, due alerts, partial payments and cash-flow commitments.',
);
expectRule(
  'Intelligent purchasing center combines forecast, stock, supplier and cash commitments',
  /buildIntelligentPurchasingReport/.test(intelligentPurchasing) &&
    /demandForecastReport/.test(intelligentPurchasing) &&
    /advancedInventoryReport/.test(intelligentPurchasing) &&
    /supplier360Report/.test(intelligentPurchasing) &&
    /supplierPayableReport/.test(intelligentPurchasing) &&
    /cashCommitment/.test(intelligentPurchasing) &&
    /preferredPaymentTiming/.test(intelligentPurchasing) &&
    /intelligentPurchasingReport/.test(adminApp) &&
    /admin-intelligent-purchasing-center/.test(adminUi) &&
    /Forecast, caja y proveedor/.test(adminUi) &&
    /intelligent purchasing combines forecast/.test(readFile('tests/intelligentPurchasing.test.ts')),
  'Purchases should decide what to buy, how much, from whom and when to pay by combining demand forecast, inventory risk, supplier 360, payables, margin and cash commitment.',
);
expectRule(
  'Owner replenishment rules approve, review or block purchases',
  /buildOwnerReplenishmentReport/.test(ownerReplenishmentRules) &&
    /min_stock/.test(ownerReplenishmentRules) &&
    /cash_commitment_cap/.test(ownerReplenishmentRules) &&
    /preferred_supplier/.test(ownerReplenishmentRules) &&
    /min_margin/.test(ownerReplenishmentRules) &&
    /overprice_guard/.test(ownerReplenishmentRules) &&
    /ownerReplenishmentReport/.test(adminApp) &&
    /admin-owner-replenishment-rules/.test(adminUi) &&
    /Reposicion con reglas del dueno/.test(adminUi) &&
    /owner replenishment rules approve/.test(readFile('tests/ownerReplenishmentRules.test.ts')),
  'Purchases should enforce owner replenishment rules for minimum stock, committed cash cap, preferred supplier, overprice review and minimum margin before suggesting or blocking buys.',
);
expectRule(
  'Projected cash flow answers whether purchases fit the week',
  /buildProjectedCashFlowReport/.test(projectedCashFlow) &&
    /expectedSales/.test(projectedCashFlow) &&
    /supplierPayablesDue/.test(projectedCashFlow) &&
    /ownerPurchaseAmount/.test(projectedCashFlow) &&
    /refundExposure/.test(projectedCashFlow) &&
    /projectedExpenses/.test(projectedCashFlow) &&
    /campaignLiftAmount/.test(projectedCashFlow) &&
    /projectedCashFlowReport/.test(adminApp) &&
    /admin-projected-cash-flow/.test(adminUi) &&
    /Flujo de caja proyectado/.test(adminUi) &&
    /projected cash flow combines sales/.test(readFile('tests/projectedCashFlow.test.ts')),
  'Dashboard should project future cash by combining expected sales, supplier payables, replenishment suggestions, refunds, expenses, committed cash and campaigns to decide whether buying today is safe.',
);
expectRule(
  'Operational event ledger versions critical events and detects inconsistencies',
  /buildOperationalEventLedgerReport/.test(operationalEventLedger) &&
    /order_created/.test(operationalEventLedger) &&
    /payment_validated/.test(operationalEventLedger) &&
    /stock_reserved/.test(operationalEventLedger) &&
    /stock_deducted/.test(operationalEventLedger) &&
    /purchase_received/.test(operationalEventLedger) &&
    /cash_closed/.test(operationalEventLedger) &&
    /claim_opened/.test(operationalEventLedger) &&
    /refund_approved/.test(operationalEventLedger) &&
    /consistencyStatus/.test(operationalEventLedger) &&
    /operationalEventLedgerReport/.test(adminApp) &&
    /admin-operational-event-ledger/.test(adminUi) &&
    /Eventos operativos versionados/.test(adminUi) &&
    /operational event ledger versions/.test(readFile('tests/operationalEventLedger.test.ts')),
  'Dashboard should expose a versioned operational event ledger for order creation, payment validation, stock reservation/deduction, purchase receipt, cash close, claim opening and refund approval with consistency checks.',
);
expectRule(
  'SUNAT compliance prepares tax documents and accounting export',
  /SunatDocumentType/.test(sunatCompliance) &&
    /SunatDocumentStatus/.test(sunatCompliance) &&
    /customerDocumentType/.test(sunatCompliance) &&
    /DEFAULT_SUNAT_SERIES/.test(sunatCompliance) &&
    /correlative/.test(sunatCompliance) &&
    /exportReadyCount/.test(sunatCompliance) &&
    /createSunatAccountingExportCsv/.test(sunatCompliance) &&
    /Facturacion electronica/.test(adminUi) &&
    /Export/.test(adminUi) &&
    /base_imponible/.test(readFile('tests/sunatCompliance.test.ts')),
  'Reports should prepare boleta/factura data with DNI/RUC, IGV, correlatives, emission status, errors and accounting export.',
);
expectRule(
  'Procure-to-pay closes purchase lifecycle from request to provider payment',
  /buildProcureToPayReport/.test(procureToPay) &&
    /approval/.test(procureToPay) &&
    /purchase_order/.test(procureToPay) &&
    /receiving/.test(procureToPay) &&
    /supplier_invoice/.test(procureToPay) &&
    /variance/.test(procureToPay) &&
    /return_credit/.test(procureToPay) &&
    /paymentPendingAmount/.test(procureToPay) &&
    /procureToPayReport/.test(adminApp) &&
    /admin-procure-to-pay/.test(adminUi) &&
    /Solicitud a proveedor pagado/.test(adminUi) &&
    /procure-to-pay report tracks approval/.test(readFile('tests/procureToPay.test.ts')),
  'Purchases should expose approval, purchase order, partial receiving, provider invoice, variance, return/credit note and payment stages.',
);
expectRule(
  'Operational decision simulator previews cash, stock and margin impact',
  /buildOperationalDecisionSimulationReport/.test(operationalDecisionSimulator) &&
    /price_change/.test(operationalDecisionSimulator) &&
    /promotion_discount/.test(operationalDecisionSimulator) &&
    /purchase_order/.test(operationalDecisionSimulator) &&
    /cash_close_difference/.test(operationalDecisionSimulator) &&
    /store_transfer/.test(operationalDecisionSimulator) &&
    /operationalDecisionSimulationReport/.test(adminApp) &&
    /admin-operational-decision-simulator/.test(adminUi) &&
    /Impacto antes de ejecutar/.test(adminUi) &&
    /operational decision simulator estimates price/.test(readFile('tests/operationalDecisionSimulator.test.ts')),
  'Dashboard should simulate price, promo, purchase, cash close and store-transfer decisions before execution.',
);
expectRule(
  'Catalog master data quality center finds silent catalog risks',
  /buildCatalogQualityReport/.test(catalogQuality) &&
    /duplicate_name/.test(catalogQuality) &&
    /missing_cost/.test(catalogQuality) &&
    /broken_image/.test(catalogQuality) &&
    /invalid_category/.test(catalogQuality) &&
    /missing_sku/.test(catalogQuality) &&
    /supplier_missing/.test(catalogQuality) &&
    /no_rotation/.test(catalogQuality) &&
    /catalogQualityReport/.test(adminApp) &&
    /admin-catalog-quality-center/.test(adminUi) &&
    /Calidad de datos/.test(adminUi) &&
    /catalog quality report flags duplicates/.test(readFile('tests/catalogQuality.test.ts')),
  'Products should surface duplicates, missing costs, broken images, category/SKU/supplier gaps and no-rotation stock.',
);
expectRule(
  'Product and category profitability center crosses margin drivers',
  /buildProductCategoryProfitabilityReport/.test(productCategoryProfitability) &&
    /discountImpact/.test(productCategoryProfitability) &&
    /shrinkageImpact/.test(productCategoryProfitability) &&
    /claimImpact/.test(productCategoryProfitability) &&
    /promotionImpact/.test(productCategoryProfitability) &&
    /stockCashTied/.test(productCategoryProfitability) &&
    /categories/.test(productCategoryProfitability) &&
    /productCategoryProfitabilityReport/.test(adminApp) &&
    /admin-product-category-profitability/.test(adminUi) &&
    /Rentabilidad producto\/categoria/.test(adminUi) &&
    /product category profitability crosses sales/.test(readFile('tests/productCategoryProfitability.test.ts')),
  'Products should show real profitability by product and category, crossing sales, costs, discounts, shrinkage, returns, promotions, purchases and immobilized stock to decide push, pause, price increase or liquidation.',
);
expectRule(
  'Optimal assortment engine recommends grow substitute maintain or exit',
  /buildOptimalAssortmentReport/.test(optimalAssortment) &&
    /grow/.test(optimalAssortment) &&
    /substitute/.test(optimalAssortment) &&
    /maintain/.test(optimalAssortment) &&
    /exit/.test(optimalAssortment) &&
    /stockCashTied/.test(optimalAssortment) &&
    /supplierRisk/.test(optimalAssortment) &&
    /optimalAssortmentReport/.test(adminApp) &&
    /admin-optimal-assortment-engine/.test(adminUi) &&
    /Surtido optimo/.test(adminUi) &&
    /optimal assortment recommends grow/.test(readFile('tests/optimalAssortment.test.ts')),
  'Products should optimize assortment by crossing margin, rotation, claims, immobilized stock, seasonality, suppliers and substitutes to decide what to grow, maintain, replace or remove.',
);
expectRule(
  'Inventory batch expiry controls lot rotation FEFO and sale blocking',
  /buildInventoryBatchExpiryReport/.test(inventoryBatchExpiry) &&
    /expirationDate/.test(inventoryBatchExpiry) &&
    /fefoPriority/.test(inventoryBatchExpiry) &&
    /blocked/.test(inventoryBatchExpiry) &&
    /sell_first/.test(inventoryBatchExpiry) &&
    /cashAtRisk/.test(inventoryBatchExpiry) &&
    /supplierName/.test(inventoryBatchExpiry) &&
    /inventoryBatchExpiryReport/.test(adminApp) &&
    /admin-inventory-batch-expiry/.test(adminUi) &&
    /Lotes y vencimientos/.test(adminUi) &&
    /inventory batch expiry applies FEFO/.test(readFile('tests/inventoryBatchExpiry.test.ts')),
  'Products should control stock by lot with expiration date, supplier, cost, FEFO priority, cash at risk and sale blocking for expired or urgent batches.',
);
expectRule(
  'Sales catalog health engine scores product sellability',
  /buildSalesCatalogHealthReport/.test(salesCatalogHealth) &&
    /active_no_stock/.test(salesCatalogHealth) &&
    /hidden_high_demand/.test(salesCatalogHealth) &&
    /high_margin_bad_presentation/.test(salesCatalogHealth) &&
    /slow_cash_tied/.test(salesCatalogHealth) &&
    /promo_without_stock/.test(salesCatalogHealth) &&
    /combo_unavailable/.test(salesCatalogHealth) &&
    /category_not_converting/.test(salesCatalogHealth) &&
    /sellableScore/.test(salesCatalogHealth) &&
    /salesCatalogHealthReport/.test(adminApp) &&
    /admin-sales-catalog-health/.test(adminUi) &&
    /Vendibilidad del catalogo/.test(adminUi) &&
    /sales catalog health scores sellability/.test(readFile('tests/salesCatalogHealth.test.ts')),
  'Products should show catalog sellability, including active products without stock, high-demand hidden products, high-margin bad presentation, slow cash tied, risky promos/combos and categories that do not convert.',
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
    packageJson.scripts?.['staging:seed'] === 'node scripts/seed-staging-supabase.js' &&
    packageJson.scripts?.['staging:backup-drill'] === 'node scripts/check-staging-backup-recovery.js' &&
    packageJson.scripts?.['staging:full'] === 'npm run staging:seed && npm run staging:supabase && npm run staging:backup-drill' &&
    /validateStagingSeedEnv/.test(envValidation) &&
    /validateStagingBackupRecoveryEnv/.test(envValidation) &&
    /SUPABASE_STAGING_SERVICE_ROLE_KEY/.test(envValidation) &&
    /SUPABASE_STAGING_SEED_CONFIRM/.test(envValidation) &&
    /auth\/v1\/\$\{pathValue\}/.test(stagingSeedScript) &&
    /admin\/users/.test(stagingSeedScript) &&
    /promotion_settings/.test(stagingSeedScript) &&
    /admin_users/.test(stagingSeedScript) &&
    /customer_profiles/.test(stagingSeedScript) &&
    /cash_closures/.test(stagingSeedScript) &&
    /stock_movements/.test(stagingSeedScript) &&
    /audit_events/.test(stagingSeedScript) &&
    /staging-seed-manifest\.json/.test(stagingSeedScript) &&
    /validateStagingBackupRecoveryEnv/.test(stagingBackupDrillScript) &&
    /orders\?select=\*,order_items/.test(stagingBackupDrillScript) &&
    /cash_closures\?select=\*/.test(stagingBackupDrillScript) &&
    /customer_profiles\?select=\*/.test(stagingBackupDrillScript) &&
    /stock_movements\?select=\*/.test(stagingBackupDrillScript) &&
    /staging-backup-drill-report\.json/.test(stagingBackupDrillScript) &&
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
    /SUPABASE_STAGING_ADMIN_EMAIL/.test(envExample) &&
    /SUPABASE_STAGING_SERVICE_ROLE_KEY/.test(envExample) &&
    /npm run staging:full/.test(stagingRunbook),
  'Staging should seed real Auth/admin/catalog/recovery data and verify a real Supabase order, proof upload, RLS block, admin cancel, stock restoration and backup drill.',
);
expectRule(
  'Safe release preflight is wired into scripts and CI',
    packageJson.scripts?.['release:preflight']?.includes('npm run validate') &&
    packageJson.scripts?.['release:gates'] === 'npm run release:preflight && npm run staging:full && npm run health:cron' &&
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
    /upload firmado y adjunto remoto/.test(clientE2e) &&
    /comprobante Yape fallido/.test(clientE2e) &&
    /comprobante ya subido sin duplicar/.test(clientE2e) &&
    /admin inicia sesion local/.test(adminE2e) &&
    /admin revisa comprobante de pago adjunto/.test(adminE2e) &&
    /payment-approve-button/.test(adminE2e) &&
    /screenshot/.test(visualSmokeE2e) &&
    fs.existsSync(path.join(rootDir, '.github/workflows/validate.yml')) &&
    /staging-release-gates/.test(releaseWorkflow) &&
    /refs\/heads\/release\//.test(releaseWorkflow) &&
    /environment: staging/.test(releaseWorkflow) &&
    /npx supabase functions deploy create-payment-proof-upload/.test(releaseWorkflow) &&
    /npx supabase functions deploy dispatch-operational-alert/.test(releaseWorkflow) &&
    /npx supabase functions deploy run-operational-health-check/.test(releaseWorkflow) &&
    /npm run release:gates/.test(releaseWorkflow) &&
    /SUPABASE_STAGING_PROJECT_REF/.test(releaseWorkflow) &&
    fs.existsSync(path.join(rootDir, 'docs/release-checklist.md')) &&
    fs.existsSync(path.join(rootDir, 'docs/mobile-release-checklist.md')) &&
    packageJson.scripts?.['mobile:checklist'] === 'node scripts/mobile-release-checklist.js' &&
    packageJson.scripts?.['mobile:e2e:check'] === 'node scripts/check-mobile-e2e.js' &&
    packageJson.scripts?.['mobile:e2e:client']?.includes('maestro test .maestro/client-checkout.yaml') &&
    packageJson.scripts?.['mobile:e2e:admin'] === 'maestro test .maestro/admin-login.yaml' &&
    packageJson.scripts?.['release:preflight']?.includes('npm run mobile:checklist') &&
    packageJson.scripts?.['release:preflight']?.includes('npm run mobile:e2e:check') &&
    /appId: com\.appmayda\.cliente/.test(maestroClientCheckout) &&
    /appId: com\.appmayda\.cliente/.test(maestroClientNetwork) &&
    /appId: com\.appmayda\.admin/.test(maestroAdminLogin) &&
    /addMedia/.test(maestroClientCheckout) &&
    /payment-proof-pick-button/.test(maestroClientCheckout) &&
    /checkout-submit-button/.test(maestroClientCheckout) &&
    /setAirplaneMode: enabled/.test(maestroClientNetwork) &&
    /admin-observability-strip/.test(maestroAdminLogin) &&
    /mobile:e2e:client/.test(maestroReadme) &&
    /client-checkout\.yaml/.test(mobileE2eCheck) &&
    /npm run staging:seed/.test(readFile('docs/release-checklist.md')) &&
    /npm run staging:backup-drill/.test(readFile('docs/release-checklist.md')) &&
    /staging-runbook\.md/.test(readFile('docs/release-checklist.md')) &&
    /npm run staging:supabase/.test(readFile('docs/release-checklist.md')) &&
    /mobile-release-checklist\.md/.test(readFile('docs/release-checklist.md')) &&
    /mobile:e2e:check/.test(readFile('docs/release-checklist.md')) &&
    /Android fisico/.test(readFile('docs/mobile-release-checklist.md')) &&
    /SecureStore/.test(readFile('docs/mobile-release-checklist.md')) &&
    /edge-to-edge/.test(readFile('docs/mobile-release-checklist.md')) &&
    /dispatch-operational-alert/.test(readFile('docs/release-checklist.md')) &&
    /run-operational-health-check/.test(readFile('docs/release-checklist.md')),
  'Release should require validate, env checks, migration checks, smoke checks, mobile checklist, browser E2E, CI and a publishing checklist.',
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
