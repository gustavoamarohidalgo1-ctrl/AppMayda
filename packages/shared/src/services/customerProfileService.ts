import { getReadableSyncError } from '../utils/syncCenter';
import { upsertOutboxEntry } from './outboxService';
import { isSupabaseConfigured, supabaseFetch } from './supabaseClient';
import { readJsonStorage, writeJsonStorage } from './storageService';
import { appendSyncEvent } from './syncCenterService';

const CUSTOMER_PROFILES_STORAGE_KEY = '@appmayda/customer-profiles';

export type CustomerProfile = {
  birthDate?: string;
  displayName?: string;
  lastContactedAt?: string;
  note?: string;
  phone: string;
  updatedAt: string;
};

export const normalizeCustomerPhone = (phone: string) => phone.replace(/\D/g, '');

export const loadCustomerProfiles = async () =>
  readJsonStorage<Record<string, CustomerProfile>>(CUSTOMER_PROFILES_STORAGE_KEY, {});

const syncCustomerProfile = async (profile: CustomerProfile) => {
  if (!isSupabaseConfigured()) {
    return;
  }

  try {
    await supabaseFetch('customer_profiles?on_conflict=phone', {
      method: 'POST',
      headers: {
        Prefer: 'resolution=merge-duplicates,return=minimal',
      },
      body: {
        display_name: profile.displayName ?? null,
        last_contacted_at: profile.lastContactedAt ?? null,
        note: profile.note ?? null,
        phone: profile.phone,
        updated_at: profile.updatedAt,
      },
    });
  } catch (error) {
    const syncError = getReadableSyncError(error);

    await upsertOutboxEntry({
      actionType: 'admin_customer_note',
      entityId: profile.phone,
      payload: profile,
      priority: 'low',
    }).catch(() => undefined);
    await appendSyncEvent({
      detail: syncError,
      domain: 'admin-orders',
      entityId: profile.phone,
      level: 'warning',
      message: `Perfil de cliente ${profile.phone} quedo pendiente.`,
    }).catch(() => undefined);
  }
};

const saveCustomerProfilePatch = async (
  phone: string,
  patch: Omit<Partial<CustomerProfile>, 'phone' | 'updatedAt'>,
) => {
  const normalizedPhone = normalizeCustomerPhone(phone);
  const profiles = await loadCustomerProfiles();
  const nextProfile: CustomerProfile = {
    ...profiles[normalizedPhone],
    ...patch,
    birthDate: patch.birthDate !== undefined ? patch.birthDate.trim() : profiles[normalizedPhone]?.birthDate,
    displayName: patch.displayName?.trim() || profiles[normalizedPhone]?.displayName,
    note: patch.note !== undefined ? patch.note.trim() : profiles[normalizedPhone]?.note,
    phone: normalizedPhone,
    updatedAt: new Date().toISOString(),
  };
  const nextProfiles = {
    ...profiles,
    [normalizedPhone]: nextProfile,
  };

  await writeJsonStorage(CUSTOMER_PROFILES_STORAGE_KEY, nextProfiles);
  await syncCustomerProfile(nextProfile);

  return nextProfile;
};

export const saveCustomerNote = async ({
  displayName,
  note,
  phone,
}: {
  displayName?: string;
  note: string;
  phone: string;
}) => {
  return saveCustomerProfilePatch(phone, {
    displayName,
    note,
  });
};

export const saveCustomerBirthday = async ({
  birthDate,
  displayName,
  phone,
}: {
  birthDate: string;
  displayName?: string;
  phone: string;
}) =>
  saveCustomerProfilePatch(phone, {
    birthDate,
    displayName,
  });

export const markCustomerContacted = async ({
  contactedAt = new Date().toISOString(),
  displayName,
  phone,
}: {
  contactedAt?: string;
  displayName?: string;
  phone: string;
}) =>
  saveCustomerProfilePatch(phone, {
    displayName,
    lastContactedAt: contactedAt,
  });
