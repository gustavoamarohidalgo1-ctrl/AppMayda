import type {
  AdminFeatureFlagRule,
  AppEnvironment,
  FeatureFlagConfig,
  FeatureFlagContext,
  FeatureFlagKey,
} from '../utils/featureFlags';
import type { AdminRole } from './adminAuthService';
import { normalizeAdminFeatureFlagRule } from '../utils/featureFlags';
import type { BusinessObservabilitySignal } from '../utils/businessObservability';
import type { InternalNotification } from '../utils/internalNotifications';
import type {
  AdminStoreRecord,
  AdminStoreScope,
  StoreTransferSuggestion,
} from '../utils/multiStoreOperations';
import type { LightDataWarehouse } from '../utils/lightDataWarehouse';
import { normalizeStoreId } from '../utils/multiStore';
import { isSupabaseConfigured, supabaseFetch } from './supabaseClient';
import { readJsonStorage, writeJsonStorage } from './storageService';

const FEATURE_FLAG_RULES_STORAGE_KEY = '@appmayda/admin-feature-flag-rules';
const INTERNAL_NOTIFICATIONS_STORAGE_KEY = '@appmayda/admin-internal-notifications';

type FeatureFlagRuleRow = {
  enabled: boolean;
  environment?: string | null;
  id: string;
  key: FeatureFlagKey;
  priority?: number | null;
  reason?: string | null;
  role?: AdminRole | null;
  rollout_percent?: number | null;
  store_id?: string | null;
  updated_at?: string | null;
  updated_by?: string | null;
  user_email?: string | null;
};

type BusinessObservabilityEventRow = {
  created_at?: string | null;
  detail: string;
  entity_id: string;
  id: string;
  kind: BusinessObservabilitySignal['kind'];
  last_seen_at?: string | null;
  severity: BusinessObservabilitySignal['severity'];
  store_id?: string | null;
  title: string;
};

type InternalNotificationRow = {
  created_at: string;
  detail: string;
  entity_id: string;
  id: string;
  kind: InternalNotification['kind'];
  severity: InternalNotification['severity'];
  status?: string | null;
  target: InternalNotification['target'];
  title: string;
};

type StoreContextResponse = {
  scopes?: Array<{
    can_read: boolean;
    can_write: boolean;
    role?: AdminStoreScope['role'] | null;
    store_id: string;
    user_email: string;
  }>;
  stores?: Array<{
    id: string;
    name: string;
    status?: 'active' | 'inactive' | null;
  }>;
};

const fromFeatureFlagRuleRow = (row: FeatureFlagRuleRow): AdminFeatureFlagRule =>
  normalizeAdminFeatureFlagRule({
    enabled: row.enabled,
    environments: row.environment ? [row.environment as AppEnvironment] : undefined,
    id: row.id,
    key: row.key,
    priority: row.priority ?? 0,
    reason: row.reason ?? undefined,
    roles: row.role ? [row.role] : undefined,
    rolloutPercent: row.rollout_percent ?? undefined,
    storeIds: row.store_id ? [row.store_id] : undefined,
    updatedAt: row.updated_at ?? undefined,
    updatedBy: row.updated_by ?? undefined,
    userEmails: row.user_email ? [row.user_email] : undefined,
  });

const toFeatureFlagRuleRow = (rule: AdminFeatureFlagRule): FeatureFlagRuleRow => {
  const normalizedRule = normalizeAdminFeatureFlagRule(rule);

  return {
    enabled: normalizedRule.enabled,
    environment: normalizedRule.environments?.[0] ?? null,
    id: normalizedRule.id,
    key: normalizedRule.key,
    priority: normalizedRule.priority ?? 0,
    reason: normalizedRule.reason ?? null,
    role: normalizedRule.roles?.[0] ?? null,
    rollout_percent: normalizedRule.rolloutPercent ?? 100,
    store_id: normalizedRule.storeIds?.[0] ? normalizeStoreId(normalizedRule.storeIds[0]) : null,
    updated_at: normalizedRule.updatedAt ?? new Date().toISOString(),
    updated_by: normalizedRule.updatedBy ?? null,
    user_email: normalizedRule.userEmails?.[0] ?? null,
  };
};

const fromObservabilityRow = (row: BusinessObservabilityEventRow): BusinessObservabilitySignal => {
  const createdAt = row.last_seen_at ?? row.created_at ?? new Date().toISOString();

  return {
    ageMinutes: Math.max(0, Math.floor((Date.now() - Date.parse(createdAt)) / 60000)),
    createdAt,
    detail: row.detail,
    entityId: row.entity_id,
    id: row.id,
    kind: row.kind,
    severity: row.severity,
    storeId: normalizeStoreId(row.store_id),
    title: row.title,
  };
};

const fromNotificationRow = (row: InternalNotificationRow): InternalNotification => ({
  ageMinutes: Math.max(0, Math.floor((Date.now() - Date.parse(row.created_at)) / 60000)),
  createdAt: row.created_at,
  detail: row.detail,
  entityId: row.entity_id,
  id: row.id,
  kind: row.kind,
  severity: row.severity,
  target: row.target,
  title: row.title,
});

export const loadAdminFeatureFlagRules = async () => {
  if (isSupabaseConfigured()) {
    try {
      const rows = await supabaseFetch<FeatureFlagRuleRow[]>(
        'admin_feature_flag_rules?select=*&order=priority.desc,updated_at.desc',
      );
      const rules = rows.map(fromFeatureFlagRuleRow);
      await writeJsonStorage(FEATURE_FLAG_RULES_STORAGE_KEY, rules).catch(() => undefined);
      return rules;
    } catch {
      // Local rules let staged rollouts remain testable before the migration is deployed.
    }
  }

  return readJsonStorage<AdminFeatureFlagRule[]>(FEATURE_FLAG_RULES_STORAGE_KEY, []);
};

export const saveAdminFeatureFlagRule = async (rule: AdminFeatureFlagRule) => {
  const normalizedRule = normalizeAdminFeatureFlagRule(rule);
  const rules = await loadAdminFeatureFlagRules();
  const nextRules = [
    normalizedRule,
    ...rules.filter((currentRule) => currentRule.id !== normalizedRule.id),
  ];

  await writeJsonStorage(FEATURE_FLAG_RULES_STORAGE_KEY, nextRules);

  if (isSupabaseConfigured()) {
    await supabaseFetch('admin_feature_flag_rules?on_conflict=id', {
      method: 'POST',
      headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
      body: toFeatureFlagRuleRow(normalizedRule),
    }).catch(() => undefined);
  }

  return normalizedRule;
};

export const loadResolvedAdminFeatureFlags = async (
  context: FeatureFlagContext,
): Promise<FeatureFlagConfig | null> => {
  if (!isSupabaseConfigured()) {
    return null;
  }

  return supabaseFetch<FeatureFlagConfig>('rpc/resolve_admin_feature_flags', {
    method: 'POST',
    body: {
      environment_input: context.environment,
      role_input: context.role ?? null,
      store_id_input: context.storeId ?? null,
      user_email_input: context.userEmail ?? null,
    },
  });
};

export const refreshBusinessObservability = async (storeId?: string) => {
  if (!isSupabaseConfigured()) {
    return [] satisfies BusinessObservabilitySignal[];
  }

  const rows = await supabaseFetch<BusinessObservabilityEventRow[]>('rpc/refresh_business_observability', {
    method: 'POST',
    body: {
      store_id_input: storeId ?? null,
    },
  });

  return rows.map(fromObservabilityRow);
};

export const loadBusinessObservabilityEvents = async (storeId?: string) => {
  if (!isSupabaseConfigured()) {
    return [] satisfies BusinessObservabilitySignal[];
  }

  const storeFilter = storeId ? `&store_id=eq.${encodeURIComponent(normalizeStoreId(storeId))}` : '';
  const rows = await supabaseFetch<BusinessObservabilityEventRow[]>(
    `business_observability_events?select=*&status=eq.open${storeFilter}&order=last_seen_at.desc&limit=100`,
  );

  return rows.map(fromObservabilityRow);
};

export const loadInternalNotifications = async () => {
  if (isSupabaseConfigured()) {
    try {
      const rows = await supabaseFetch<InternalNotificationRow[]>(
        'internal_notifications?select=*&status=eq.unread&order=created_at.desc&limit=120',
      );
      const notifications = rows.map(fromNotificationRow);
      await writeJsonStorage(INTERNAL_NOTIFICATIONS_STORAGE_KEY, notifications).catch(() => undefined);
      return notifications;
    } catch {
      // Local inbox keeps visible alerts available when Supabase is offline.
    }
  }

  return readJsonStorage<InternalNotification[]>(INTERNAL_NOTIFICATIONS_STORAGE_KEY, []);
};

export const markInternalNotificationRead = async (notificationId: string) => {
  const notifications = await loadInternalNotifications();
  const nextNotifications = notifications.filter((notification) => notification.id !== notificationId);

  await writeJsonStorage(INTERNAL_NOTIFICATIONS_STORAGE_KEY, nextNotifications);

  if (isSupabaseConfigured()) {
    await supabaseFetch(`internal_notifications?id=eq.${encodeURIComponent(notificationId)}`, {
      method: 'PATCH',
      headers: { Prefer: 'return=minimal' },
      body: {
        read_at: new Date().toISOString(),
        status: 'read',
      },
    }).catch(() => undefined);
  }
};

export const refreshLightDataWarehouse = async (storeId?: string, businessDate?: string) => {
  if (!isSupabaseConfigured()) {
    return null;
  }

  return supabaseFetch<LightDataWarehouse>('rpc/refresh_light_data_warehouse', {
    method: 'POST',
    body: {
      business_date_input: businessDate ?? new Date().toISOString().slice(0, 10),
      store_id_input: storeId ?? null,
    },
  });
};

export const loadAdminStoreContext = async (userEmail?: string) => {
  if (!isSupabaseConfigured()) {
    return {
      scopes: [] satisfies AdminStoreScope[],
      stores: [{ id: 'main', name: 'Mayda Principal', status: 'active' }] satisfies AdminStoreRecord[],
    };
  }

  const response = await supabaseFetch<StoreContextResponse>('rpc/get_admin_store_context', {
    method: 'POST',
    body: {
      user_email_input: userEmail ?? null,
    },
  });

  return {
    scopes: (response.scopes ?? []).map((scope) => ({
      canRead: scope.can_read,
      canWrite: scope.can_write,
      role: scope.role ?? undefined,
      storeId: normalizeStoreId(scope.store_id),
      userEmail: scope.user_email,
    })),
    stores: (response.stores ?? []).map((store) => ({
      id: normalizeStoreId(store.id),
      name: store.name,
      status: store.status ?? 'active',
    })),
  };
};

export const requestStoreTransfer = async (
  suggestion: Pick<StoreTransferSuggestion, 'fromStoreId' | 'productName' | 'quantity' | 'toStoreId'> & {
    productId: string;
    reason?: string;
  },
) => {
  if (!isSupabaseConfigured()) {
    return null;
  }

  return supabaseFetch('rpc/request_store_transfer', {
    method: 'POST',
    body: {
      transfer_input: {
        from_store_id: suggestion.fromStoreId,
        product_id: suggestion.productId,
        product_name: suggestion.productName,
        quantity: suggestion.quantity,
        reason: suggestion.reason ?? '',
        to_store_id: suggestion.toStoreId,
      },
    },
  });
};
