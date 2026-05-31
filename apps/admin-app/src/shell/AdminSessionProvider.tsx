import { createContext, useContext, type ReactNode } from 'react';

import type { AdminRole, AdminSession, AdminTab } from '@appmayda/shared/admin';

type AdminSessionViewState = {
  adminRole: AdminRole;
  adminSession: AdminSession | null;
  canAccessTab: (tab: AdminTab) => boolean;
  inactivityLabel: string;
  isLoading: boolean;
  isSessionExpired: boolean;
  onLogout: () => void;
  sessionExpiryLabel: string;
};

const AdminSessionContext = createContext<AdminSessionViewState | null>(null);

export function AdminSessionProvider({
  children,
  value,
}: {
  children: ReactNode;
  value: AdminSessionViewState;
}) {
  return (
    <AdminSessionContext.Provider value={value}>
      {children}
    </AdminSessionContext.Provider>
  );
}

export function useAdminSessionView() {
  const context = useContext(AdminSessionContext);

  if (!context) {
    throw new Error('useAdminSessionView must be used inside AdminSessionProvider.');
  }

  return context;
}
