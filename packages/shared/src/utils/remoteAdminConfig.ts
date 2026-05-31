import { DEFAULT_STORE_ID, normalizeStoreId } from './multiStore';

export type AdminRemoteFeatureFlag =
  | 'advanced_reports'
  | 'barcode_scanning'
  | 'exports'
  | 'historical_report_snapshots'
  | 'live_record_locks'
  | 'new_permissions'
  | 'pos_quick_sale'
  | 'presence_center'
  | 'promotions'
  | 'whatsapp';

export type AdminRemoteConfig = {
  alertRules: {
    criticalStockThreshold: number;
    lowStockThreshold: number;
    staleLockMinutes: number;
  };
  businessHours: {
    close: string;
    open: string;
    timezone: string;
  };
  cashRules: {
    cashDifferenceReviewAmount: number;
    requireOpenShiftForPos: boolean;
  };
  featureFlags: Record<AdminRemoteFeatureFlag, boolean>;
  id: string;
  pricingRules: {
    minimumMarginRate: number;
  };
  storeId: string;
  updatedAt?: string;
  updatedBy?: string;
};

export type AdminRemoteConfigSummary = {
  lines: Array<{
    detail: string;
    id: string;
    status: 'active' | 'disabled' | 'review';
    title: string;
  }>;
  summary: {
    activeFeatureCount: number;
    reviewRuleCount: number;
    totalFeatureCount: number;
  };
};

export type AdminRemoteConfigInput =
  Partial<Omit<AdminRemoteConfig, 'featureFlags'>> & {
    featureFlags?: Partial<Record<AdminRemoteFeatureFlag, boolean>>;
  };

const remoteFeatureDefaults: Record<AdminRemoteFeatureFlag, boolean> = {
  advanced_reports: true,
  barcode_scanning: true,
  exports: true,
  historical_report_snapshots: true,
  live_record_locks: true,
  new_permissions: true,
  pos_quick_sale: true,
  presence_center: true,
  promotions: true,
  whatsapp: true,
};

export const defaultAdminRemoteConfig = (storeId = DEFAULT_STORE_ID): AdminRemoteConfig => ({
  alertRules: {
    criticalStockThreshold: 2,
    lowStockThreshold: 5,
    staleLockMinutes: 2,
  },
  businessHours: {
    close: '21:00',
    open: '08:00',
    timezone: 'America/Lima',
  },
  cashRules: {
    cashDifferenceReviewAmount: 1,
    requireOpenShiftForPos: true,
  },
  featureFlags: remoteFeatureDefaults,
  id: `config-${normalizeStoreId(storeId)}`,
  pricingRules: {
    minimumMarginRate: 0.22,
  },
  storeId: normalizeStoreId(storeId),
});

const toFiniteNumber = (value: unknown, fallback: number) => {
  const parsed = Number(value);

  return Number.isFinite(parsed) ? parsed : fallback;
};

export const normalizeAdminRemoteConfig = (
  config: AdminRemoteConfigInput | null | undefined,
  storeId = DEFAULT_STORE_ID,
): AdminRemoteConfig => {
  const fallback = defaultAdminRemoteConfig(config?.storeId ?? storeId);

  return {
    ...fallback,
    ...config,
    alertRules: {
      criticalStockThreshold: Math.max(
        0,
        toFiniteNumber(config?.alertRules?.criticalStockThreshold, fallback.alertRules.criticalStockThreshold),
      ),
      lowStockThreshold: Math.max(
        0,
        toFiniteNumber(config?.alertRules?.lowStockThreshold, fallback.alertRules.lowStockThreshold),
      ),
      staleLockMinutes: Math.max(
        1,
        toFiniteNumber(config?.alertRules?.staleLockMinutes, fallback.alertRules.staleLockMinutes),
      ),
    },
    businessHours: {
      close: config?.businessHours?.close || fallback.businessHours.close,
      open: config?.businessHours?.open || fallback.businessHours.open,
      timezone: config?.businessHours?.timezone || fallback.businessHours.timezone,
    },
    cashRules: {
      cashDifferenceReviewAmount: Math.max(
        0,
        toFiniteNumber(config?.cashRules?.cashDifferenceReviewAmount, fallback.cashRules.cashDifferenceReviewAmount),
      ),
      requireOpenShiftForPos: config?.cashRules?.requireOpenShiftForPos ?? fallback.cashRules.requireOpenShiftForPos,
    },
    featureFlags: {
      ...fallback.featureFlags,
      ...(config?.featureFlags ?? {}),
    },
    id: config?.id || fallback.id,
    pricingRules: {
      minimumMarginRate: Math.max(
        0,
        toFiniteNumber(config?.pricingRules?.minimumMarginRate, fallback.pricingRules.minimumMarginRate),
      ),
    },
    storeId: normalizeStoreId(config?.storeId ?? storeId),
    updatedAt: config?.updatedAt,
    updatedBy: config?.updatedBy,
  };
};

export const isAdminRemoteFeatureEnabled = (
  config: AdminRemoteConfig,
  feature: AdminRemoteFeatureFlag,
) => config.featureFlags[feature] ?? false;

export const buildAdminRemoteConfigSummary = (
  config: AdminRemoteConfig,
): AdminRemoteConfigSummary => {
  const featureEntries = Object.entries(config.featureFlags) as Array<[AdminRemoteFeatureFlag, boolean]>;
  const activeFeatureCount = featureEntries.filter(([, enabled]) => enabled).length;
  const reviewRuleCount = [
    config.cashRules.cashDifferenceReviewAmount <= 0,
    config.pricingRules.minimumMarginRate <= 0,
    config.alertRules.lowStockThreshold < config.alertRules.criticalStockThreshold,
  ].filter(Boolean).length;

  return {
    lines: [
      {
        detail: `${activeFeatureCount}/${featureEntries.length} flags activos.`,
        id: 'features',
        status: activeFeatureCount === featureEntries.length ? 'active' : 'review',
        title: 'Feature flags',
      },
      {
        detail: `Margen minimo ${(config.pricingRules.minimumMarginRate * 100).toFixed(0)}%.`,
        id: 'pricing',
        status: config.pricingRules.minimumMarginRate > 0 ? 'active' : 'review',
        title: 'Reglas de margen',
      },
      {
        detail: `Diferencia desde S/ ${config.cashRules.cashDifferenceReviewAmount.toFixed(2)} requiere revision.`,
        id: 'cash',
        status: config.cashRules.cashDifferenceReviewAmount > 0 ? 'active' : 'review',
        title: 'Reglas de caja',
      },
      {
        detail: `${config.businessHours.open} a ${config.businessHours.close} (${config.businessHours.timezone}).`,
        id: 'hours',
        status: 'active',
        title: 'Horario operativo',
      },
    ],
    summary: {
      activeFeatureCount,
      reviewRuleCount,
      totalFeatureCount: featureEntries.length,
    },
  };
};
