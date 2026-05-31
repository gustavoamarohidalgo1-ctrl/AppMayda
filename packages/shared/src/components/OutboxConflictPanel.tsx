import { AlertCircle, CheckCircle2, Edit3, RefreshCw, Trash2 } from 'lucide-react-native';
import { StyleSheet, Text, View } from 'react-native';

import { colors } from '../theme/colors';
import {
  getOutboxActionLabel,
  getOutboxStatusLabel,
  getOutboxStatusTone,
  sortOutboxEntriesForDisplay,
  type OutboxConflictResolution,
  type OutboxEntry,
} from '../utils/outbox';
import { Badge, Button, Card, EmptyState, SectionHeader, StatTile } from './ui';

const formatConflictDate = (value?: string) => {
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

const formatSnapshot = (snapshot: unknown) => {
  if (!snapshot) {
    return 'Sin datos';
  }

  if (typeof snapshot === 'string') {
    return snapshot;
  }

  if (typeof snapshot !== 'object') {
    return String(snapshot);
  }

  return Object.entries(snapshot as Record<string, unknown>)
    .slice(0, 5)
    .map(([key, value]) => `${key}: ${typeof value === 'object' ? JSON.stringify(value) : String(value)}`)
    .join(' · ');
};

export function OutboxConflictPanel({
  entries,
  isResolvingId,
  onResolve,
}: {
  entries: OutboxEntry[];
  isResolvingId?: string | null;
  onResolve: (entry: OutboxEntry, resolution: OutboxConflictResolution) => void;
}) {
  const conflictEntries = entries.filter((entry) => entry.status === 'conflict');
  const failedEntries = entries.filter((entry) => entry.status === 'failed');
  const actionableEntries = sortOutboxEntriesForDisplay(
    entries.filter((entry) => entry.status === 'conflict' || entry.status === 'failed'),
  );

  return (
    <View style={styles.panel}>
      <SectionHeader
        title="Bandeja de conflictos"
        caption="Acciones locales que Supabase rechazo, fallo o necesita decision operativa"
        action={<Badge label={`${actionableEntries.length} revisar`} tone={actionableEntries.length > 0 ? 'red' : 'green'} />}
      />

      <View style={styles.statGrid}>
        <StatTile
          icon={<AlertCircle color={colors.danger} size={16} strokeWidth={2.6} />}
          label="Conflictos"
          value={String(conflictEntries.length)}
        />
        <StatTile
          icon={<RefreshCw color={colors.warning} size={16} strokeWidth={2.6} />}
          label="Fallidos"
          value={String(failedEntries.length)}
        />
        <StatTile
          icon={<CheckCircle2 color={colors.primary} size={16} strokeWidth={2.6} />}
          label="Pendientes"
          value={String(actionableEntries.length)}
        />
      </View>

      {actionableEntries.length === 0 ? (
        <Card>
          <EmptyState
            icon={<CheckCircle2 color={colors.primary} size={24} strokeWidth={2.6} />}
            title="Sin conflictos"
            text="No hay fallas ni conflictos pendientes de decision."
          />
        </Card>
      ) : (
        <View style={styles.list}>
          {actionableEntries.slice(0, 8).map((entry) => {
            const isResolving = isResolvingId === entry.id;

            return (
              <Card key={entry.id}>
                <View style={styles.conflictHeader}>
                  <View style={styles.conflictCopy}>
                    <Text style={styles.conflictTitle}>{getOutboxActionLabel(entry.actionType)}</Text>
                    <Text style={styles.conflictMeta}>
                      Entidad {entry.entityId} · intentos {entry.attemptCount} · {formatConflictDate(entry.lastAttemptAt ?? entry.updatedAt)}
                    </Text>
                  </View>
                  <Badge label={getOutboxStatusLabel(entry.status)} tone={getOutboxStatusTone(entry.status)} />
                </View>

                <Text style={styles.conflictReason}>
                  {entry.conflictReason ?? entry.lastError ?? 'Supabase rechazo esta accion o no respondio correctamente.'}
                </Text>

                <View style={styles.diffGrid}>
                  <View style={styles.diffBox}>
                    <Text style={styles.diffLabel}>Local</Text>
                    <Text numberOfLines={3} style={styles.diffText}>
                      {formatSnapshot(entry.localSnapshot ?? entry.payload)}
                    </Text>
                  </View>
                  <View style={styles.diffBox}>
                    <Text style={styles.diffLabel}>Remoto</Text>
                    <Text numberOfLines={3} style={styles.diffText}>
                      {formatSnapshot(entry.remoteSnapshot ?? entry.conflictReason ?? entry.lastError)}
                    </Text>
                    {entry.remoteActor || entry.remoteUpdatedAt ? (
                      <Text numberOfLines={1} style={styles.diffMeta}>
                        {entry.remoteActor ?? 'actor remoto'} · {formatConflictDate(entry.remoteUpdatedAt)}
                      </Text>
                    ) : null}
                  </View>
                </View>

                <View style={styles.actionGrid}>
                  <Button
                    icon={<CheckCircle2 color="#ffffff" size={15} strokeWidth={2.6} />}
                    label="Conservar local"
                    disabled={isResolving}
                    style={styles.actionButton}
                    onPress={() => onResolve(entry, 'use_local')}
                  />
                  <Button
                    icon={<RefreshCw color="#0f172a" size={15} strokeWidth={2.6} />}
                    label="Reintentar"
                    disabled={isResolving}
                    style={styles.actionButton}
                    variant="secondary"
                    onPress={() => onResolve(entry, 'retry')}
                  />
                  <Button
                    icon={<Edit3 color="#0f172a" size={15} strokeWidth={2.6} />}
                    label="Manual"
                    disabled={isResolving}
                    style={styles.actionButton}
                    variant="secondary"
                    onPress={() => onResolve(entry, 'manual')}
                  />
                  <Button
                    icon={<Trash2 color={colors.danger} size={15} strokeWidth={2.6} />}
                    label="Conservar remoto"
                    disabled={isResolving}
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
  actionGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 12,
  },
  conflictCopy: {
    flex: 1,
    gap: 3,
  },
  conflictHeader: {
    alignItems: 'flex-start',
    flexDirection: 'row',
    gap: 10,
    justifyContent: 'space-between',
  },
  conflictMeta: {
    color: colors.muted,
    fontSize: 11,
    fontWeight: '800',
  },
  conflictReason: {
    color: colors.muted,
    fontSize: 12,
    fontWeight: '700',
    lineHeight: 18,
    marginTop: 10,
  },
  conflictTitle: {
    color: colors.ink,
    fontSize: 14,
    fontWeight: '900',
  },
  diffBox: {
    backgroundColor: colors.surfaceWarm,
    borderColor: colors.border,
    borderRadius: 8,
    borderWidth: 1,
    flex: 1,
    gap: 4,
    minWidth: 160,
    padding: 10,
  },
  diffGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 10,
  },
  diffLabel: {
    color: colors.ink,
    fontSize: 11,
    fontWeight: '900',
  },
  diffMeta: {
    color: colors.muted,
    fontSize: 10,
    fontWeight: '800',
  },
  diffText: {
    color: colors.muted,
    fontSize: 11,
    fontWeight: '700',
    lineHeight: 16,
  },
  list: {
    gap: 10,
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
