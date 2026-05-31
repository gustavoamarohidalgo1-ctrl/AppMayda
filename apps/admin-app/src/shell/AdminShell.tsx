import type { ReactNode } from 'react';
import { Pressable, SafeAreaView, ScrollView, Text, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { Building2, Store } from 'lucide-react-native';

import { roleLabels, type AdminTab } from '@appmayda/shared/admin';
import { AdminObservabilityStrip } from '../components/common/AdminObservabilityStrip';
import { styles } from '../styles/adminStyles';
import { useAdminDataView } from './AdminDataProvider';
import { AdminModuleRouter, AdminTabBar } from './AdminModuleRouter';
import { useAdminSessionView } from './AdminSessionProvider';

type AdminModuleRenderers = Record<AdminTab, () => ReactNode>;

export function AdminShell({
  children,
  markActivity,
  renderers,
}: {
  children?: ReactNode;
  markActivity: () => void;
  renderers: AdminModuleRenderers;
}) {
  const {
    activeTab,
    canUseGlobalStoreScope,
    effectiveStoreId,
    isLoading,
    isGlobalStoreScope,
    observability,
    offlineMode,
    selectedStoreId,
    setActiveTab,
    setSelectedStoreId,
    storeOptions,
  } = useAdminDataView();
  const {
    adminRole,
    adminSession,
    canAccessTab,
    inactivityLabel,
    isSessionExpired,
    onLogout,
    sessionExpiryLabel,
  } = useAdminSessionView();
  const activeStoreLabel = isGlobalStoreScope
    ? 'Vista global'
    : storeOptions.find((store) => store.id === selectedStoreId)?.label ?? effectiveStoreId;
  const topSubtitle = isLoading
    ? 'Cargando...'
    : adminSession?.mode === 'supabase'
      ? `${roleLabels[adminRole]}: ${adminSession.email}`
      : `Panel local - ${roleLabels[adminRole]}`;

  return (
    <SafeAreaView style={styles.safeArea} onTouchStart={markActivity}>
      <StatusBar style="dark" />
      <View style={styles.appShell}>
        <View style={styles.topBar}>
          <View style={styles.logoMark}>
            <Store color="#ffffff" size={21} strokeWidth={2.4} />
          </View>
          <View style={styles.topCopy}>
            <Text style={styles.topTitle}>Mayda Admin</Text>
            <Text numberOfLines={1} style={styles.topSubtitle}>
              {topSubtitle}
            </Text>
            <Text numberOfLines={1} style={[styles.sessionExpiryText, isSessionExpired && styles.sessionExpiryTextDanger]}>
              {sessionExpiryLabel} · {inactivityLabel}
            </Text>
          </View>
          <Pressable style={styles.logoutButton} onPress={onLogout}>
            <Text style={styles.logoutText}>Salir</Text>
          </Pressable>
        </View>

        <View style={styles.storeScopeBar}>
          <View style={styles.storeScopeLabel}>
            <Building2 color="#0f766e" size={16} strokeWidth={2.5} />
            <View style={styles.storeScopeCopy}>
              <Text style={styles.storeScopeTitle}>Sucursal</Text>
              <Text numberOfLines={1} style={styles.storeScopeMeta}>
                {activeStoreLabel}
              </Text>
            </View>
          </View>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.storeScopeOptions}
          >
            {storeOptions.map((store) => {
              const isActive = selectedStoreId === store.id;

              return (
                <Pressable
                  key={store.id}
                  disabled={!canUseGlobalStoreScope && !isActive}
                  style={[
                    styles.storeScopeOption,
                    isActive && styles.storeScopeOptionActive,
                    !canUseGlobalStoreScope && !isActive && styles.storeScopeOptionDisabled,
                  ]}
                  onPress={() => setSelectedStoreId(store.id)}
                >
                  <Text
                    numberOfLines={1}
                    style={[styles.storeScopeOptionText, isActive && styles.storeScopeOptionTextActive]}
                  >
                    {store.label}
                  </Text>
                  <Text
                    numberOfLines={1}
                    style={[styles.storeScopeOptionMeta, isActive && styles.storeScopeOptionMetaActive]}
                  >
                    {store.meta}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>
        </View>

        <AdminObservabilityStrip offlineMode={offlineMode} observability={observability} />

        <View style={styles.content}>
          <AdminModuleRouter
            activeTab={activeTab}
            isLoading={isLoading}
            renderers={renderers}
          />
        </View>

        <AdminTabBar
          activeTab={activeTab}
          canAccessTab={canAccessTab}
          onSelectTab={setActiveTab}
        />
      </View>
      {children}
    </SafeAreaView>
  );
}
