const fs = require('fs');
const path = require('path');

const rootDir = path.resolve(__dirname, '..');
const envPath = path.join(rootDir, '.env');
const envExamplePath = path.join(rootDir, '.env.example');
const profile = process.argv[2] ?? 'production';
const isProduction = profile === 'production';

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

const fileEnv = parseEnvFile(envPath);
const env = { ...fileEnv, ...process.env };
const failures = [];
const warnings = [];

const getEnvValue = (key) => String(env[key] ?? '').trim();
const requireEnv = (key, detail) => {
  if (!getEnvValue(key)) {
    failures.push(`${key}: ${detail}`);
  }
};

const supabaseUrl = getEnvValue('EXPO_PUBLIC_SUPABASE_URL');
const supabaseAnonKey = getEnvValue('EXPO_PUBLIC_SUPABASE_ANON_KEY');
const businessWhatsapp = getEnvValue('EXPO_PUBLIC_BUSINESS_WHATSAPP');
const localAdminMode = getEnvValue('EXPO_PUBLIC_ENABLE_LOCAL_ADMIN').toLowerCase();
const demoPin = getEnvValue('EXPO_PUBLIC_ADMIN_DEMO_PIN');

if (isProduction) {
  requireEnv('EXPO_PUBLIC_SUPABASE_URL', 'produccion debe apuntar a tu proyecto Supabase.');
  requireEnv('EXPO_PUBLIC_SUPABASE_ANON_KEY', 'produccion debe incluir la anon key publica de Supabase.');

  if (supabaseUrl && !/^https:\/\/[a-z0-9-]+\.supabase\.co$/i.test(supabaseUrl)) {
    failures.push('EXPO_PUBLIC_SUPABASE_URL: usa una URL HTTPS valida de Supabase.');
  }

  if (/tu-proyecto|example|localhost|127\.0\.0\.1/i.test(supabaseUrl)) {
    failures.push('EXPO_PUBLIC_SUPABASE_URL: reemplaza valores de ejemplo antes de publicar.');
  }

  if (/tu_anon_key|example|placeholder|demo/i.test(supabaseAnonKey) || supabaseAnonKey.length < 20) {
    failures.push('EXPO_PUBLIC_SUPABASE_ANON_KEY: parece ser un placeholder o demasiado corta.');
  }

  if (localAdminMode === 'true') {
    failures.push('EXPO_PUBLIC_ENABLE_LOCAL_ADMIN: debe quedar en false para produccion.');
  }

  if (demoPin) {
    failures.push('EXPO_PUBLIC_ADMIN_DEMO_PIN: debe estar vacio para produccion.');
  }
}

if (businessWhatsapp && !/^\d{8,15}$/.test(businessWhatsapp)) {
  failures.push('EXPO_PUBLIC_BUSINESS_WHATSAPP: usa solo digitos con codigo de pais, por ejemplo 51987654321.');
}

if (!fs.existsSync(envExamplePath)) {
  warnings.push('No existe .env.example para documentar variables requeridas.');
}

if (failures.length > 0) {
  console.error('Release env check failed:');
  failures.forEach((failure) => console.error(`- ${failure}`));
  process.exit(1);
}

warnings.forEach((warning) => console.warn(`Warning: ${warning}`));
console.log(`Release env check passed for ${profile}.`);
