const fs = require('fs');
const path = require('path');

const enabledValues = new Set(['1', 'true', 'yes', 'on']);
const disabledValues = new Set(['', '0', 'false', 'no', 'off']);
const validHealthChannels = new Set(['email', 'slack', 'webhook', 'whatsapp']);
const validPublicAppEnvironments = new Set(['development', 'local', 'production', 'staging', 'test']);
const validFeatureFlagKeys = new Set([
  'advanced_promotions',
  'audit_center',
  'backup_recovery_drill',
  'cash_close_v2',
  'financial_reconciliation',
  'strict_remote_sync',
]);
const defaultStagingConfirmationPhrase = 'I_AM_USING_STAGING';

const supabaseProjectUrlPattern = /^https:\/\/[a-z0-9-]+\.supabase\.co$/i;
const placeholderPattern = /tu-proyecto|tu_anon_key|example|placeholder|demo/i;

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

const loadProjectEnv = (rootDir, envFileName = '.env') => {
  const envPath = path.join(rootDir, envFileName);
  const envExamplePath = path.join(rootDir, '.env.example');

  return {
    env: {
      ...parseEnvFile(envPath),
      ...process.env,
    },
    envExamplePath,
    envPath,
  };
};

const getEnvValue = (env, key) => String(env[key] ?? '').trim();

const createValidationResult = () => ({
  failures: [],
  warnings: [],
});

const mergeValidationResults = (...results) =>
  results.reduce(
    (merged, result) => ({
      failures: [...merged.failures, ...result.failures],
      warnings: [...merged.warnings, ...result.warnings],
    }),
    createValidationResult(),
  );

const requireEnv = (result, env, key, detail) => {
  if (!getEnvValue(env, key)) {
    result.failures.push(`${key}: ${detail}`);
  }
};

const isEnabled = (value) => enabledValues.has(String(value ?? '').trim().toLowerCase());

const isKnownBoolean = (value) => {
  const normalizedValue = String(value ?? '').trim().toLowerCase();

  return enabledValues.has(normalizedValue) || disabledValues.has(normalizedValue);
};

const hasPlaceholder = (value) => placeholderPattern.test(value);

const isHttpUrl = (value, { httpsOnly = false } = {}) => {
  try {
    const parsedUrl = new URL(value);

    return httpsOnly ? parsedUrl.protocol === 'https:' : parsedUrl.protocol === 'https:' || parsedUrl.protocol === 'http:';
  } catch {
    return false;
  }
};

const isValidSupabaseUrl = (value, { allowLocalhost = false } = {}) => {
  if (supabaseProjectUrlPattern.test(value)) {
    return true;
  }

  if (!allowLocalhost) {
    return false;
  }

  try {
    const parsedUrl = new URL(value);
    const localHosts = new Set(['127.0.0.1', 'localhost']);

    return parsedUrl.protocol === 'http:' && localHosts.has(parsedUrl.hostname);
  } catch {
    return false;
  }
};

const parseAlertChannels = (value) =>
  String(value ?? '')
    .split(',')
    .map((channel) => channel.trim())
    .filter(Boolean);

const validatePositiveNumber = (result, env, key) => {
  const value = getEnvValue(env, key);

  if (!value) {
    return;
  }

  const parsedValue = Number(value);

  if (!Number.isFinite(parsedValue) || parsedValue <= 0) {
    result.failures.push(`${key}: usa un numero mayor que cero.`);
  }
};

const validateWebhookUrl = (result, env, key) => {
  const value = getEnvValue(env, key);

  if (value && !isHttpUrl(value)) {
    result.failures.push(`${key}: usa una URL HTTP/HTTPS valida.`);
  }
};

const validatePublicAppEnv = (
  env,
  {
    allowLocalSupabase = false,
    envExampleExists = true,
    profile = 'development',
    requireBusinessWhatsapp = false,
    requireSupabase = false,
  } = {},
) => {
  const result = createValidationResult();
  const supabaseUrl = getEnvValue(env, 'EXPO_PUBLIC_SUPABASE_URL').replace(/\/$/, '');
  const supabaseAnonKey = getEnvValue(env, 'EXPO_PUBLIC_SUPABASE_ANON_KEY');
  const businessWhatsapp = getEnvValue(env, 'EXPO_PUBLIC_BUSINESS_WHATSAPP');
  const localAdminMode = getEnvValue(env, 'EXPO_PUBLIC_ENABLE_LOCAL_ADMIN');
  const demoPin = getEnvValue(env, 'EXPO_PUBLIC_ADMIN_DEMO_PIN');
  const appEnvironment = getEnvValue(env, 'EXPO_PUBLIC_APP_ENV');
  const featureFlags = getEnvValue(env, 'EXPO_PUBLIC_FEATURE_FLAGS');
  const isProduction = profile === 'production';

  if (requireSupabase) {
    requireEnv(result, env, 'EXPO_PUBLIC_SUPABASE_URL', `${profile} debe apuntar a tu proyecto Supabase.`);
    requireEnv(result, env, 'EXPO_PUBLIC_SUPABASE_ANON_KEY', `${profile} debe incluir la anon key publica de Supabase.`);
  }

  if (supabaseUrl && !isValidSupabaseUrl(supabaseUrl, { allowLocalhost: allowLocalSupabase })) {
    result.failures.push('EXPO_PUBLIC_SUPABASE_URL: usa una URL HTTPS valida de Supabase.');
  }

  if (supabaseUrl && hasPlaceholder(supabaseUrl)) {
    result.failures.push('EXPO_PUBLIC_SUPABASE_URL: reemplaza valores de ejemplo antes de publicar.');
  }

  if (supabaseAnonKey && (hasPlaceholder(supabaseAnonKey) || supabaseAnonKey.length < 20)) {
    result.failures.push('EXPO_PUBLIC_SUPABASE_ANON_KEY: parece ser un placeholder o demasiado corta.');
  }

  if (businessWhatsapp && !/^\d{8,15}$/.test(businessWhatsapp)) {
    result.failures.push('EXPO_PUBLIC_BUSINESS_WHATSAPP: usa solo digitos con codigo de pais, por ejemplo 51987654321.');
  }

  if (requireBusinessWhatsapp) {
    requireEnv(result, env, 'EXPO_PUBLIC_BUSINESS_WHATSAPP', 'configura el numero de WhatsApp de la tienda.');
  }

  if (!isKnownBoolean(localAdminMode)) {
    result.failures.push('EXPO_PUBLIC_ENABLE_LOCAL_ADMIN: usa true o false.');
  }

  if (isEnabled(localAdminMode) && !/^\d{4,12}$/.test(demoPin)) {
    result.failures.push('EXPO_PUBLIC_ADMIN_DEMO_PIN: usa entre 4 y 12 digitos cuando el admin local esta activo.');
  }

  if (isProduction && isEnabled(localAdminMode)) {
    result.failures.push('EXPO_PUBLIC_ENABLE_LOCAL_ADMIN: debe quedar en false para produccion.');
  }

  if (isProduction && demoPin) {
    result.failures.push('EXPO_PUBLIC_ADMIN_DEMO_PIN: debe estar vacio para produccion.');
  }

  if (appEnvironment && !validPublicAppEnvironments.has(appEnvironment)) {
    result.failures.push('EXPO_PUBLIC_APP_ENV: usa development, local, staging, production o test.');
  }

  if (featureFlags) {
    if (featureFlags.startsWith('{')) {
      try {
        JSON.parse(featureFlags);
      } catch {
        result.failures.push('EXPO_PUBLIC_FEATURE_FLAGS: usa JSON valido o la forma flag=true,flag=false.');
      }
    } else {
      const unknownFlags = featureFlags
        .split(',')
        .map((segment) => segment.split('=')[0]?.trim())
        .filter((key) => key && !validFeatureFlagKeys.has(key));

      if (unknownFlags.length > 0) {
        result.failures.push(`EXPO_PUBLIC_FEATURE_FLAGS: flags desconocidos: ${unknownFlags.join(', ')}.`);
      }
    }
  }

  if (!envExampleExists) {
    result.warnings.push('No existe .env.example para documentar variables requeridas.');
  }

  return result;
};

const validateReleaseEnv = (
  env,
  {
    documentedKeys = [],
    envExampleExists = true,
    profile = 'production',
  } = {},
) => {
  const result = validatePublicAppEnv(env, {
    envExampleExists,
    profile,
    requireSupabase: profile === 'production',
  });

  if (documentedKeys.length === 0) {
    result.warnings.push('No se recibio la lista de variables documentadas para release.');
  }

  return result;
};

const validateStagingSupabaseEnv = (
  env,
  {
    confirmationPhrase = defaultStagingConfirmationPhrase,
    documentedKeys = [],
  } = {},
) => {
  const publicEnvResult = validatePublicAppEnv(env, {
    profile: 'staging',
    requireSupabase: true,
  });
  const result = mergeValidationResults(publicEnvResult);
  const adminEmail = getEnvValue(env, 'SUPABASE_STAGING_ADMIN_EMAIL');
  const stagingConfirm = getEnvValue(env, 'SUPABASE_STAGING_CONFIRM');
  const shouldRunRetention = getEnvValue(env, 'SUPABASE_STAGING_RUN_RETENTION');

  requireEnv(result, env, 'SUPABASE_STAGING_ADMIN_EMAIL', 'correo admin owner autorizado en public.admin_users.');
  requireEnv(result, env, 'SUPABASE_STAGING_ADMIN_PASSWORD', 'password del usuario admin de staging.');

  if (adminEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(adminEmail)) {
    result.failures.push('SUPABASE_STAGING_ADMIN_EMAIL: usa un correo valido.');
  }

  if (stagingConfirm !== confirmationPhrase) {
    result.failures.push(
      `SUPABASE_STAGING_CONFIRM: define ${confirmationPhrase} para confirmar que no estas apuntando a produccion.`,
    );
  }

  if (shouldRunRetention && !isKnownBoolean(shouldRunRetention)) {
    result.failures.push('SUPABASE_STAGING_RUN_RETENTION: usa true o false.');
  }

  validateWebhookUrl(result, env, 'SUPABASE_STAGING_ALERT_WEBHOOK_URL');
  validateWebhookUrl(result, env, 'APPMAYDA_ALERT_WEBHOOK_URL');

  if (documentedKeys.length === 0) {
    result.warnings.push('No se recibio la lista de variables documentadas para staging.');
  }

  return result;
};

const validateStagingSeedEnv = (
  env,
  {
    confirmationPhrase = 'I_AM_USING_STAGING',
    seedConfirmationPhrase = 'SEED_STAGING',
  } = {},
) => {
  const result = mergeValidationResults(
    validateStagingSupabaseEnv(env, {
      confirmationPhrase,
      documentedKeys: [
        'EXPO_PUBLIC_SUPABASE_URL',
        'EXPO_PUBLIC_SUPABASE_ANON_KEY',
        'SUPABASE_STAGING_ADMIN_EMAIL',
        'SUPABASE_STAGING_ADMIN_PASSWORD',
        'SUPABASE_STAGING_CONFIRM',
      ],
    }),
  );
  const serviceRoleKey = getEnvValue(env, 'SUPABASE_STAGING_SERVICE_ROLE_KEY');
  const seedConfirm = getEnvValue(env, 'SUPABASE_STAGING_SEED_CONFIRM');

  requireEnv(result, env, 'SUPABASE_STAGING_SERVICE_ROLE_KEY', 'service role key del proyecto staging, nunca produccion.');
  requireEnv(result, env, 'SUPABASE_STAGING_SEED_CONFIRM', `define ${seedConfirmationPhrase} para permitir escritura de seed.`);

  if (serviceRoleKey && (hasPlaceholder(serviceRoleKey) || serviceRoleKey.length < 40)) {
    result.failures.push('SUPABASE_STAGING_SERVICE_ROLE_KEY: parece placeholder o demasiado corta.');
  }

  if (seedConfirm !== seedConfirmationPhrase) {
    result.failures.push(
      `SUPABASE_STAGING_SEED_CONFIRM: define ${seedConfirmationPhrase} para confirmar que puedes sobrescribir datos semilla.`,
    );
  }

  return result;
};

const validateStagingBackupRecoveryEnv = (
  env,
  {
    confirmationPhrase = 'I_AM_USING_STAGING',
  } = {},
) => {
  const result = mergeValidationResults(
    validateStagingSupabaseEnv(env, {
      confirmationPhrase,
      documentedKeys: [
        'EXPO_PUBLIC_SUPABASE_URL',
        'EXPO_PUBLIC_SUPABASE_ANON_KEY',
        'SUPABASE_STAGING_ADMIN_EMAIL',
        'SUPABASE_STAGING_ADMIN_PASSWORD',
        'SUPABASE_STAGING_CONFIRM',
      ],
    }),
  );
  const serviceRoleKey = getEnvValue(env, 'SUPABASE_STAGING_SERVICE_ROLE_KEY');

  requireEnv(result, env, 'SUPABASE_STAGING_SERVICE_ROLE_KEY', 'service role key del proyecto staging para leer snapshot de recuperacion.');

  if (serviceRoleKey && (hasPlaceholder(serviceRoleKey) || serviceRoleKey.length < 40)) {
    result.failures.push('SUPABASE_STAGING_SERVICE_ROLE_KEY: parece placeholder o demasiado corta.');
  }

  return result;
};

const validateHealthCronEnv = (env) => {
  const publicEnvResult = validatePublicAppEnv(env, {
    profile: 'health',
    requireSupabase: true,
  });
  const result = mergeValidationResults(publicEnvResult);
  const healthSecret = getEnvValue(env, 'APPMAYDA_HEALTH_CHECK_SECRET');
  const channels = parseAlertChannels(getEnvValue(env, 'APPMAYDA_HEALTH_ALERT_CHANNELS'));
  const invalidChannels = channels.filter((channel) => !validHealthChannels.has(channel));

  requireEnv(result, env, 'APPMAYDA_HEALTH_CHECK_SECRET', 'debe coincidir con el secreto configurado en Supabase.');

  if (healthSecret && healthSecret.length < 12) {
    result.failures.push('APPMAYDA_HEALTH_CHECK_SECRET: usa un secreto de al menos 12 caracteres.');
  }

  if (invalidChannels.length > 0) {
    result.failures.push(`APPMAYDA_HEALTH_ALERT_CHANNELS: canales no soportados: ${invalidChannels.join(', ')}.`);
  }

  validatePositiveNumber(result, env, 'APPMAYDA_HEALTH_ALERT_COOLDOWN_MINUTES');
  validatePositiveNumber(result, env, 'APPMAYDA_HEALTH_DEADMAN_MINUTES');

  return {
    channels,
    result,
  };
};

const printValidationResult = ({ failureTitle, result, successMessage }) => {
  if (result.failures.length > 0) {
    console.error(failureTitle);
    result.failures.forEach((failure) => console.error(`- ${failure}`));
    return false;
  }

  result.warnings.forEach((warning) => console.warn(`Warning: ${warning}`));

  if (successMessage) {
    console.log(successMessage);
  }

  return true;
};

module.exports = {
  getEnvValue,
  isEnabled,
  loadProjectEnv,
  parseAlertChannels,
  parseEnvFile,
  printValidationResult,
  validateHealthCronEnv,
  validatePublicAppEnv,
  validateReleaseEnv,
  validateStagingBackupRecoveryEnv,
  validateStagingSeedEnv,
  validateStagingSupabaseEnv,
};
