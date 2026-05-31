import {
  defaultAdminRemoteConfig,
  normalizeAdminRemoteConfig,
  type AdminRemoteConfig,
} from '../utils/remoteAdminConfig';
import { normalizeStoreId } from '../utils/multiStore';
import { isSupabaseConfigured, supabaseFetch } from './supabaseClient';
import { readJsonStorage, writeJsonStorage } from './storageService';

const ADMIN_REMOTE_CONFIG_STORAGE_KEY = '@appmayda/admin-remote-config';

type SupabaseAdminRemoteConfigRow = {
  alert_rules?: AdminRemoteConfig['alertRules'] | null;
  business_hours?: AdminRemoteConfig['businessHours'] | null;
  cash_rules?: AdminRemoteConfig['cashRules'] | null;
  feature_flags?: Partial<AdminRemoteConfig['featureFlags']> | null;
  id: string;
  pricing_rules?: AdminRemoteConfig['pricingRules'] | null;
  store_id?: string | null;
  updated_at?: string | null;
  updated_by?: string | null;
};

const fromSupabaseConfigRow = (row: SupabaseAdminRemoteConfigRow): AdminRemoteConfig =>
  normalizeAdminRemoteConfig({
    alertRules: row.alert_rules ?? undefined,
    businessHours: row.business_hours ?? undefined,
    cashRules: row.cash_rules ?? undefined,
    featureFlags: row.feature_flags ?? undefined,
    id: row.id,
    pricingRules: row.pricing_rules ?? undefined,
    storeId: normalizeStoreId(row.store_id),
    updatedAt: row.updated_at ?? undefined,
    updatedBy: row.updated_by ?? undefined,
  });

const toSupabaseConfigRow = (config: AdminRemoteConfig): SupabaseAdminRemoteConfigRow => ({
  alert_rules: config.alertRules,
  business_hours: config.businessHours,
  cash_rules: config.cashRules,
  feature_flags: config.featureFlags,
  id: config.id,
  pricing_rules: config.pricingRules,
  store_id: normalizeStoreId(config.storeId),
  updated_at: config.updatedAt ?? new Date().toISOString(),
  updated_by: config.updatedBy ?? null,
});

export const loadAdminRemoteConfigs = async () => {
  if (isSupabaseConfigured()) {
    try {
      const rows = await supabaseFetch<SupabaseAdminRemoteConfigRow[]>(
        'admin_remote_config?select=*&order=store_id.asc',
      );
      const configs = rows.map(fromSupabaseConfigRow);
      await writeJsonStorage(ADMIN_REMOTE_CONFIG_STORAGE_KEY, configs).catch(() => undefined);
      return configs.length > 0 ? configs : [defaultAdminRemoteConfig()];
    } catch {
      // Local config keeps operational thresholds available while Supabase is being configured.
    }
  }

  const storedConfigs = await readJsonStorage<AdminRemoteConfig[] | null>(ADMIN_REMOTE_CONFIG_STORAGE_KEY, null);

  return storedConfigs?.map((config) => normalizeAdminRemoteConfig(config)) ?? [defaultAdminRemoteConfig()];
};

export const loadAdminRemoteConfig = async (storeId = 'main') => {
  const normalizedStoreId = normalizeStoreId(storeId);
  const configs = await loadAdminRemoteConfigs();

  return (
    configs.find((config) => config.storeId === normalizedStoreId) ??
    configs.find((config) => config.storeId === 'main') ??
    defaultAdminRemoteConfig(normalizedStoreId)
  );
};

export const saveAdminRemoteConfig = async (config: AdminRemoteConfig) => {
  const normalizedConfig = normalizeAdminRemoteConfig(config);
  const currentConfigs = await loadAdminRemoteConfigs();
  const nextConfigs = [
    normalizedConfig,
    ...currentConfigs.filter((currentConfig) => currentConfig.id !== normalizedConfig.id),
  ];

  await writeJsonStorage(ADMIN_REMOTE_CONFIG_STORAGE_KEY, nextConfigs);

  if (isSupabaseConfigured()) {
    await supabaseFetch('admin_remote_config?on_conflict=id', {
      method: 'POST',
      headers: {
        Prefer: 'resolution=merge-duplicates,return=minimal',
      },
      body: toSupabaseConfigRow(normalizedConfig),
    }).catch(() => undefined);
  }

  return normalizedConfig;
};
