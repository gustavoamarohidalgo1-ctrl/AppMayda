import {
  normalizeAppEnvironment,
  parseFeatureFlagConfig,
  type AppEnvironment,
  type FeatureFlagConfig,
} from '../utils/featureFlags';

export type PublicRuntimeEnv = {
  EXPO_PUBLIC_ADMIN_DEMO_PIN?: string;
  EXPO_PUBLIC_APP_ENV?: string;
  EXPO_PUBLIC_BUSINESS_EMAIL?: string;
  EXPO_PUBLIC_BUSINESS_WHATSAPP?: string;
  EXPO_PUBLIC_ENABLE_LOCAL_ADMIN?: string;
  EXPO_PUBLIC_FEATURE_FLAGS?: string;
  EXPO_PUBLIC_SUPABASE_ANON_KEY?: string;
  EXPO_PUBLIC_SUPABASE_URL?: string;
};

export type AppConfig = {
  admin: {
    demoPin: string;
    localAdminEnabled: boolean;
    localAdminFlagEnabled: boolean;
  };
  business: {
    hasWhatsapp: boolean;
    supportEmail: string;
    whatsapp: string;
  };
  environment: AppEnvironment;
  featureFlags: FeatureFlagConfig;
  supabase: {
    anonKey: string;
    isConfigured: boolean;
    url: string;
  };
};

declare const process: {
  env: PublicRuntimeEnv;
};

const enabledValues = new Set(['1', 'true', 'yes', 'on']);

const cleanEnvValue = (value: string | undefined) => value?.trim() ?? '';

export const normalizeRuntimeBooleanFlag = (value: string | undefined) =>
  enabledValues.has(cleanEnvValue(value).toLowerCase());

export const normalizeSupabaseUrl = (value: string | undefined) => cleanEnvValue(value).replace(/\/$/, '');

export const createAppConfig = (env: PublicRuntimeEnv): AppConfig => {
  const supabaseUrl = normalizeSupabaseUrl(env.EXPO_PUBLIC_SUPABASE_URL);
  const supabaseAnonKey = cleanEnvValue(env.EXPO_PUBLIC_SUPABASE_ANON_KEY);
  const businessWhatsapp = cleanEnvValue(env.EXPO_PUBLIC_BUSINESS_WHATSAPP);
  const adminDemoPin = cleanEnvValue(env.EXPO_PUBLIC_ADMIN_DEMO_PIN);
  const localAdminFlagEnabled = normalizeRuntimeBooleanFlag(env.EXPO_PUBLIC_ENABLE_LOCAL_ADMIN);
  const environment = normalizeAppEnvironment(env.EXPO_PUBLIC_APP_ENV);

  return {
    admin: {
      demoPin: adminDemoPin,
      localAdminEnabled: localAdminFlagEnabled && adminDemoPin.length >= 4,
      localAdminFlagEnabled,
    },
    business: {
      hasWhatsapp: businessWhatsapp.length > 0,
      supportEmail: cleanEnvValue(env.EXPO_PUBLIC_BUSINESS_EMAIL),
      whatsapp: businessWhatsapp,
    },
    environment,
    featureFlags: parseFeatureFlagConfig(env.EXPO_PUBLIC_FEATURE_FLAGS),
    supabase: {
      anonKey: supabaseAnonKey,
      isConfigured: Boolean(supabaseUrl && supabaseAnonKey),
      url: supabaseUrl,
    },
  };
};

// Keep these as static dot-notation reads so Expo can inline EXPO_PUBLIC_* values.
export const appConfig = createAppConfig({
  EXPO_PUBLIC_ADMIN_DEMO_PIN: process.env.EXPO_PUBLIC_ADMIN_DEMO_PIN,
  EXPO_PUBLIC_APP_ENV: process.env.EXPO_PUBLIC_APP_ENV,
  EXPO_PUBLIC_BUSINESS_EMAIL: process.env.EXPO_PUBLIC_BUSINESS_EMAIL,
  EXPO_PUBLIC_BUSINESS_WHATSAPP: process.env.EXPO_PUBLIC_BUSINESS_WHATSAPP,
  EXPO_PUBLIC_ENABLE_LOCAL_ADMIN: process.env.EXPO_PUBLIC_ENABLE_LOCAL_ADMIN,
  EXPO_PUBLIC_FEATURE_FLAGS: process.env.EXPO_PUBLIC_FEATURE_FLAGS,
  EXPO_PUBLIC_SUPABASE_ANON_KEY: process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY,
  EXPO_PUBLIC_SUPABASE_URL: process.env.EXPO_PUBLIC_SUPABASE_URL,
});
