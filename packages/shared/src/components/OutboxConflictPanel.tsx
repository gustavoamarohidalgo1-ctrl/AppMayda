import { AlertCircle, CheckCircle2, Edit3, RefreshCw, Trash2 } from 'lucide-react-native';
import { StyleSheet, Text, View } from 'react-native';

import { colors } from '../theme/colors';
import type { OutboxConflictResolution, OutboxEntry } from '../utils/outbox';
import { Badge, Button, Card, EmptyState, SectionHeader, StatTile } from './ui';

const actionLabels: Record<string, string> = {
  admin_cash_close: 'Cierre de caja',
  admin_courier_assignment: 'Asignacion de repartidor',
  admin_customer_note: 'Nota de cliente',
  admin_order_status_change: 'Estado de pedido',
  admin_payment_status_change: 'Estado de pago',
  admin_product_patch: 'Edicion de producto',
  admin_product_upsert: 'Producto nuevo',
  admin_purchase_entry: 'Entrada de mercaderia',
  admin_stock_adjustment: 'Ajuste de stock',
  customer_order_create: 'Pedido cliente',
  customer_payment_proof_upload: 'Comprobante de pago',
};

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

  return (
    <View style={styles.panel}>
      <SectionHeader
        title="Resolucion de conflictos"
        caption="Acciones locales que Supabase rechazo o necesita revisar"
        action={<Badge label={`${conflictEntries.length} conflictos`} tone={conflictEntries.length > 0 ? 'red' : 'green'} />}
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
          label="Outbox total"
          value={String(entries.length)}
        />
      </View>

      {conflictEntries.length === 0 ? (
        <Card>
          <EmptyState
            icon={<CheckCircle2 color={colors.primary} size={24} strokeWidth={2.6} />}
            title="Sin conflictos"
            text="Las acciones pendientes no tienen conflictos de servidor."
          />
        </Card>
      ) : (
        <View style={styles.list}>
          {conflictEntries.slice(0, 6).map((entry) => {
            const isResolving = isResolvingId === entry.id;

            return (
              <Card key={entry.id}>
                <View style={styles.conflictHeader}>
                  <View style={styles.conflictCopy}>
                    <Text style={styles.conflictTitle}>{actionLabels[entry.actionType] ?? entry.actionType}</Text>
                    <Text style={styles.conflictMeta}>
                      {entry.entityId} · {formatConflictDate(entry.lastAttemptAt ?? entry.updatedAt)}
                    </Text>
                  </View>
                  <Badge label="Conflicto" tone="red" />
                </View>

                <Text style={styles.conflictReason}>
                  {entry.conflictReason ?? entry.lastError ?? 'Supabase rechazo esta accion.'}
                </Text>

                <View style={styles.actionGrid}>
                  <Button
                    icon={<CheckCircle2 color="#ffffff" size={15} strokeWidth={2.6} />}
                    label="Usar local"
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
                    label="Descartar"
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
