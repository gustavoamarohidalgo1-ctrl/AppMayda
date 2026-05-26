const fs = require('fs');
const path = require('path');

const rootDir = path.resolve(__dirname, '..');
const envPath = path.join(rootDir, '.env');

const parseEnvFile = (filePath) => {
  if (!fs.existsSync(filePath)) {
    return {};
  }

  return fs
    .readFileSync(filePath, 'utf8')
    .split(/\r?\n/)
    .reduce((values, rawLine) => {
      const line = rawLine.trim();

      if (!line || line.startsWith('#')) {
        return values;
      }

      const separatorIndex = line.indexOf('=');

      if (separatorIndex === -1) {
        return values;
      }

      const key = line.slice(0, separatorIndex).trim();
      const value = line.slice(separatorIndex + 1).trim().replace(/^['"]|['"]$/g, '');

      if (key) {
        values[key] = value;
      }

      return values;
    }, {});
};

const env = { ...parseEnvFile(envPath), ...process.env };
const getEnv = (key) => String(env[key] ?? '').trim();
const supabaseUrl = getEnv('EXPO_PUBLIC_SUPABASE_URL').replace(/\/$/, '');
const anonKey = getEnv('EXPO_PUBLIC_SUPABASE_ANON_KEY');
const healthSecret = getEnv('APPMAYDA_HEALTH_CHECK_SECRET');
const channels = getEnv('APPMAYDA_HEALTH_ALERT_CHANNELS')
  .split(',')
  .map((channel) => channel.trim())
  .filter(Boolean);
const failures = [];

if (!supabaseUrl) {
  failures.push('EXPO_PUBLIC_SUPABASE_URL apunta al proyecto Supabase que ejecuta la Edge Function.');
}

if (!anonKey) {
  failures.push('EXPO_PUBLIC_SUPABASE_ANON_KEY es necesaria para llamar functions/v1.');
}

if (!healthSecret) {
  failures.push('APPMAYDA_HEALTH_CHECK_SECRET debe coincidir con el secreto configurado en Supabase.');
}

if (supabaseUrl && !/^https:\/\/[a-z0-9-]+\.supabase\.co$/i.test(supabaseUrl)) {
  failures.push('EXPO_PUBLIC_SUPABASE_URL debe ser una URL HTTPS valida de Supabase.');
}

if (typeof fetch !== 'function') {
  failures.push('Este script requiere Node 20 con fetch global.');
}

if (failures.length > 0) {
  console.error('Operational health check failed before network calls:');
  failures.forEach((failure) => console.error(`- ${failure}`));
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
