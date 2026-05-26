const { spawnSync } = require('child_process');
const fs = require('fs');
const path = require('path');

const rootDir = path.resolve(__dirname, '..');
const npmCommand = process.platform === 'win32' ? 'npm.cmd' : 'npm';
const npxCommand = process.platform === 'win32' ? 'npx.cmd' : 'npx';

const clientEnv = {
  ...process.env,
  CI: '1',
  EXPO_PUBLIC_BUSINESS_WHATSAPP: '',
  EXPO_PUBLIC_SUPABASE_ANON_KEY: 'e2e-anon-key-for-local-rpc-tests',
  EXPO_PUBLIC_SUPABASE_URL: 'http://127.0.0.1:15999',
};

const adminEnv = {
  ...process.env,
  CI: '1',
  EXPO_PUBLIC_ADMIN_DEMO_PIN: '2468',
  EXPO_PUBLIC_BUSINESS_WHATSAPP: '',
  EXPO_PUBLIC_ENABLE_LOCAL_ADMIN: 'true',
  EXPO_PUBLIC_SUPABASE_ANON_KEY: '',
  EXPO_PUBLIC_SUPABASE_URL: '',
};

const run = (command, args, cwd = rootDir, env = process.env) => {
  const result = spawnSync(command, args, {
    cwd,
    env,
    stdio: 'inherit',
  });

  if (result.status !== 0) {
    process.exit(result.status ?? 1);
  }
};

fs.rmSync(path.join(rootDir, '.e2e-dist'), { force: true, recursive: true });
fs.rmSync(path.join(rootDir, 'apps/admin-app/dist'), { force: true, recursive: true });

run(npxCommand, ['expo', 'export', '--platform', 'web', '--output-dir', '.e2e-dist/client', '--dev', '--clear'], rootDir, clientEnv);
run(npmCommand, ['--workspace', 'appmayda-admin', 'run', 'export:web'], rootDir, adminEnv);

console.log('E2E web exports ready.');
