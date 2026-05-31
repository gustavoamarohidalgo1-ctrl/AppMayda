import { ScrollView, StyleSheet, Text, View } from 'react-native';

import { AppBadge, AppPanel, type AppBadgeTone, type AppPanelVariant } from '@appmayda/shared/components/ui';
import type { AdminObservabilityState, AdminOfflineModeState } from '../../shell/AdminDataProvider';

type AdminObservabilityStripProps = {
  offlineMode: AdminOfflineModeState;
  observability: AdminObservabilityState;
};

const panelVariantByTone: Record<AppBadgeTone, AppPanelVariant> = {
  blue: 'muted',
  green: 'surface',
  neutral: 'muted',
  red: 'danger',
  yellow: 'warning',
};

export function AdminObservabilityStrip({ offlineMode, observability }: AdminObservabilityStripProps) {
  const shouldShowOfflineBanner =
    offlineMode.isOffline ||
    !offlineMode.isRemoteMode ||
    offlineMode.pendingActionCount > 0 ||
    offlineMode.riskyActionsBlocked;

  return (
    <View testID="admin-observability-strip" style={styles.wrapper}>
      {shouldShowOfflineBanner ? (
        <View style={[styles.offlineBanner, offlineMode.riskyActionsBlocked && styles.offlineBannerDanger]}>
          <View style={styles.offlineCopy}>
            <Text style={styles.offlineTitle}>
              {offlineMode.isRemoteMode && !offlineMode.isOffline ? 'Remoto con pendientes' : 'Modo local/offline'}
            </Text>
            <Text style={styles.offlineText}>{offlineMode.detail}</Text>
          </View>
          <AppBadge
            label={`${offlineMode.pendingActionCount} pendientes`}
            tone={offlineMode.pendingActionCount > 0 || offlineMode.riskyActionsBlocked ? 'yellow' : 'blue'}
          />
        </View>
      ) : null}

      <AppPanel variant={panelVariantByTone[observability.summaryTone]} style={styles.panel}>
        <View style={styles.header}>
          <View style={styles.headerCopy}>
            <Text style={styles.kicker}>Produccion</Text>
            <Text numberOfLines={1} style={styles.title}>
              Estado operativo
            </Text>
          </View>
          <AppBadge label={observability.summaryLabel} tone={observability.summaryTone} />
        </View>

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.metrics}
        >
          {observability.items.map((item) => (
            <View key={item.id} style={styles.metric}>
              <View style={styles.metricHeader}>
                <Text numberOfLines={1} style={styles.metricLabel}>
                  {item.label}
                </Text>
                <AppBadge label=" " tone={item.tone} style={styles.dotBadge} textStyle={styles.dotBadgeText} />
              </View>
              <Text numberOfLines={1} style={styles.metricValue}>
                {item.value}
              </Text>
              {item.detail ? (
                <Text numberOfLines={1} style={styles.metricDetail}>
                  {item.detail}
                </Text>
              ) : null}
            </View>
          ))}
        </ScrollView>
      </AppPanel>
    </View>
  );
}

const styles = StyleSheet.create({
  dotBadge: {
    height: 9,
    paddingHorizontal: 0,
    paddingVertical: 0,
    width: 9,
  },
  dotBadgeText: {
    fontSize: 0,
  },
  header: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 10,
    justifyContent: 'space-between',
  },
  offlineBanner: {
    alignItems: 'center',
    backgroundColor: '#fefce8',
    borderColor: '#fde68a',
    borderRadius: 8,
    borderWidth: 1,
    flexDirection: 'row',
    gap: 10,
    justifyContent: 'space-between',
    marginBottom: 8,
    padding: 10,
  },
  offlineBannerDanger: {
    backgroundColor: '#fff7ed',
    borderColor: '#fed7aa',
  },
  offlineCopy: {
    flex: 1,
    gap: 3,
    minWidth: 0,
  },
  offlineText: {
    color: '#475569',
    fontSize: 11,
    fontWeight: '800',
    lineHeight: 16,
  },
  offlineTitle: {
    color: '#0f172a',
    fontSize: 12,
    fontWeight: '900',
  },
  headerCopy: {
    flex: 1,
    minWidth: 0,
  },
  kicker: {
    color: '#2563eb',
    fontSize: 10,
    fontWeight: '900',
    textTransform: 'uppercase',
  },
  metric: {
    backgroundColor: '#ffffff',
    borderColor: '#dbe4ee',
    borderRadius: 8,
    borderWidth: 1,
    gap: 4,
    minHeight: 82,
    paddingHorizontal: 11,
    paddingVertical: 10,
    width: 148,
  },
  metricDetail: {
    color: '#64748b',
    fontSize: 10,
    fontWeight: '800',
  },
  metricHeader: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 7,
    justifyContent: 'space-between',
  },
  metricLabel: {
    color: '#64748b',
    flex: 1,
    fontSize: 10,
    fontWeight: '900',
    textTransform: 'uppercase',
  },
  metrics: {
    gap: 8,
    paddingRight: 2,
  },
  metricValue: {
    color: '#0f172a',
    fontSize: 14,
    fontWeight: '900',
  },
  panel: {
    gap: 9,
    padding: 12,
  },
  title: {
    color: '#0f172a',
    fontSize: 15,
    fontWeight: '900',
    marginTop: 1,
  },
  wrapper: {
    backgroundColor: '#f7f9fc',
    borderBottomColor: '#e2e8f0',
    borderBottomWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
});
