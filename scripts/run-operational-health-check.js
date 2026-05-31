const path = require('path');
const {
  getEnvValue,
  loadProjectEnv,
  printValidationResult,
  validateHealthCronEnv,
} = require('./env-validation');

const rootDir = path.resolve(__dirname, '..');
const { env } = loadProjectEnv(rootDir);
const getEnv = (key) => getEnvValue(env, key);
const supabaseUrl = getEnv('EXPO_PUBLIC_SUPABASE_URL').replace(/\/$/, '');
const anonKey = getEnv('EXPO_PUBLIC_SUPABASE_ANON_KEY');
const healthSecret = getEnv('APPMAYDA_HEALTH_CHECK_SECRET');
const { channels, result: envValidation } = validateHealthCronEnv(env);

if (typeof fetch !== 'function') {
  envValidation.failures.push('Este script requiere Node 20 con fetch global.');
}

if (!printValidationResult({
  failureTitle: 'Operational health check failed before network calls:',
  result: envValidation,
})) {
  process.exit(1);
}

const healthUrl = `${supabaseUrl}/functions/v1/run-operational-health-check`;

(async () => {
  const response = await fetch(healthUrl, {
    method: 'POST',
    headers: {
      apikey: anonKey,
      Authorization: `Bearer ${healthSecret}`,
      'Content-Type': 'application/json',
      'X-AppMayda-Health-Secret': healthSecret,
    },
    body: JSON.stringify({
      channels,
      source: process.env.GITHUB_ACTIONS ? 'github-actions' : 'local-cron',
    }),
  });
  const text = await response.text();
  let payload = {};

  if (text) {
    try {
      payload = JSON.parse(text);
    } catch {
      payload = { raw: text };
    }
  }

  if (!response.ok) {
    console.error('Operational health check failed:');
    console.error(JSON.stringify(payload, null, 2));
    process.exit(1);
  }

  console.log(
    [
      `Operational health check passed at ${payload.checkedAt ?? 'unknown time'}.`,
      `Run: ${payload.healthRunId ?? 'not recorded'} (${payload.runStatus ?? 'unknown'}).`,
      `Open issues: ${payload.openIssueCount ?? 0}.`,
      `Notified: ${payload.notifiedIssueCount ?? 0}.`,
      `Sent: ${payload.sentCount ?? 0}.`,
    ].join(' '),
  );
})().catch((error) => {
  console.error('Operational health check failed:');
  console.error(error instanceof Error ? error.message : String(error));
  process.exit(1);
});
