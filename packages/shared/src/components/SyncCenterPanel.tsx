import { AlertCircle, CheckCircle2, Clock3, RefreshCw, WifiOff } from 'lucide-react-native';
import { StyleSheet, Text, View } from 'react-native';

import { colors } from '../theme/colors';
import {
  calculateOrderSyncSummary,
  type SyncEvent,
  type SyncTrackableOrder,
} from '../utils/syncCenter';
import { Badge, Button, Card, EmptyState, SectionHeader, StatTile } from './ui';

const syncStatusLabels = {
  failed: 'Fallidos',
  local: 'Locales',
  queued: 'En cola',
  synced: 'Sincronizados',
  syncing: 'Sincronizando',
};

const eventTone = {
  error: 'red',
  info: 'blue',
  success: 'green',
  warning: 'yellow',
} as const;

const eventLabels = {
  error: 'Error',
  info: 'Info',
  success: 'Listo',
  warning: 'Aviso',
};

const formatSyncDate = (value?: string) => {
  if (!value) {
    return 'Sin fecha';
  }

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return 'Fecha no disponible';
  }

  return date.toLocaleString('es-PE', {
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    month: 'short',
  });
};

export function SyncCenterPanel({
  events,
  isRetrying,
  onRetry,
  orders,
  subtitle = 'Pedidos locales, en cola y sincronizados',
  title = 'Centro de sincronizacion',
}: {
  events: SyncEvent[];
  isRetrying: boolean;
  onRetry: () => void;
  orders: SyncTrackableOrder[];
  subtitle?: string;
  title?: string;
}) {
  const summary = calculateOrderSyncSummary(orders);
  const attentionOrders = orders.filter((order) =>
    order.syncStatus === 'queued' || order.syncStatus === 'syncing' || order.syncStatus === 'failed',
  );
  const latestEvents = events.slice(0, 5);

  return (
    <View style={styles.syncCenter}>
      <SectionHeader
        title={title}
        caption={subtitle}
        action={<Badge label={summary.healthLabel} tone={summary.healthTone} />}
      />

      <View style={styles.statGrid}>
        <StatTile
          icon={<Clock3 color={colors.warning} size={16} strokeWidth={2.6} />}
          label={syncStatusLabels.queued}
          value={String(summary.counts.queued)}
        />
        <StatTile
          icon={<RefreshCw color={colors.secondary} size={16} strokeWidth={2.6} />}
          label={syncStatusLabels.syncing}
          value={String(summary.counts.syncing)}
        />
        <StatTile
          icon={<AlertCircle color={colors.danger} size={16} strokeWidth={2.6} />}
          label={syncStatusLabels.failed}
          value={String(summary.counts.failed)}
        />
        <StatTile
          icon={<CheckCircle2 color={colors.primary} size={16} strokeWidth={2.6} />}
          label={syncStatusLabels.synced}
          value={String(summary.counts.synced)}
        />
      </View>

      <Button
        icon={<RefreshCw color="#ffffff" size={16} strokeWidth={2.6} />}
        label={isRetrying ? 'Reintentando...' : 'Reintentar ahora'}
        disabled={isRetrying}
        onPress={onRetry}
      />

      {attentionOrders.length > 0 ? (
        <Card>
          <Text style={styles.cardTitle}>Pedidos que necesitan atencion</Text>
          <View style={styles.syncOrderList}>
            {attentionOrders.slice(0, 5).map((order) => (
              <View key={`sync-order-${order.id}`} style={styles.syncOrderLine}>
                <View style={styles.syncOrderIcon}>
                  {order.syncStatus === 'failed' ? (
                    <AlertCircle color={colors.danger} size={15} strokeWidth={2.6} />
                  ) : (
                    <WifiOff color={colors.warning} size={15} strokeWidth={2.6} />
                  )}
                </View>
                <View style={styles.syncOrderCopy}>
                  <Text numberOfLines={1} style={styles.syncOrderId}>{order.id}</Text>
                  <Text numberOfLines={2} style={styles.syncOrderText}>
                    {order.syncError ?? `${syncStatusLabels[order.syncStatus ?? 'synced']} desde ${formatSyncDate(order.lastSyncAttemptAt ?? order.createdAt)}`}
                  </Text>
                </View>
                <Badge
                  label={syncStatusLabels[order.syncStatus ?? 'synced']}
                  tone={order.syncStatus === 'failed' ? 'red' : 'yellow'}
                />
              </View>
            ))}
          </View>
        </Card>
      ) : (
        <Card>
          <EmptyState
            icon={<CheckCircle2 color={colors.primary} size={24} strokeWidth={2.6} />}
            title="Sin pendientes de sincronizacion"
            text={summary.total > 0 ? 'Los pedidos guardados estan listos para operar.' : 'Aun no hay pedidos para sincronizar.'}
          />
        </Card>
      )}

      <Card>
        <View style={styles.historyHeader}>
          <Text style={styles.cardTitle}>Historial reciente</Text>
          <Text style={styles.historyMeta}>
            {latestEvents.length > 0 ? `${latestEvents.length} eventos` : 'Sin eventos'}
          </Text>
        </View>

        {latestEvents.length > 0 ? (
          <View style={styles.eventList}>
            {latestEvents.map((event) => (
              <View key={event.id} style={styles.eventLine}>
                <Badge label={eventLabels[event.level]} tone={eventTone[event.level]} />
                <View style={styles.eventCopy}>
                  <Text style={styles.eventMessage}>{event.message}</Text>
                  {event.detail ? <Text style={styles.eventDetail}>{event.detail}</Text> : null}
                  <Text style={styles.eventDate}>{formatSyncDate(event.createdAt)}</Text>
                </View>
              </View>
            ))}
          </View>
        ) : (
          <Text style={styles.emptyHistoryText}>Sin errores recientes registrados.</Text>
        )}
      </Card>
    </View>
  );
}

const styles = StyleSheet.create({
  cardTitle: {
    color: colors.ink,
    fontSize: 14,
    fontWeight: '900',
  },
  emptyHistoryText: {
    color: colors.muted,
    fontSize: 13,
    fontWeight: '700',
    lineHeight: 19,
    marginTop: 10,
  },
  eventCopy: {
    flex: 1,
  },
  eventDate: {
    color: colors.muted,
    fontSize: 11,
    fontWeight: '800',
    marginTop: 4,
  },
  eventDetail: {
    color: colors.muted,
    fontSize: 12,
    fontWeight: '700',
    lineHeight: 17,
    marginTop: 3,
  },
  eventLine: {
    alignItems: 'flex-start',
    flexDirection: 'row',
    gap: 10,
  },
  eventList: {
    gap: 12,
    marginTop: 12,
  },
  eventMessage: {
    color: colors.ink,
    fontSize: 13,
    fontWeight: '900',
    lineHeight: 18,
  },
  historyHeader: {
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  historyMeta: {
    color: colors.muted,
    fontSize: 12,
    fontWeight: '900',
  },
  statGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  syncCenter: {
    gap: 12,
    marginBottom: 16,
  },
  syncOrderCopy: {
    flex: 1,
  },
  syncOrderIcon: {
    alignItems: 'center',
    backgroundColor: colors.surfaceWarm,
    borderRadius: 8,
    height: 32,
    justifyContent: 'center',
    width: 32,
  },
  syncOrderId: {
    color: colors.ink,
    fontSize: 13,
    fontWeight: '900',
  },
  syncOrderLine: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 10,
  },
  syncOrderList: {
    gap: 12,
    marginTop: 12,
  },
  syncOrderText: {
    color: colors.muted,
    fontSize: 12,
    fontWeight: '700',
    lineHeight: 17,
    marginTop: 2,
  },
});
