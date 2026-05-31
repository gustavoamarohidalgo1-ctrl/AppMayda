import AsyncStorage from '@react-native-async-storage/async-storage';
import * as SecureStore from 'expo-secure-store';

import { appConfig } from '../config/appConfig';

export type SupabaseRequestOptions = {
  body?: unknown;
  headers?: Record<string, string>;
  method?: 'DELETE' | 'GET' | 'PATCH' | 'POST';
};

export type SupabaseFetchResponse<T> = {
  data: T;
  headers: Headers;
  status: number;
};

type SupabaseAuthRefreshResponse = {
  access_token: string;
  expires_in?: number;
  refresh_token?: string;
  user?: {
    email?: string;
  };
};

export type SupabaseSession = {
  accessToken: string;
  email: string;
  expiresAt?: number;
  refreshToken?: string;
};

const SUPABASE_SESSION_KEY = '@appmayda/supabase-session';
const SUPABASE_CLIENT_ID_KEY = '@appmayda/supabase-client-id';
const SESSION_REFRESH_WINDOW_SECONDS = 60;

export const supabaseConfig = appConfig.supabase;

export const isSupabaseConfigured = () => supabaseConfig.isConfigured;

const canUseSecureStore = async () => {
  try {
    return await SecureStore.isAvailableAsync();
  } catch {
    return false;
  }
};

const getSessionStorageItem = async () => {
  if (await canUseSecureStore()) {
    const secureSession = await SecureStore.getItemAsync(SUPABASE_SESSION_KEY);

    if (secureSession) {
      return secureSession;
    }

    const legacySession = await AsyncStorage.getItem(SUPABASE_SESSION_KEY);

    if (legacySession) {
      await SecureStore.setItemAsync(SUPABASE_SESSION_KEY, legacySession).catch(() => undefined);
      await AsyncStorage.removeItem(SUPABASE_SESSION_KEY).catch(() => undefined);
      return legacySession;
    }

    return null;
  }

  return AsyncStorage.getItem(SUPABASE_SESSION_KEY);
};

const setSessionStorageItem = async (value: string) => {
  if (await canUseSecureStore()) {
    await SecureStore.setItemAsync(SUPABASE_SESSION_KEY, value);
    await AsyncStorage.removeItem(SUPABASE_SESSION_KEY).catch(() => undefined);
    return;
  }

  await AsyncStorage.setItem(SUPABASE_SESSION_KEY, value);
};

const removeSessionStorageItem = async () => {
  if (await canUseSecureStore()) {
    await SecureStore.deleteItemAsync(SUPABASE_SESSION_KEY);
  }

  await AsyncStorage.removeItem(SUPABASE_SESSION_KEY);
};

const createSupabaseClientId = () =>
  `mayda-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;

export const loadSupabaseClientId = async () => {
  try {
    const storedClientId = await AsyncStorage.getItem(SUPABASE_CLIENT_ID_KEY);

    if (storedClientId) {
      return storedClientId;
    }

    const nextClientId = createSupabaseClientId();
    await AsyncStorage.setItem(SUPABASE_CLIENT_ID_KEY, nextClientId);
    return nextClientId;
  } catch {
    return 'mayda-unknown-client';
  }
};

export const saveSupabaseSession = async (session: SupabaseSession) => {
  await setSessionStorageItem(JSON.stringify(session));
};

const parseStoredSession = async (storedSession: string) => {
  try {
    const session = JSON.parse(storedSession) as Partial<SupabaseSession>;

    if (!session.accessToken || !session.email) {
      await removeSessionStorageItem();
      return null;
    }

    return session as SupabaseSession;
  } catch {
    await removeSessionStorageItem();
    return null;
  }
};

const refreshSupabaseSession = async (session: SupabaseSession) => {
  if (!session.refreshToken || !isSupabaseConfigured()) {
    await removeSessionStorageItem();
    return null;
  }

  try {
    const response = await fetch(`${supabaseConfig.url}/auth/v1/token?grant_type=refresh_token`, {
      method: 'POST',
      headers: {
        apikey: supabaseConfig.anonKey,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ refresh_token: session.refreshToken }),
    });

    if (!response.ok) {
      await removeSessionStorageItem();
      return null;
    }

    const authResponse = (await response.json()) as SupabaseAuthRefreshResponse;
    const expiresAt = authResponse.expires_in
      ? Math.floor(Date.now() / 1000) + authResponse.expires_in
      : session.expiresAt;
    const nextSession: SupabaseSession = {
      accessToken: authResponse.access_token,
      email: authResponse.user?.email ?? session.email,
      expiresAt,
      refreshToken: authResponse.refresh_token ?? session.refreshToken,
    };

    await saveSupabaseSession(nextSession);
    return nextSession;
  } catch {
    await removeSessionStorageItem();
    return null;
  }
};

export const loadSupabaseSession = async () => {
  const storedSession = await getSessionStorageItem();

  if (!storedSession) {
    return null;
  }

  const session = await parseStoredSession(storedSession);

  if (!session) {
    return null;
  }

  if (session.expiresAt && session.expiresAt <= Math.floor(Date.now() / 1000) + SESSION_REFRESH_WINDOW_SECONDS) {
    return refreshSupabaseSession(session);
  }

  return session;
};

export const clearSupabaseSession = async () => {
  await removeSessionStorageItem();
};

const executeSupabaseRequest = async (
  path: string,
  options: SupabaseRequestOptions,
  authorizationToken: string,
) => {
  const clientId = await loadSupabaseClientId();

  return fetch(`${supabaseConfig.url}/rest/v1/${path}`, {
    method: options.method ?? 'GET',
    headers: {
      apikey: supabaseConfig.anonKey,
      Authorization: `Bearer ${authorizationToken}`,
      'Content-Type': 'application/json',
      'X-AppMayda-Client-Id': clientId,
      ...options.headers,
    },
    body: options.body ? JSON.stringify(options.body) : undefined,
  });
};

export const supabaseFetchWithResponse = async <T>(
  path: string,
  options: SupabaseRequestOptions = {},
): Promise<SupabaseFetchResponse<T>> => {
  if (!isSupabaseConfigured()) {
    throw new Error('Supabase is not configured.');
  }

  const session = await loadSupabaseSession();
  const authorizationToken = session?.accessToken ?? supabaseConfig.anonKey;

  let response = await executeSupabaseRequest(path, options, authorizationToken);

  if (response.status === 401 && session?.refreshToken) {
    const refreshedSession = await refreshSupabaseSession(session);

    if (refreshedSession) {
      response = await executeSupabaseRequest(path, options, refreshedSession.accessToken);
    }
  }

  if (!response.ok) {
    const detail = await response.text();
    throw new Error(
      detail ? `${detail} (status ${response.status})` : `Supabase request failed with ${response.status}.`,
    );
  }

  const text = await response.text();

  return {
    data: text ? JSON.parse(text) as T : undefined as T,
    headers: response.headers,
    status: response.status,
  };
};

export const supabaseFetch = async <T>(path: string, options: SupabaseRequestOptions = {}) => {
  const response = await supabaseFetchWithResponse<T>(path, options);

  return response.data;
};
