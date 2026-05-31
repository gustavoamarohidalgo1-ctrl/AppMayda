import { createContext, useContext, type ReactNode } from 'react';

import type { AdminTab } from '@appmayda/shared/admin';

export type AdminDomainKey =
  | 'backup'
  | 'customers'
  | 'finance'
  | 'ops'
  | 'orders'
  | 'products'
  | 'reports'
  | 'sync'
  | 'team';

export type AdminDomainStores = {
  backup: {
    backupCount: number;
  };
  customers: {
    insightCount: number;
    profileCount: number;
    visibleCount: number;
  };
  finance: {
    cashClosureCount: number;
    expenseCount: number;
    hasOpenShift: boolean;
    purchaseCount: number;
  };
  ops: {
    activeTab: AdminTab;
    alertCount: number;
    notificationCount: number;
    realtimeStatus: string;
  };
  orders: {
    activeCount: number;
    delayedCount: number;
    filteredCount: number;
    totalCount: number;
    visibleCount: number;
  };
  products: {
    criticalStockCount: number;
    filteredCount: number;
    lowStockCount: number;
    totalCount: number;
    visibleCount: number;
  };
  reports: {
    appErrorCount: number;
    auditEventCount: number;
    snapshotCount: number;
  };
  sync: {
    eventCount: number;
    failedOrConflictCount: number;
    outboxCount: number;
  };
  team: {
    permissionOverrideCount: number;
    presenceCount: number;
    visibleMemberCount: number;
  };
};

const AdminDomainStoresContext = createContext<AdminDomainStores | null>(null);

const tabDomains: Record<AdminTab, AdminDomainKey[]> = {
  backup: ['backup', 'orders', 'products', 'finance', 'customers'],
  customers: ['customers', 'orders'],
  dashboard: ['ops', 'orders', 'products', 'finance', 'sync', 'team', 'customers', 'reports', 'backup'],
  finance: ['finance', 'orders', 'sync'],
  orders: ['orders', 'sync', 'finance'],
  pos: ['orders', 'products', 'finance', 'sync'],
  products: ['products', 'orders', 'sync'],
  promotions: ['products', 'customers', 'reports'],
  purchases: ['products', 'finance', 'reports'],
  reports: ['reports', 'orders', 'products', 'finance', 'customers', 'sync'],
  team: ['team', 'ops'],
};

export const getAdminDomainsForTab = (tab: AdminTab) => tabDomains[tab];

export const shouldRefreshAdminDomainForTab = (domain: AdminDomainKey, tab: AdminTab) =>
  getAdminDomainsForTab(tab).includes(domain);

export function AdminDomainStoresProvider({
  children,
  value,
}: {
  children: ReactNode;
  value: AdminDomainStores;
}) {
  return (
    <AdminDomainStoresContext.Provider value={value}>
      {children}
    </AdminDomainStoresContext.Provider>
  );
}

export function useAdminDomainStores() {
  const context = useContext(AdminDomainStoresContext);

  if (!context) {
    throw new Error('useAdminDomainStores must be used inside AdminDomainStoresProvider.');
  }

  return context;
}
