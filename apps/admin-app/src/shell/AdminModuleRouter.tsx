import type { Dispatch, ReactNode, SetStateAction } from 'react';
import { ScrollView } from 'react-native';
import {
  BarChart3,
  LayoutDashboard,
  MessageCircle,
  Package,
  PackageCheck,
  ScanBarcode,
  Receipt,
  ReceiptText,
  ShoppingBag,
  Tag,
  Users,
} from 'lucide-react-native';

import {
  type AdminTab,
} from '@appmayda/shared/admin';
import { AdminLoadingState, AdminTabButton } from '../components/common/AdminCommon';
import { styles } from '../styles/adminStyles';

type AdminModuleRenderers = Record<AdminTab, () => ReactNode>;

type AdminModuleRouterProps = {
  activeTab: AdminTab;
  isLoading: boolean;
  loading?: ReactNode;
  renderers: AdminModuleRenderers;
};

type AdminTabBarProps = {
  activeTab: AdminTab;
  canAccessTab: (tab: AdminTab) => boolean;
  onSelectTab: Dispatch<SetStateAction<AdminTab>>;
};

const tabIconColor = (active: boolean) => active ? '#ffffff' : '#64748b';

export function AdminModuleRouter({
  activeTab,
  isLoading,
  loading = <AdminLoadingState />,
  renderers,
}: AdminModuleRouterProps) {
  if (isLoading) {
    return <>{loading}</>;
  }

  return <>{renderers[activeTab]()}</>;
}

export function AdminTabBar({
  activeTab,
  canAccessTab,
  onSelectTab,
}: AdminTabBarProps) {
  const renderTab = ({
    icon,
    label,
    tab,
  }: {
    icon: (active: boolean) => ReactNode;
    label: string;
    tab: AdminTab;
  }) => (
    <AdminTabButton
      active={activeTab === tab}
      icon={icon(activeTab === tab)}
      label={label}
      testID={`admin-tab-${tab}`}
      onPress={() => onSelectTab(tab)}
    />
  );

  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      style={styles.tabBarScroller}
      contentContainerStyle={styles.tabBar}
    >
      {renderTab({
        icon: (active) => <LayoutDashboard color={tabIconColor(active)} size={17} />,
        label: 'Inicio',
        tab: 'dashboard',
      })}
      {canAccessTab('pos') ? renderTab({
        icon: (active) => <ScanBarcode color={tabIconColor(active)} size={17} />,
        label: 'POS',
        tab: 'pos',
      }) : null}
      {canAccessTab('products') ? renderTab({
        icon: (active) => <Package color={tabIconColor(active)} size={17} />,
        label: 'Productos',
        tab: 'products',
      }) : null}
      {canAccessTab('purchases') ? renderTab({
        icon: (active) => <PackageCheck color={tabIconColor(active)} size={17} />,
        label: 'Compras',
        tab: 'purchases',
      }) : null}
      {canAccessTab('orders') ? renderTab({
        icon: (active) => <ShoppingBag color={tabIconColor(active)} size={17} />,
        label: 'Pedidos',
        tab: 'orders',
      }) : null}
      {canAccessTab('customers') ? renderTab({
        icon: (active) => <MessageCircle color={tabIconColor(active)} size={17} />,
        label: 'Clientes',
        tab: 'customers',
      }) : null}
      {canAccessTab('promotions') ? renderTab({
        icon: (active) => <Tag color={tabIconColor(active)} size={17} />,
        label: 'Promos',
        tab: 'promotions',
      }) : null}
      {canAccessTab('reports') ? renderTab({
        icon: (active) => <BarChart3 color={tabIconColor(active)} size={17} />,
        label: 'Reportes',
        tab: 'reports',
      }) : null}
      {canAccessTab('finance') ? renderTab({
        icon: (active) => <Receipt color={tabIconColor(active)} size={17} />,
        label: 'Finanzas',
        tab: 'finance',
      }) : null}
      {canAccessTab('backup') ? renderTab({
        icon: (active) => <ReceiptText color={tabIconColor(active)} size={17} />,
        label: 'Respaldo',
        tab: 'backup',
      }) : null}
      {canAccessTab('team') ? renderTab({
        icon: (active) => <Users color={tabIconColor(active)} size={17} />,
        label: 'Equipo',
        tab: 'team',
      }) : null}
    </ScrollView>
  );
}
