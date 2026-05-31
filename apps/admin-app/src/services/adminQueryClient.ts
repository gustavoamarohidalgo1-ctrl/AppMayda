import type { AdminDomainKey } from '../stores/AdminDomainStores';

type AdminQueryKey = readonly unknown[];

type AdminQueryEntry<T = unknown> = {
  data?: T;
  domain: AdminDomainKey;
  inFlight?: Promise<T>;
  staleAt: number;
  updatedAt?: number;
};

type FetchAdminQueryOptions<T> = {
  domain: AdminDomainKey;
  force?: boolean;
  key: AdminQueryKey;
  queryFn: () => Promise<T>;
  staleMs?: number;
};

const DEFAULT_STALE_MS = 15 * 1000;

const stableSerialize = (value: unknown): string => {
  if (Array.isArray(value)) {
    return `[${value.map(stableSerialize).join(',')}]`;
  }

  if (value && typeof value === 'object') {
    return `{${Object.entries(value as Record<string, unknown>)
      .sort(([firstKey], [secondKey]) => firstKey.localeCompare(secondKey))
      .map(([key, entryValue]) => `${JSON.stringify(key)}:${stableSerialize(entryValue)}`)
      .join(',')}}`;
  }

  return JSON.stringify(value);
};

const hashQueryKey = (key: AdminQueryKey) => stableSerialize(key);

class AdminQueryClient {
  private entries = new Map<string, AdminQueryEntry>();

  clear() {
    this.entries.clear();
  }

  fetchQuery<T>({
    domain,
    force = false,
    key,
    queryFn,
    staleMs = DEFAULT_STALE_MS,
  }: FetchAdminQueryOptions<T>) {
    const hash = hashQueryKey(key);
    const now = Date.now();
    const currentEntry = this.entries.get(hash) as AdminQueryEntry<T> | undefined;

    if (!force && currentEntry?.data !== undefined && currentEntry.staleAt > now) {
      return Promise.resolve(currentEntry.data);
    }

    if (!force && currentEntry?.inFlight) {
      return currentEntry.inFlight;
    }

    const request = queryFn()
      .then((data) => {
        this.entries.set(hash, {
          data,
          domain,
          staleAt: Date.now() + staleMs,
          updatedAt: Date.now(),
        });

        return data;
      })
      .catch((error: unknown) => {
        const latestEntry = this.entries.get(hash);

        if (latestEntry?.inFlight) {
          this.entries.set(hash, {
            ...latestEntry,
            inFlight: undefined,
            staleAt: 0,
          });
        }

        throw error;
      });

    this.entries.set(hash, {
      ...currentEntry,
      domain,
      inFlight: request,
      staleAt: currentEntry?.staleAt ?? 0,
    });

    return request;
  }

  getQueryData<T>(key: AdminQueryKey) {
    return this.entries.get(hashQueryKey(key))?.data as T | undefined;
  }

  isFresh(key: AdminQueryKey) {
    const entry = this.entries.get(hashQueryKey(key));

    return Boolean(entry?.data !== undefined && entry.staleAt > Date.now());
  }

  invalidateDomain(domain: AdminDomainKey) {
    this.entries.forEach((entry, key) => {
      if (entry.domain === domain) {
        this.entries.set(key, { ...entry, staleAt: 0 });
      }
    });
  }

  invalidateQuery(key: AdminQueryKey) {
    const hash = hashQueryKey(key);
    const entry = this.entries.get(hash);

    if (entry) {
      this.entries.set(hash, { ...entry, staleAt: 0 });
    }
  }

  setQueryData<T>({
    data,
    domain,
    key,
    staleMs = DEFAULT_STALE_MS,
  }: {
    data: T;
    domain: AdminDomainKey;
    key: AdminQueryKey;
    staleMs?: number;
  }) {
    this.entries.set(hashQueryKey(key), {
      data,
      domain,
      staleAt: Date.now() + staleMs,
      updatedAt: Date.now(),
    });
  }
}

export const adminQueryClient = new AdminQueryClient();

export const getAdminQueryDomainStaleMs = (domain: AdminDomainKey) => {
  const staleMsByDomain: Record<AdminDomainKey, number> = {
    backup: 5 * 60 * 1000,
    customers: 60 * 1000,
    finance: 45 * 1000,
    ops: 30 * 1000,
    orders: 15 * 1000,
    products: 60 * 1000,
    reports: 5 * 60 * 1000,
    sync: 10 * 1000,
    team: 30 * 1000,
  };

  return staleMsByDomain[domain];
};
