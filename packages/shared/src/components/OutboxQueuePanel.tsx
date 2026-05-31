import { AlertCircle, CheckCircle2, Clock3, RefreshCw, Trash2, WifiOff } from 'lucide-react-native';
import { StyleSheet, Text, View } from 'react-native';

import { colors } from '../theme/colors';
import {
  getOutboxActionLabel,
  getOutboxActionOfflineExplanation,
  getOutboxEntryRetryLabel,
  getOutboxPriorityLabel,
  getOutboxStatusLabel,
  getOutboxStatusTone,
  shouldAttemptOutboxEntry,
  sortOutboxEntriesForDisplay,
  summarizeOutboxEntries,
  type OutboxConflictResolution,
  type OutboxEntry,
} from '../utils/outbox';
import { Badge, Button, Card, EmptyState, SectionHeader, StatTile } from './ui';

const formatOutboxDate = (value?: string) => {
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

const getEntryIssue = (entry: OutboxEntry) =>
  entry.conflictReason ?? entry.lastError ?? '';

export function OutboxQueuePanel({
  entries,
  isRetrying,
  isResolvingId,
  onResolve,
  onRetryAll,
}: {
  entries: OutboxEntry[];
  isRetrying: boolean;
  isResolvingId?: string | null;
  onResolve: (entry: OutboxEntry, resolution: OutboxConflictResolution) => void;
  onRetryAll: () => void;
}) {
  const now = new Date();
  const summary = summarizeOutboxEntries(entries, now);
  const displayEntries = sortOutboxEntriesForDisplay(entries, now).slice(0, 8);
  const pendingCount = summary.conflictCount + summary.failedCount + summary.queuedCount + summary.syncingCount;

  return (
    <View style={styles.panel} testID="admin-outbox-queue-panel">
      <SectionHeader
        title="Cola outbox"
        caption="Acciones locales pendientes de subir a Supabase"
        action={<Badge label={`${pendingCount} pendientes`} tone={pendingCount > 0 ? 'yellow' : 'green'} />}
      />

      <View style={styles.statGrid}>
        <StatTile
          icon={<Clock3 color={colors.warning} size={16} strokeWidth={2.6} />}
          label="En cola"
          value={String(summary.queuedCount)}
        />
        <StatTile
          icon={<AlertCircle color={colors.danger} size={16} strokeWidth={2.6} />}
          label="Fallidos"
          value={String(summary.failedCount)}
        />
        <StatTile
          icon={<WifiOff color={colors.danger} size={16} strokeWidth={2.6} />}
          label="Conflictos"
          value={String(summary.conflictCount)}
        />
        <StatTile
          icon={<RefreshCw color={colors.secondary} size={16} strokeWidth={2.6} />}
          label="Listos"
          value={String(summary.readyCount)}
        />
      </View>

      <Button
        icon={<RefreshCw color="#ffffff" size={16} strokeWidth={2.6} />}
        label={isRetrying ? 'Reintentando...' : 'Reintentar cola'}
        disabled={isRetrying || pendingCount === 0}
        onPress={onRetryAll}
      />

      {displayEntries.length === 0 ? (
        <Card>
          <EmptyState
            icon={<CheckCircle2 color={colors.primary} size={24} strokeWidth={2.6} />}
            title="Outbox sin pendientes"
            text="No hay acciones locales esperando sincronizacion."
          />
        </Card>
      ) : (
        <View style={styles.list}>
          {displayEntries.map((entry) => {
            const issue = getEntryIssue(entry);
            const isResolving = isResolvingId === entry.id;
            const canRetry = entry.status !== 'syncing';
            const canDiscard = entry.status !== 'syncing';
            const isReady = shouldAttemptOutboxEntry(entry, now);

            return (
              <Card key={entry.id}>
                <View style={styles.entryHeader}>
                  <View style={styles.entryCopy}>
                    <Text numberOfLines={1} style={styles.entryTitle}>
                      {getOutboxActionLabel(entry.actionType)}
                    </Text>
                    <Text numberOfLines={1} style={styles.entryMeta}>
                      {entry.entityId} · prioridad {getOutboxPriorityLabel(entry.priority)}
                    </Text>
                  </View>
                  <Badge label={getOutboxStatusLabel(entry.status)} tone={getOutboxStatusTone(entry.status)} />
                </View>

                <View style={styles.metaGrid}>
                  <View style={styles.metaItem}>
                    <Text style={styles.metaLabel}>Intentos</Text>
                    <Text style={styles.metaValue}>{entry.attemptCount}</Text>
                  </View>
                  <View style={styles.metaItem}>
                    <Text style={styles.metaLabel}>Ultimo intento</Text>
                    <Text style={styles.metaValue}>{formatOutboxDate(entry.lastAttemptAt)}</Text>
                  </View>
                  <View style={styles.metaItem}>
                    <Text style={styles.metaLabel}>Proximo reintento</Text>
                    <Text style={styles.metaValue}>{isReady ? 'Ahora' : formatOutboxDate(entry.nextAttemptAt)}</Text>
                  </View>
                </View>

                {issue ? (
                  <View style={styles.issueBox}>
                    <Text style={styles.issueLabel}>Ultimo error</Text>
                    <Text numberOfLines={3} style={styles.issueText}>{issue}</Text>
                  </View>
                ) : null}

                <View style={styles.explanationBox}>
                  <Text style={styles.explanationLabel}>Modo offline/local</Text>
                  <Text style={styles.explanationText}>{getOutboxActionOfflineExplanation(entry.actionType)}</Text>
                </View>

                <View style={styles.actionRow}>
                  <Button
                    icon={<RefreshCw color="#0f172a" size={15} strokeWidth={2.6} />}
                    label={getOutboxEntryRetryLabel(entry)}
                    disabled={!canRetry || isResolving}
                    style={styles.actionButton}
                    variant="secondary"
                    onPress={() => onResolve(entry, 'retry')}
                  />
                  <Button
                    icon={<Trash2 color={colors.danger} size={15} strokeWidth={2.6} />}
                    label="Descartar"
                    disabled={!canDiscard || isResolving}
                    style={styles.actionButton}
                    variant="danger"
                    onPress={() => onResolve(entry, 'discard')}
                  />
                </View>
              </Card>
            );
          })}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  actionButton: {
    flexGrow: 1,
  },
  actionRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 12,
  },
  entryCopy: {
    flex: 1,
    gap: 3,
  },
  entryHeader: {
    alignItems: 'flex-start',
    flexDirection: 'row',
    gap: 10,
    justifyContent: 'space-between',
  },
  entryMeta: {
    color: colors.muted,
    fontSize: 11,
    fontWeight: '800',
  },
  entryTitle: {
    color: colors.ink,
    fontSize: 14,
    fontWeight: '900',
  },
  explanationBox: {
    backgroundColor: '#eff6ff',
    borderColor: '#bfdbfe',
    borderRadius: 8,
    borderWidth: 1,
    marginTop: 10,
    padding: 10,
  },
  explanationLabel: {
    color: colors.secondary,
    fontSize: 10,
    fontWeight: '900',
    textTransform: 'uppercase',
  },
  explanationText: {
    color: colors.ink,
    fontSize: 12,
    fontWeight: '700',
    lineHeight: 18,
    marginTop: 4,
  },
  issueBox: {
    backgroundColor: colors.dangerBg,
    borderColor: '#fed7aa',
    borderRadius: 8,
    borderWidth: 1,
    marginTop: 12,
    padding: 10,
  },
  issueLabel: {
    color: colors.danger,
    fontSize: 11,
    fontWeight: '900',
    textTransform: 'uppercase',
  },
  issueText: {
    color: colors.danger,
    fontSize: 12,
    fontWeight: '700',
    lineHeight: 18,
    marginTop: 4,
  },
  list: {
    gap: 10,
  },
  metaGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 12,
  },
  metaItem: {
    backgroundColor: colors.surfaceWarm,
    borderColor: colors.border,
    borderRadius: 8,
    borderWidth: 1,
    flex: 1,
    minWidth: 118,
    padding: 10,
  },
  metaLabel: {
    color: colors.muted,
    fontSize: 10,
    fontWeight: '900',
    textTransform: 'uppercase',
  },
  metaValue: {
    color: colors.ink,
    fontSize: 12,
    fontWeight: '900',
    marginTop: 4,
  },
  panel: {
    gap: 12,
    marginBottom: 16,
  },
  statGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
});
