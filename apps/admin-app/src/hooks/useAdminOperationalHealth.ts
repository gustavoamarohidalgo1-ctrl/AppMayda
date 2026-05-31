import { useCallback, useEffect, useState } from 'react';
import { Alert } from 'react-native';

import type {
  AdminSession,
  AuditEntityType,
  AuditEvent,
  OperationalAlertAcknowledgement,
  OperationalHealthRemoteSnapshot,
  OperationalNotification,
  RecordAppErrorEventInput,
  SaveOperationalAlertAcknowledgementInput,
} from '@appmayda/shared/admin';
import {
  loadOperationalHealthRemoteSnapshot,
  saveOperationalAlertAcknowledgement,
  sendExternalOperationalAlert,
} from '@appmayda/shared/admin';

type RecordAdminAudit = (
  action: string,
  entityType: AuditEntityType,
  entityId: string,
  detail: string,
  riskLevel?: AuditEvent['riskLevel'],
  metadata?: AuditEvent['metadata'],
) => Promise<void>;

type RecordAdminError = (
  error: unknown,
  context: Omit<RecordAppErrorEventInput, 'appSurface' | 'error'>,
) => Promise<void>;

const emptyOperationalHealthRemoteSnapshot: OperationalHealthRemoteSnapshot = {
  operationalAlertAcknowledgements: [],
  operationalAlertEvents: [],
  operationalHealthRuns: [],
  externalAlertDeliveries: [],
  rpcRateLimitAlerts: [],
  schemaMigrations: [],
};

export function useAdminOperationalHealth({
  activeScreen,
  adminSession,
  isLoggedIn,
  onRecordAudit,
  onRecordError,
}: {
  activeScreen: string;
  adminSession: AdminSession | null;
  isLoggedIn: boolean;
  onRecordAudit: RecordAdminAudit;
  onRecordError: RecordAdminError;
}) {
  const [remoteSnapshot, setRemoteSnapshot] = useState<OperationalHealthRemoteSnapshot>(
    emptyOperationalHealthRemoteSnapshot,
  );
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [sendingExternalAlertId, setSendingExternalAlertId] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    setIsRefreshing(true);

    try {
      const snapshot = await loadOperationalHealthRemoteSnapshot();
      setRemoteSnapshot(snapshot);
    } catch (error) {
      await onRecordError(error, {
        action: 'operational_health_refresh_failed',
        entityId: 'operational-health',
        entityType: 'report',
        screen: activeScreen,
        severity: 'warning',
      });
    } finally {
      setIsRefreshing(false);
    }
  }, [activeScreen, onRecordError]);

  useEffect(() => {
    if (!isLoggedIn) {
      return;
    }

    refresh().catch(() => undefined);
  }, [isLoggedIn, refresh]);

  const sendExternalNotification = async (notification: OperationalNotification) => {
    if (sendingExternalAlertId) {
      return;
    }

    setSendingExternalAlertId(notification.id);

    try {
      const result = await sendExternalOperationalAlert(notification);

      setRemoteSnapshot((current) => ({
        ...current,
        externalAlertDeliveries: [
          ...result.deliveries,
          ...current.externalAlertDeliveries,
        ].slice(0, 30),
      }));
      await onRecordAudit(
        'external_operational_alert_sent',
        'report',
        notification.id,
        `${notification.title}: ${result.sentCount} canal(es) enviados`,
        notification.severity === 'high' ? 'high' : 'normal',
        {
          channels: notification.channels,
          sentCount: result.sentCount,
        },
      );
      Alert.alert(
        result.sentCount > 0 ? 'Alerta externa enviada' : 'Sin canales configurados',
        result.sentCount > 0
          ? `${result.sentCount} canal(es) recibieron la alerta.`
          : 'Configura los webhooks de email, Slack, WhatsApp Business o webhook general en Supabase.',
      );
    } catch (error) {
      await onRecordError(error, {
        action: 'external_operational_alert_failed',
        entityId: notification.id,
        entityType: 'report',
        screen: activeScreen,
        severity: 'error',
      });
      Alert.alert('No se pudo enviar', error instanceof Error ? error.message : 'Revisa la configuracion externa.');
    } finally {
      setSendingExternalAlertId(null);
    }
  };

  const saveAlertStatus = async (input: SaveOperationalAlertAcknowledgementInput) => {
    try {
      const acknowledgement = await saveOperationalAlertAcknowledgement({
        ...input,
        actorEmail: adminSession?.email ?? input.actorEmail,
      });
      const upsertAcknowledgement = (items: OperationalAlertAcknowledgement[]) => [
        acknowledgement,
        ...items.filter((item) =>
          item.alertSource !== acknowledgement.alertSource || item.alertKey !== acknowledgement.alertKey,
        ),
      ].slice(0, 120);

      setRemoteSnapshot((current) => ({
        ...current,
        operationalAlertAcknowledgements: upsertAcknowledgement(current.operationalAlertAcknowledgements),
      }));
      await onRecordAudit(
        'operational_alert_status_saved',
        'report',
        input.alertId,
        `${input.status}: ${input.note?.trim() || 'sin nota'}`,
        input.status === 'resolved' ? 'normal' : 'high',
        {
          alertKey: input.alertKey,
          alertSource: input.alertSource,
          status: input.status,
        },
      );
      Alert.alert('Alerta actualizada', 'El estado y la nota quedaron registrados.');
      return true;
    } catch (error) {
      await onRecordError(error, {
        action: 'operational_alert_status_failed',
        entityId: input.alertId,
        entityType: 'report',
        screen: activeScreen,
        severity: 'error',
      });
      Alert.alert('No se pudo guardar', error instanceof Error ? error.message : 'Revisa la conexion o la migracion.');
      return false;
    }
  };

  return {
    isRefreshing,
    refresh,
    remoteSnapshot,
    saveAlertStatus,
    sendExternalNotification,
    sendingExternalAlertId,
  };
}
