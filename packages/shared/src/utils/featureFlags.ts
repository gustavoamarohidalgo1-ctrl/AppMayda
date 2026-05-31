import type { AdminRole } from '../services/adminAuthService';
import { DEFAULT_STORE_ID, normalizeStoreId } from './multiStore';

export type AppEnvironment = 'development' | 'local' | 'production' | 'staging' | 'test';

export type FeatureFlagKey =
  | 'advanced_reports'
  | 'advanced_promotions'
  | 'audit_center'
  | 'backup_recovery_drill'
  | 'cash_close_v2'
  | 'exports'
  | 'financial_reconciliation'
  | 'new_permissions'
  | 'pos'
  | 'promotions'
  | 'snapshots'
  | 'strict_remote_sync'
  | 'whatsapp';

export type FeatureFlagRule = {
  enabled: boolean;
  environments?: AppEnvironment[];
  rolloutPercent?: number;
  roles?: AdminRole[];
  storeIds?: string[];
  userEmails?: string[];
};

export type AdminFeatureFlagRule = FeatureFlagRule & {
  id: string;
  key: FeatureFlagKey;
  priority?: number;
  reason?: string;
  updatedAt?: string;
  updatedBy?: string;
};

export type FeatureFlagConfig = Partial<Record<FeatureFlagKey, boolean | FeatureFlagRule>>;

export type FeatureFlagContext = {
  environment: AppEnvironment;
  role?: AdminRole;
  storeId?: string;
  userEmail?: string;
};

export type FeatureFlagDecision = {
  enabled: boolean;
  key: FeatureFlagKey;
  label: string;
  reason: string;
};

export const featureFlagLabels: Record<FeatureFlagKey, string> = {
  advanced_reports: 'Reportes avanzados',
  advanced_promotions: 'Promociones avanzadas',
  audit_center: 'Centro de auditoria',
  backup_recovery_drill: 'Drill de recuperacion',
  cash_close_v2: 'Caja avanzada',
  exports: 'Exportaciones',
  financial_reconciliation: 'Conciliacion financiera',
  new_permissions: 'Permisos nuevos',
  pos: 'POS',
  promotions: 'Promociones',
  snapshots: 'Snapshots',
  strict_remote_sync: 'Sincronizacion estricta',
  whatsapp: 'WhatsApp',
};

export const defaultFeatureFlagConfig: Record<FeatureFlagKey, FeatureFlagRule> = {
  advanced_reports: { enabled: true },
  advanced_promotions: { enabled: true },
  audit_center: { enabled: true },
  backup_recovery_drill: { enabled: true },
  cash_close_v2: { enabled: true },
  exports: { enabled: true },
  financial_reconciliation: { enabled: true },
  new_permissions: { enabled: true },
  pos: { enabled: true },
  promotions: { enabled: true },
  snapshots: { enabled: true },
  strict_remote_sync: { enabled: true },
  whatsapp: { enabled: true },
};

const featureFlagKeys = Object.keys(defaultFeatureFlagConfig) as FeatureFlagKey[];
const enabledValues = new Set(['1', 'true', 'yes', 'on']);
const disabledValues = new Set(['0', 'false', 'no', 'off']);

const clean = (value: string | undefined) => value?.trim() ?? '';

const normalizeEmail = (value: string | undefined) => clean(value).toLowerCase();

export const normalizeAppEnvironment = (value: string | undefined): AppEnvironment => {
  const normalized = clean(value).toLowerCase();

  if (normalized === 'production' || normalized === 'staging' || normalized === 'test' || normalized === 'local') {
    return normalized;
  }

  return 'development';
};

const normalizeRule = (value: boolean | FeatureFlagRule | undefined, fallback: FeatureFlagRule): FeatureFlagRule => {
  if (typeof value === 'boolean') {
    return { ...fallback, enabled: value };
  }

  if (!value) {
    return fallback;
  }

  return {
    ...fallback,
    ...value,
    enabled: Boolean(value.enabled),
    rolloutPercent: value.rolloutPercent === undefined
      ? fallback.rolloutPercent
      : Math.max(0, Math.min(100, value.rolloutPercent)),
    storeIds: value.storeIds?.map((storeId) => normalizeStoreId(storeId)),
    userEmails: value.userEmails?.map((email) => email.toLowerCase()),
  };
};

const ruleTargetsContext = (rule: FeatureFlagRule, context: FeatureFlagContext) => {
  if (rule.environments && !rule.environments.includes(context.environment)) {
    return false;
  }

  if (rule.roles && (!context.role || !rule.roles.includes(context.role))) {
    return false;
  }

  const normalizedStoreId = normalizeStoreId(context.storeId ?? DEFAULT_STORE_ID);

  if (rule.storeIds && !rule.storeIds.includes(normalizedStoreId)) {
    return false;
  }

  const normalizedEmail = normalizeEmail(context.userEmail);

  if (rule.userEmails && (!normalizedEmail || !rule.userEmails.includes(normalizedEmail))) {
    return false;
  }

  return true;
};

const hashRolloutSubject = (subject: string) => {
  let hash = 0;

  for (let index = 0; index < subject.length; index += 1) {
    hash = ((hash << 5) - hash + subject.charCodeAt(index)) | 0;
  }

  return Math.abs(hash) % 100;
};

const parseScalarFlag = (value: string) => {
  const normalized = value.trim().toLowerCase();

  if (enabledValues.has(normalized)) {
    return true;
  }

  if (disabledValues.has(normalized)) {
    return false;
  }

  return undefined;
};

export const parseFeatureFlagConfig = (rawValue: string | undefined): FeatureFlagConfig => {
  const raw = clean(rawValue);

  if (!raw) {
    return {};
  }

  if (raw.startsWith('{')) {
    try {
      return JSON.parse(raw) as FeatureFlagConfig;
    } catch {
      return {};
    }
  }

  return raw.split(',').reduce<FeatureFlagConfig>((config, segment) => {
    const [key, value = 'true'] = segment.split('=').map((part) => part.trim());

    if (!featureFlagKeys.includes(key as FeatureFlagKey)) {
      return config;
    }

    const parsedValue = parseScalarFlag(value);

    if (parsedValue !== undefined) {
      config[key as FeatureFlagKey] = parsedValue;
    }

    return config;
  }, {});
};

export const resolveFeatureFlag = (
  config: FeatureFlagConfig,
  key: FeatureFlagKey,
  context: FeatureFlagContext,
): FeatureFlagDecision => {
  const fallback = defaultFeatureFlagConfig[key];
  const rule = normalizeRule(config[key], fallback);

  if (!rule.enabled) {
    return {
      enabled: false,
      key,
      label: featureFlagLabels[key],
      reason: 'Desactivado por configuracion.',
    };
  }

  if (rule.environments && !rule.environments.includes(context.environment)) {
    return {
      enabled: false,
      key,
      label: featureFlagLabels[key],
      reason: `Solo disponible en ${rule.environments.join(', ')}.`,
    };
  }

  if (rule.roles && (!context.role || !rule.roles.includes(context.role))) {
    return {
      enabled: false,
      key,
      label: featureFlagLabels[key],
      reason: 'Rol fuera del rollout.',
    };
  }

  const normalizedStoreId = normalizeStoreId(context.storeId ?? DEFAULT_STORE_ID);

  if (rule.storeIds && !rule.storeIds.includes(normalizedStoreId)) {
    return {
      enabled: false,
      key,
      label: featureFlagLabels[key],
      reason: `Sucursal ${normalizedStoreId} fuera del rollout.`,
    };
  }

  const normalizedEmail = normalizeEmail(context.userEmail);

  if (rule.userEmails && (!normalizedEmail || !rule.userEmails.includes(normalizedEmail))) {
    return {
      enabled: false,
      key,
      label: featureFlagLabels[key],
      reason: 'Usuario fuera del rollout.',
    };
  }

  if (rule.rolloutPercent !== undefined && rule.rolloutPercent < 100) {
    const subject = `${key}:${context.environment}:${normalizedStoreId}:${normalizedEmail || context.role || 'anon'}`;
    const bucket = hashRolloutSubject(subject);

    if (bucket >= rule.rolloutPercent) {
      return {
        enabled: false,
        key,
        label: featureFlagLabels[key],
        reason: `Fuera del ${rule.rolloutPercent}% habilitado.`,
      };
    }
  }

  return {
    enabled: true,
    key,
    label: featureFlagLabels[key],
    reason: 'Habilitado para este contexto.',
  };
};

export const createFeatureFlagReport = (config: FeatureFlagConfig, context: FeatureFlagContext) =>
  featureFlagKeys.map((key) => resolveFeatureFlag(config, key, context));

export const normalizeAdminFeatureFlagRule = (rule: AdminFeatureFlagRule): AdminFeatureFlagRule => ({
  ...normalizeRule(rule, defaultFeatureFlagConfig[rule.key]),
  id: rule.id,
  key: rule.key,
  priority: rule.priority ?? 0,
  reason: rule.reason?.trim() || undefined,
  storeIds: rule.storeIds?.map((storeId) => normalizeStoreId(storeId)),
  updatedAt: rule.updatedAt,
  updatedBy: rule.updatedBy,
  userEmails: rule.userEmails?.map((email) => normalizeEmail(email)),
});

export const resolveFeatureFlagFromRules = (
  rules: AdminFeatureFlagRule[],
  key: FeatureFlagKey,
  context: FeatureFlagContext,
  fallbackConfig: FeatureFlagConfig = {},
): FeatureFlagDecision => {
  const matchingRule = [...rules]
    .filter((rule) => rule.key === key)
    .map(normalizeAdminFeatureFlagRule)
    .filter((rule) => ruleTargetsContext(rule, context))
    .sort((first, second) =>
      (second.priority ?? 0) - (first.priority ?? 0) ||
      Number(Boolean(second.userEmails?.length)) - Number(Boolean(first.userEmails?.length)) ||
      Number(Boolean(second.roles?.length)) - Number(Boolean(first.roles?.length)) ||
      Number(Boolean(second.storeIds?.length)) - Number(Boolean(first.storeIds?.length)) ||
      Date.parse(second.updatedAt ?? '') - Date.parse(first.updatedAt ?? ''),
    )[0];

  if (!matchingRule) {
    return resolveFeatureFlag(fallbackConfig, key, context);
  }

  const decision = resolveFeatureFlag({ [key]: matchingRule }, key, context);

  return {
    ...decision,
    reason: matchingRule.reason ?? decision.reason,
  };
};

export const createFeatureFlagReportFromRules = (
  rules: AdminFeatureFlagRule[],
  context: FeatureFlagContext,
  fallbackConfig: FeatureFlagConfig = {},
) => featureFlagKeys.map((key) => resolveFeatureFlagFromRules(rules, key, context, fallbackConfig));
