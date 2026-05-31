import { createContext, useContext, type Dispatch, type ReactNode, type SetStateAction } from 'react';

import type { AdminTab } from '@appmayda/shared/admin';
import type { AppBadgeTone } from '@appmayda/shared/components/ui';

export type AdminStoreScopeOption = {
  id: string;
  label: string;
  meta: string;
};

export type AdminObservabilityItem = {
  detail?: string;
  id: string;
  label: string;
  tone: AppBadgeTone;
  value: string;
};

export type AdminObservabilityState = {
  items: AdminObservabilityItem[];
  summaryLabel: string;
  summaryTone: AppBadgeTone;
};

export type AdminOfflineModeState = {
  detail: string;
  isOffline: boolean;
  isRemoteMode: boolean;
  pendingActionCount: number;
  riskyActionsBlocked: boolean;
  syncIssueCount: number;
};

export type AdminDataViewState = {
  activeTab: AdminTab;
  canUseGlobalStoreScope: boolean;
  effectiveStoreId: string;
  isLoading: boolean;
  isGlobalStoreScope: boolean;
  observability: AdminObservabilityState;
  offlineMode: AdminOfflineModeState;
  orderCount: number;
  outboxCount: number;
  productCount: number;
  selectedStoreId: string;
  setActiveTab: Dispatch<SetStateAction<AdminTab>>;
  setSelectedStoreId: Dispatch<SetStateAction<string>>;
  storeOptions: AdminStoreScopeOption[];
};

const AdminDataContext = createContext<AdminDataViewState | null>(null);

export function AdminDataProvider({
  children,
  value,
}: {
  children: ReactNode;
  value: AdminDataViewState;
}) {
  return (
    <AdminDataContext.Provider value={value}>
      {children}
    </AdminDataContext.Provider>
  );
}

export function useAdminDataView() {
  const context = useContext(AdminDataContext);

  if (!context) {
    throw new Error('useAdminDataView must be used inside AdminDataProvider.');
  }

  return context;
}
