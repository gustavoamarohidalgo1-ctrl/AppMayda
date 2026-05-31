import assert from 'node:assert/strict';
import test from 'node:test';

import {
  createAppConfig,
  normalizeRuntimeBooleanFlag,
  normalizeSupabaseUrl,
} from '../packages/shared/src/config/appConfig';

test('app config normalizes public runtime environment values', () => {
  const config = createAppConfig({
    EXPO_PUBLIC_ADMIN_DEMO_PIN: ' 2468 ',
    EXPO_PUBLIC_APP_ENV: ' staging ',
    EXPO_PUBLIC_BUSINESS_EMAIL: ' soporte@mayda.pe ',
    EXPO_PUBLIC_BUSINESS_WHATSAPP: ' 51987654321 ',
    EXPO_PUBLIC_ENABLE_LOCAL_ADMIN: ' yes ',
    EXPO_PUBLIC_FEATURE_FLAGS: 'advanced_promotions=false,financial_reconciliation=on',
    EXPO_PUBLIC_SUPABASE_ANON_KEY: ' anon-key-for-runtime-config ',
    EXPO_PUBLIC_SUPABASE_URL: ' https://mayda.supabase.co/ ',
  });

  assert.equal(config.supabase.url, 'https://mayda.supabase.co');
  assert.equal(config.supabase.anonKey, 'anon-key-for-runtime-config');
  assert.equal(config.supabase.isConfigured, true);
  assert.equal(config.business.whatsapp, '51987654321');
  assert.equal(config.business.supportEmail, 'soporte@mayda.pe');
  assert.equal(config.business.hasWhatsapp, true);
  assert.equal(config.environment, 'staging');
  assert.equal(config.featureFlags.advanced_promotions, false);
  assert.equal(config.featureFlags.financial_reconciliation, true);
  assert.equal(config.admin.demoPin, '2468');
  assert.equal(config.admin.localAdminFlagEnabled, true);
  assert.equal(config.admin.localAdminEnabled, true);
});

test('app config keeps safe defaults when public env values are missing or incomplete', () => {
  const config = createAppConfig({
    EXPO_PUBLIC_ADMIN_DEMO_PIN: '123',
    EXPO_PUBLIC_ENABLE_LOCAL_ADMIN: 'true',
    EXPO_PUBLIC_SUPABASE_URL: 'https://mayda.supabase.co',
  });

  assert.equal(config.supabase.isConfigured, false);
  assert.equal(config.supabase.anonKey, '');
  assert.equal(config.business.hasWhatsapp, false);
  assert.equal(config.environment, 'development');
  assert.equal(config.admin.localAdminFlagEnabled, true);
  assert.equal(config.admin.localAdminEnabled, false);
});

test('runtime config helpers normalize booleans and Supabase URLs', () => {
  assert.equal(normalizeRuntimeBooleanFlag('ON'), true);
  assert.equal(normalizeRuntimeBooleanFlag('false'), false);
  assert.equal(normalizeRuntimeBooleanFlag(undefined), false);
  assert.equal(normalizeSupabaseUrl(' https://project.supabase.co/ '), 'https://project.supabase.co');
});
