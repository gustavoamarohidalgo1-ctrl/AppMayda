import AsyncStorage from '@react-native-async-storage/async-storage';
import * as SecureStore from 'expo-secure-store';

import {
  clearSupabaseSession,
  isSupabaseConfigured,
  loadSupabaseSession,
  saveSupabaseSession,
  supabaseConfig,
  supabaseFetch,
  type SupabaseSession,
} from './supabaseClient';
import { isLocalAdminModeEnabled } from '../config/adminSecurity';
import {
  createAdminSessionMetadata,
  getAdminSessionExpiryStatus,
} from '../utils/adminOperationalSecurity';
import { normalizeStoreId } from '../utils/multiStore';
import { parseJsonValue } from '../utils/storageJson';

const ADMIN_LOCAL_SESSION_KEY = '@appmayda/admin-local-session';

type SupabasePasswordResponse = {
  access_token: string;
  expires_in?: number;
  refresh_token?: string;
  user?: {
    email?: string;
  };
};

export type AdminSession = {
  createdAt?: string;
  email: string;
  expiresAt?: string;
  mode: 'local' | 'supabase';
  role: AdminRole;
  sessionId?: string;
  storeId?: string;
};

export type AdminRole = 'accountant' | 'cashier' | 'courier' | 'owner' | 'seller';

type SupabaseAdminUser = {
  email: string;
  role: AdminRole | null;
  store_id?: string | null;
};

export const shouldUseSupabaseAdminAuth = () => isSupabaseConfigured();

const canUseSecureStore = async () => {
  try {
    return await SecureStore.isAvailableAsync();
  } catch {
    return false;
  }
};

const parseStoredAdminSession = (rawSession: string | null) => {
  return parseJsonValue<Partial<AdminSession> | null>(rawSession, null).value;
};

const loadStoredLocalAdminSession = async () => {
  if (await canUseSecureStore()) {
    const secureSession = await SecureStore.getItemAsync(ADMIN_LOCAL_SESSION_KEY);

    if (secureSession) {
      return parseStoredAdminSession(secureSession);
    }

    const legacySession = await AsyncStorage.getItem(ADMIN_LOCAL_SESSION_KEY);

    if (legacySession) {
      await SecureStore.setItemAsync(ADMIN_LOCAL_SESSION_KEY, legacySession).catch(() => undefined);
      await AsyncStorage.removeItem(ADMIN_LOCAL_SESSION_KEY).catch(() => undefined);
      return parseStoredAdminSession(legacySession);
    }

    return null;
  }

  return parseStoredAdminSession(await AsyncStorage.getItem(ADMIN_LOCAL_SESSION_KEY));
};

const normalizeLocalAdminSession = async (parsedSession: Partial<AdminSession>) => {
  const sessionMetadata =
    parsedSession.createdAt && parsedSession.expiresAt && parsedSession.sessionId
      ? {
          createdAt: parsedSession.createdAt,
          expiresAt: parsedSession.expiresAt,
          sessionId: parsedSession.sessionId,
        }
      : createAdminSessionMetadata();
  const session: AdminSession = {
    ...sessionMetadata,
    email: parsedSession.email ?? 'Modo local',
    mode: 'local',
    role: parsedSession.role ?? 'owner',
    storeId: normalizeStoreId(parsedSession.storeId),
  };

  if (getAdminSessionExpiryStatus(session.expiresAt).isExpired) {
    await clearStoredLocalAdminSession();
    return null;
  }

  if (!parsedSession.createdAt || !parsedSession.expiresAt || !parsedSession.sessionId) {
    await saveStoredLocalAdminSession(session);
  }

  return session;
};

const saveStoredLocalAdminSession = async (session: AdminSession) => {
  const serializedSession = JSON.stringify(session);

  if (await canUseSecureStore()) {
    await SecureStore.setItemAsync(ADMIN_LOCAL_SESSION_KEY, serializedSession);
    await AsyncStorage.removeItem(ADMIN_LOCAL_SESSION_KEY).catch(() => undefined);
    return;
  }

  await AsyncStorage.setItem(ADMIN_LOCAL_SESSION_KEY, serializedSession);
};

const clearStoredLocalAdminSession = async () => {
  if (await canUseSecureStore()) {
    await SecureStore.deleteItemAsync(ADMIN_LOCAL_SESSION_KEY).catch(() => undefined);
  }

  await AsyncStorage.removeItem(ADMIN_LOCAL_SESSION_KEY).catch(() => undefined);
};

const loadAdminAccess = async (email: string) => {
  const rows = await supabaseFetch<SupabaseAdminUser[]>(
    `admin_users?select=email,role,store_id&email=eq.${encodeURIComponent(email)}&limit=1`,
  );
  const adminUser = rows[0];

  if (!adminUser) {
    throw new Error('Usuario sin acceso administrador.');
  }

  return {
    role: adminUser.role ?? 'seller',
    storeId: normalizeStoreId(adminUser.store_id),
  };
};

export const loadAdminSession = async () => {
  if (!shouldUseSupabaseAdminAuth()) {
    if (!isLocalAdminModeEnabled()) {
      await clearStoredLocalAdminSession().catch(() => undefined);
      return null;
    }

    const parsedSession = await loadStoredLocalAdminSession();

    return parsedSession ? normalizeLocalAdminSession(parsedSession) : null;
  }

  const session = await loadSupabaseSession();

  if (!session) {
    return null;
  }

  const adminAccess = await loadAdminAccess(session.email);
  const expiresAt = session.expiresAt ? new Date(session.expiresAt * 1000) : undefined;

  return {
    ...createAdminSessionMetadata(new Date(), expiresAt),
    email: session.email,
    mode: 'supabase',
    role: adminAccess.role,
    storeId: adminAccess.storeId,
  } satisfies AdminSession;
};

export const saveLocalAdminSession = async (session: AdminSession) => {
  if (!isLocalAdminModeEnabled()) {
    throw new Error('Local admin mode is not enabled.');
  }

  await saveStoredLocalAdminSession(session);
};

export const signInAdmin = async (email: string, password: string) => {
  if (!shouldUseSupabaseAdminAuth()) {
    throw new Error('Supabase is not configured.');
  }

  const response = await fetch(`${supabaseConfig.url}/auth/v1/token?grant_type=password`, {
    method: 'POST',
    headers: {
      apikey: supabaseConfig.anonKey,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      email: email.trim(),
      password,
    }),
  });

  if (!response.ok) {
    throw new Error('Credenciales incorrectas o usuario sin acceso.');
  }

  const authResponse = (await response.json()) as SupabasePasswordResponse;
  const expiresAt = authResponse.expires_in
    ? Math.floor(Date.now() / 1000) + authResponse.expires_in
    : undefined;
  const session: SupabaseSession = {
    accessToken: authResponse.access_token,
    email: authResponse.user?.email ?? email.trim(),
    expiresAt,
    refreshToken: authResponse.refresh_token,
  };

  await saveSupabaseSession(session);

  const adminAccess = await loadAdminAccess(session.email);
  const visibleExpiresAt = session.expiresAt ? new Date(session.expiresAt * 1000) : undefined;

  return {
    ...createAdminSessionMetadata(new Date(), visibleExpiresAt),
    email: session.email,
    mode: 'supabase',
    role: adminAccess.role,
    storeId: adminAccess.storeId,
  } satisfies AdminSession;
};

export const requestAdminPasswordReset = async (email: string) => {
  if (!shouldUseSupabaseAdminAuth()) {
    throw new Error('Supabase is not configured.');
  }

  const response = await fetch(`${supabaseConfig.url}/auth/v1/recover`, {
    method: 'POST',
    headers: {
      apikey: supabaseConfig.anonKey,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ email: email.trim() }),
  });

  if (!response.ok) {
    throw new Error('No se pudo enviar la recuperacion.');
  }
};

export const signOutAdmin = async () => {
  await clearSupabaseSession();
  await clearStoredLocalAdminSession();
};
