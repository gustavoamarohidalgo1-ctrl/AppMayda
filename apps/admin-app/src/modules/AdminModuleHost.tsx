import type { ReactNode } from 'react';

import type { AdminTab } from '@appmayda/shared/admin';

type AdminModuleRenderers = Record<AdminTab, () => ReactNode>;

export function AdminModuleHost({
  activeTab,
  isLoading,
  loading,
  renderers,
}: {
  activeTab: AdminTab;
  isLoading: boolean;
  loading: ReactNode;
  renderers: AdminModuleRenderers;
}) {
  if (isLoading) {
    return <>{loading}</>;
  }

  return <>{renderers[activeTab]()}</>;
}
