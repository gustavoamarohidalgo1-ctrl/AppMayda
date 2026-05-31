import {
  adminPermissions,
  normalizeAdminPermissionOverride,
  type AdminPermission,
  type AdminPermissionOverride,
} from '../utils/adminPermissions';
import { isSupabaseConfigured, supabaseFetch } from './supabaseClient';
import { readJsonStorage, writeJsonStorage } from './storageService';

const ADMIN_PERMISSION_OVERRIDES_STORAGE_KEY = '@appmayda/admin-permission-overrides';

type SupabaseAdminPermissionOverride = {
  allowed: boolean;
  created_at?: string | null;
  created_by?: string | null;
  permission: string;
  reason?: string | null;
  updated_at?: string | null;
  updated_by?: string | null;
  user_email: string;
};

const isAdminPermission = (value: string): value is AdminPermission =>
  adminPermissions.includes(value as AdminPermission);

const fromSupabaseAdminPermissionOverride = (
  override: SupabaseAdminPermissionOverride,
): AdminPermissionOverride | null => {
  if (!isAdminPermission(override.permission)) {
    return null;
  }

  return normalizeAdminPermissionOverride({
    allowed: Boolean(override.allowed),
    createdAt: override.created_at ?? undefined,
    createdBy: override.created_by ?? undefined,
    permission: override.permission,
    reason: override.reason ?? undefined,
    updatedAt: override.updated_at ?? undefined,
    updatedBy: override.updated_by ?? undefined,
    userEmail: override.user_email,
  });
};

const toSupabaseAdminPermissionOverride = (override: AdminPermissionOverride) => ({
  allowed: override.allowed,
  created_by: override.createdBy ?? null,
  permission: override.permission,
  reason: override.reason ?? null,
  updated_by: override.updatedBy ?? override.createdBy ?? null,
  user_email: override.userEmail.trim().toLowerCase(),
});

export const saveAdminPermissionOverrides = async (
  overrides: AdminPermissionOverride[],
) => {
  const normalizedOverrides = overrides
    .map(normalizeAdminPermissionOverride)
    .filter((override) => override.userEmail && isAdminPermission(override.permission));

  await writeJsonStorage(ADMIN_PERMISSION_OVERRIDES_STORAGE_KEY, normalizedOverrides);
  return normalizedOverrides;
};

export const loadAdminPermissionOverrides = async () => {
  if (isSupabaseConfigured()) {
    try {
      const rows = await supabaseFetch<SupabaseAdminPermissionOverride[]>(
        'admin_permission_overrides?select=user_email,permission,allowed,reason,created_by,updated_by,created_at,updated_at&order=updated_at.desc',
      );
      const remoteOverrides = rows
        .map(fromSupabaseAdminPermissionOverride)
        .filter((override): override is AdminPermissionOverride => override !== null);

      await saveAdminPermissionOverrides(remoteOverrides);
      return remoteOverrides;
    } catch {
      // Local overrides keep role gating deterministic while Supabase RLS is being configured.
    }
  }

  const storedOverrides = await readJsonStorage<AdminPermissionOverride[]>(
    ADMIN_PERMISSION_OVERRIDES_STORAGE_KEY,
    [],
  );

  return storedOverrides.map(normalizeAdminPermissionOverride);
};

export const saveAdminPermissionOverride = async (
  override: AdminPermissionOverride,
) => {
  const normalizedOverride = normalizeAdminPermissionOverride(override);
  const currentOverrides = await loadAdminPermissionOverrides();
  const nextOverrides = [
    normalizedOverride,
    ...currentOverrides.filter(
      (currentOverride) =>
        currentOverride.userEmail !== normalizedOverride.userEmail ||
        currentOverride.permission !== normalizedOverride.permission,
    ),
  ];

  await saveAdminPermissionOverrides(nextOverrides);

  if (isSupabaseConfigured()) {
    await supabaseFetch('admin_permission_overrides', {
      method: 'POST',
      headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
      body: toSupabaseAdminPermissionOverride(normalizedOverride),
    }).catch(() => undefined);
  }

  return normalizedOverride;
};
