const fs = require('fs');
const path = require('path');

const {
  loadProjectEnv,
  printValidationResult,
  validateReleaseEnv,
} = require('./env-validation');

const rootDir = path.resolve(__dirname, '..');
const profile = process.argv[2] ?? 'production';
const releaseEnvKeys = [
  'EXPO_PUBLIC_SUPABASE_URL',
  'EXPO_PUBLIC_SUPABASE_ANON_KEY',
  'EXPO_PUBLIC_BUSINESS_WHATSAPP',
  'EXPO_PUBLIC_ENABLE_LOCAL_ADMIN',
  'EXPO_PUBLIC_ADMIN_DEMO_PIN',
];
const { env, envExamplePath } = loadProjectEnv(rootDir);
const result = validateReleaseEnv(env, {
  documentedKeys: releaseEnvKeys,
  envExampleExists: fs.existsSync(envExamplePath),
  profile,
});
const isValid = printValidationResult({
  failureTitle: 'Release env check failed:',
  result,
  successMessage: `Release env check passed for ${profile}.`,
});

if (!isValid) {
  process.exit(1);
}
