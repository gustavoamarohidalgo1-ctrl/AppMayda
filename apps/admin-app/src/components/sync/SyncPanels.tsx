import type * as React from 'react';
import { Text, View } from 'react-native';
import {
  AlertCircle,
  CheckCircle2,
  Clock3,
  Download,
  RefreshCw,
  WifiOff,
} from 'lucide-react-native';

import { Badge, Button, StatTile } from '@appmayda/shared/components/ui';
import type { SyncDiagnostics } from '@appmayda/shared/sync';
import { styles } from '../../styles/adminStyles';
import type { RealtimeStatus } from '../../types/admin';
import { formatOrderDate } from '../orders/orderPresentation';

export function RealtimeStatusPanel({ status }: { status: RealtimeStatus }) {
  const statusMeta: Record<RealtimeStatus, {
    caption: string;
    icon: React.ReactNode;
    label: string;
    tone: 'blue' | 'green' | 'neutral' | 'red' | 'yellow';
  }> = {
    connected: {
      caption: 'Pedidos nuevos, estados y stock bajo se refrescan en vivo.',
      icon: <CheckCircle2 color="#0f766e" size={18} strokeWidth={2.6} />,
      label: 'Realtime conectado',
      tone: 'green',
    },
    connecting: {
      caption: 'Conectando al canal realtime de Supabase.',
      icon: <RefreshCw color="#b45309" size={18} strokeWidth={2.6} />,
      label: 'Conectando',
      tone: 'yellow',
    },
    disabled: {
      caption: 'Modo local o sin conexion; los datos se actualizan al refrescar.',
      icon: <WifiOff color="#64748b" size={18} strokeWidth={2.6} />,
      label: 'Realtime inactivo',
      tone: 'neutral',
    },
    error: {
      caption: 'No se pudo mantener la conexion realtime; el respaldo local sigue activo.',
      icon: <AlertCircle color="#b42318" size={18} strokeWidth={2.6} />,
      label: 'Realtime con error',
      tone: 'red',
    },
  };
  const currentStatus = statusMeta[status];

  return (
    <View style={styles.realtimePanel}>
      <View style={styles.realtimeIcon}>{currentStatus.icon}</View>
      <View style={styles.realtimeCopy}>
        <Text style={styles.realtimeTitle}>{currentStatus.label}</Text>
        <Text style={styles.realtimeCaption}>{currentStatus.caption}</Text>
      </View>
      <Badge label={status === 'connected' ? 'En vivo' : status === 'connecting' ? 'Abriendo' : 'Respaldo'} tone={currentStatus.tone} />
    </View>
  );
}

export function formatDiagnosticDate(value?: string) {
  return value ? formatOrderDate(value) : 'Sin registro';
}

export function SyncDiagnosticsPanel({
  diagnostics,
  onExport,
}: {
  diagnostics: SyncDiagnostics;
  onExport: () => void;
}) {
  return (
    <View style={styles.diagnosticsPanel}>
      <View style={styles.analyticsHeader}>
        <View>
          <Text style={styles.controlKicker}>Diagnostico</Text>
          <Text style={styles.controlTitle}>Salud de sincronizacion</Text>
        </View>
        <Button
          icon={<Download color="#0f172a" size={14} strokeWidth={2.6} />}
          label="Exportar"
          variant="secondary"
          onPress={onExport}
        />
      </View>

      <View style={styles.diagnosticsStats}>
        <StatTile
          icon={<RefreshCw color="#b45309" size={16} strokeWidth={2.6} />}
          label="Outbox"
          value={String(diagnostics.pendingOutboxCount)}
        />
        <StatTile
          icon={<AlertCircle color="#b42318" size={16} strokeWidth={2.6} />}
          label="Fallidas"
          value={String(diagnostics.failedOutboxCount)}
        />
        <StatTile
          icon={<Clock3 color="#2563eb" size={16} strokeWidth={2.6} />}
          label="Viejas"
          value={String(diagnostics.staleOutboxCount)}
        />
      </View>

      <View style={styles.diagnosticsMetaRow}>
        <Badge label={diagnostics.summaryLabel} tone={diagnostics.summaryTone} />
        <Text style={styles.diagnosticsMetaText}>
          Ultimo OK: {formatDiagnosticDate(diagnostics.lastSuccessAt)} · ultimo fallo: {formatDiagnosticDate(diagnostics.lastFailureAt)}
        </Text>
      </View>

      {diagnostics.topErrorGroups.length > 0 ? (
        <View style={styles.diagnosticsList}>
          {diagnostics.topErrorGroups.map((group) => (
            <View key={`${group.entityId}-${group.label}`} style={styles.diagnosticsLine}>
              <View style={styles.diagnosticsCopy}>
                <Text numberOfLines={1} style={styles.diagnosticsEntity}>
                  {group.entityId}
                </Text>
                <Text numberOfLines={2} style={styles.diagnosticsError}>
                  {group.label}
                </Text>
              </View>
              <Badge label={`${group.count}x`} tone="yellow" />
            </View>
          ))}
        </View>
      ) : (
        <Text style={styles.emptyInlineText}>Sin errores tecnicos agrupados.</Text>
      )}
    </View>
  );
}
