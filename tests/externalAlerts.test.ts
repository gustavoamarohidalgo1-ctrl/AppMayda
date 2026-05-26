import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

const rootDir = path.resolve(__dirname, '..', '..');
const edgeFunction = fs.readFileSync(
  path.join(rootDir, 'supabase/functions/dispatch-operational-alert/index.ts'),
  'utf8',
);
const healthCronFunction = fs.readFileSync(
  path.join(rootDir, 'supabase/functions/run-operational-health-check/index.ts'),
  'utf8',
);
const healthCronScript = fs.readFileSync(
  path.join(rootDir, 'scripts/run-operational-health-check.js'),
  'utf8',
);
const healthCronWorkflow = fs.readFileSync(
  path.join(rootDir, '.github/workflows/operational-health-cron.yml'),
  'utf8',
);
const healthService = fs.readFileSync(
  path.join(rootDir, 'packages/shared/src/services/operationalHealthService.ts'),
  'utf8',
);
const dashboardPanels = fs.readFileSync(
  path.join(rootDir, 'apps/admin-app/src/components/dashboard/DashboardPanels.tsx'),
  'utf8',
);
const dashboardModule = fs.readFileSync(
  path.join(rootDir, 'apps/admin-app/src/modules/DashboardModule.tsx'),
  'utf8',
);
const packageJson = JSON.parse(fs.readFileSync(path.join(rootDir, 'package.json'), 'utf8'));

test('dispatch-operational-alert supports external alert channels and audits deliveries', () => {
  assert.match(edgeFunction, /APPMAYDA_ALERT_WEBHOOK_URL/);
  assert.match(edgeFunction, /APPMAYDA_ALERT_SLACK_WEBHOOK_URL/);
  assert.match(edgeFunction, /APPMAYDA_ALERT_EMAIL_WEBHOOK_URL/);
  assert.match(edgeFunction, /APPMAYDA_ALERT_WHATSAPP_WEBHOOK_URL/);
  assert.match(edgeFunction, /admin_users/);
  assert.match(edgeFunction, /insufficient_admin_role/);
  assert.match(edgeFunction, /external_alert_deliveries/);
  assert.match(edgeFunction, /notification_id,channel,status,response_status,error_message,created_at/);
});

test('admin app can load health data and send external notifications from the dashboard', () => {
  assert.match(healthService, /rpc_rate_limit_alerts\?select=/);
  assert.match(healthService, /schema_migrations\?select=version,name,source,applied_at/);
  assert.match(healthService, /external_alert_deliveries\?select=/);
  assert.match(healthService, /operational_alert_acknowledgements\?select=/);
  assert.match(healthService, /saveOperationalAlertAcknowledgement/);
  assert.match(healthService, /functions\/v1\/dispatch-operational-alert/);
  assert.match(dashboardPanels, /OperationalHealthPanel/);
  assert.match(dashboardPanels, /OperationalAlertActionModal/);
  assert.match(dashboardPanels, /AlertRunbook/);
  assert.match(dashboardPanels, /onSendExternal/);
  assert.match(dashboardModule, /onSaveOperationalAlertStatus/);
  assert.match(dashboardModule, /onSendExternalNotification/);
  assert.match(dashboardModule, /onRefreshOperationalHealth/);
});

test('automatic health cron stores alert history and dispatches external alerts', () => {
  assert.match(healthCronFunction, /APPMAYDA_HEALTH_CHECK_SECRET/);
  assert.match(healthCronFunction, /APPMAYDA_HEALTH_DEADMAN_MINUTES/);
  assert.match(healthCronFunction, /operational_alert_events/);
  assert.match(healthCronFunction, /operational_health_runs/);
  assert.match(healthCronFunction, /health-cron-deadman/);
  assert.match(healthCronFunction, /external_alert_deliveries/);
  assert.match(healthCronFunction, /last_notified_at/);
  assert.match(healthCronFunction, /rpc_rate_limit_alerts/);
  assert.match(healthCronFunction, /schema_migrations/);
  assert.match(healthCronScript, /functions\/v1\/run-operational-health-check/);
  assert.match(healthCronScript, /healthRunId/);
  assert.match(healthCronWorkflow, /cron: "\*\/15 \* \* \* \*"/);
  assert.equal(packageJson.scripts?.['health:cron'], 'node scripts/run-operational-health-check.js');
  assert.match(healthService, /operational_alert_events\?select=/);
  assert.match(healthService, /operational_health_runs\?select=/);
  assert.match(dashboardPanels, /OperationalAlertHistoryPanel/);
  assert.match(dashboardPanels, /OperationalHealthRunsPanel/);
  assert.match(dashboardModule, /operationalAlertHistory/);
  assert.match(dashboardModule, /operationalHealthRuns/);
});
