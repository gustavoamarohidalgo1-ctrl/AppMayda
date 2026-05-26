import type * as React from 'react';
import { Modal, Pressable, Text, TextInput, View } from 'react-native';
import {
  AlertCircle,
  ArrowDownRight,
  BadgeCheck,
  Bell,
  CalendarClock,
  CheckCircle2,
  ClipboardCheck,
  Clock3,
  CreditCard,
  Database,
  EyeOff,
  Mail,
  MessageCircle,
  PackagePlus,
  RefreshCw,
  Send,
  ShieldCheck,
  TrendingUp,
  Truck,
} from 'lucide-react-native';

import type {
  AdminOrder,
  OperationalAlertAcknowledgement,
  OperationalAlertAcknowledgementStatus,
  OperationalAlertHistoryItem,
  OperationalAlertSource,
  OperationalHealthRun,
  OperationalHealthSummary,
  OperationalIncident,
  OperationalIncidentCenter,
  OperationalNotification,
  OperationalRunbook,
  OrderStatus,
  PaymentMethod,
  PrivacyRetentionCleanupSummary,
  PrivacyRetentionPolicy,
  Product,
  AdminReportDay,
  AdminReportProduct,
} from '@appmayda/shared/admin';
import { formatCurrency } from '@appmayda/shared/admin';
import { styles } from '../../styles/adminStyles';
import type { DashboardStats, OperationalAlert, PaymentSummary } from '../../types/admin';
import { formatAgeLabel, getOrderAgeMinutes, isDelayedOrder, orderStatusMeta } from '../orders/orderPresentation';

export type OperationalAlertActionRequest = {
  alertId: string;
  alertKey: string;
  alertSource: OperationalAlertSource;
  status: OperationalAlertAcknowledgementStatus;
  title: string;
};

const acknowledgementStatusLabels: Record<OperationalAlertAcknowledgementStatus, string> = {
  ignored: 'ignorada',
  resolved: 'resuelta',
  reviewed: 'revisada',
};
const alertHistoryStatusLabels: Record<OperationalAlertHistoryItem['status'], string> = {
  ignored: 'ignorada',
  open: 'abierta',
  resolved: 'resuelta',
  reviewed: 'revisada',
};

const alertHistorySourceLabels: Record<OperationalAlertSource, string> = {
  dashboard: 'Dashboard',
  health: 'Salud',
  notification: 'Notificacion',
};
const healthRunStatusLabels: Record<OperationalHealthRun['status'], string> = {
  failed: 'fallo',
  ok: 'ok',
  running: 'corriendo',
  warning: 'alerta',
};

const formatAcknowledgementDate = (value: string) => {
  const timestamp = Date.parse(value);

  if (Number.isNaN(timestamp)) {
    return 'sin fecha';
  }

  return new Date(timestamp).toLocaleString('es-PE', {
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    month: '2-digit',
  });
};

const formatOpenMinutes = (minutes: number) => {
  if (minutes < 60) {
    return `${minutes} min`;
  }

  const hours = Math.floor(minutes / 60);

  if (hours < 48) {
    return `${hours} h`;
  }

  return `${Math.floor(hours / 24)} d`;
};

const formatDurationMs = (durationMs?: number) => {
  if (durationMs === undefined) {
    return 'N/D';
  }

  if (durationMs < 1000) {
    return `${durationMs} ms`;
  }

  return `${Math.round(durationMs / 1000)} s`;
};

function AlertAcknowledgementMeta({
  acknowledgement,
}: {
  acknowledgement?: OperationalAlertAcknowledgement;
}) {
  if (!acknowledgement) {
    return null;
  }

  return (
    <View style={styles.alertStateBadge}>
      <Text style={styles.alertStateText}>
        {acknowledgementStatusLabels[acknowledgement.status]} por {acknowledgement.actorEmail || 'admin'} · {formatAcknowledgementDate(acknowledgement.updatedAt)}
      </Text>
      {acknowledgement.note.trim() ? (
        <Text style={styles.alertStateNote}>{acknowledgement.note.trim()}</Text>
      ) : null}
    </View>
  );
}

function AlertRunbook({
  runbook,
}: {
  runbook: OperationalRunbook;
}) {
  return (
    <View style={styles.alertRunbook}>
      <Text style={styles.alertRunbookSummary}>{runbook.summary}</Text>
      {runbook.steps.map((step, index) => (
        <Text key={`${step.title}-${index}`} style={styles.alertRunbookStep}>
          {index + 1}. {step.title}: {step.detail}
        </Text>
      ))}
    </View>
  );
}

function AlertStatusActions({
  alertId,
  alertKey,
  alertSource,
  onRequestAlertStatus,
  title,
}: {
  alertId: string;
  alertKey: string;
  alertSource: OperationalAlertSource;
  onRequestAlertStatus: (request: OperationalAlertActionRequest) => void;
  title: string;
}) {
  return (
    <>
      <Pressable
        style={styles.notificationActionButton}
        onPress={() => onRequestAlertStatus({ alertId, alertKey, alertSource, status: 'reviewed', title })}
      >
        <ClipboardCheck color="#0f766e" size={14} strokeWidth={2.5} />
        <Text style={styles.notificationActionText}>Revisada</Text>
      </Pressable>
      <Pressable
        style={styles.notificationActionButton}
        onPress={() => onRequestAlertStatus({ alertId, alertKey, alertSource, status: 'resolved', title })}
      >
        <CheckCircle2 color="#2563eb" size={14} strokeWidth={2.5} />
        <Text style={styles.notificationActionText}>Resolver</Text>
      </Pressable>
      <Pressable
        style={styles.notificationActionButton}
        onPress={() => onRequestAlertStatus({ alertId, alertKey, alertSource, status: 'ignored', title })}
      >
        <EyeOff color="#64748b" size={14} strokeWidth={2.5} />
        <Text style={styles.notificationActionText}>Ignorar</Text>
      </Pressable>
    </>
  );
}

const dashboardAlertRunbooks: Record<OperationalAlert['kind'], OperationalRunbook> = {
  cash: {
    summary: 'Mantener visibilidad sobre efectivo pendiente antes del cierre de caja.',
    steps: [
      { title: 'Abrir pedidos', detail: 'Filtra pagos en efectivo activos.' },
      { title: 'Contactar o cobrar', detail: 'Confirma si el cobro ocurrira en entrega o recojo.' },
      { title: 'Cerrar caja', detail: 'Verifica que el efectivo quede conciliado al final del turno.' },
    ],
  },
  cash_difference: {
    summary: 'Investigar diferencias de caja antes de cerrar el turno.',
    steps: [
      { title: 'Revisar pagos', detail: 'Compara efectivo esperado contra conteo fisico.' },
      { title: 'Agregar razon', detail: 'Registra motivo si la diferencia es real.' },
      { title: 'Escalar owner', detail: 'Si la diferencia es alta, evita cerrar sin aprobacion.' },
    ],
  },
  delayed: {
    summary: 'Resolver pedidos fuera de tiempo con accion operativa inmediata.',
    steps: [
      { title: 'Abrir atrasados', detail: 'Ordena por antiguedad y estado.' },
      { title: 'Asignar siguiente paso', detail: 'Confirma, prepara, despacha o contacta al cliente.' },
      { title: 'Registrar nota', detail: 'Deja contexto si el retraso depende de stock o cliente.' },
    ],
  },
  healthy: {
    summary: 'Mantener el flujo estable y seguir monitoreando cola, stock y caja.',
    steps: [
      { title: 'Revisar pedidos', detail: 'Confirma que no haya cola urgente.' },
      { title: 'Mirar stock', detail: 'Detecta productos cerca del minimo.' },
      { title: 'Mantener respaldo', detail: 'Comprueba que el backup reciente exista.' },
    ],
  },
  outbox: {
    summary: 'Recuperar sincronizacion local antes de que el admin opere con datos viejos.',
    steps: [
      { title: 'Abrir outbox', detail: 'Identifica fallas y conflictos.' },
      { title: 'Reintentar', detail: 'Ejecuta sync manual con conexion estable.' },
      { title: 'Resolver conflicto', detail: 'Decide conservar local, remoto o corregir payload.' },
    ],
  },
  pending: {
    summary: 'Confirmar pedidos nuevos para que no queden detenidos en primera respuesta.',
    steps: [
      { title: 'Abrir pendientes', detail: 'Filtra pedidos por confirmar.' },
      { title: 'Validar pago/stock', detail: 'Confirma datos del cliente y disponibilidad.' },
      { title: 'Cambiar estado', detail: 'Pasa a confirmado o contacta al cliente si falta informacion.' },
    ],
  },
  ready: {
    summary: 'Despachar pedidos listos y evitar acumulacion en entrega o recojo.',
    steps: [
      { title: 'Abrir listos', detail: 'Ordena por hora de preparacion.' },
      { title: 'Despachar', detail: 'Marca entregado, en ruta o listo para recojo segun corresponda.' },
      { title: 'Contactar cliente', detail: 'Avisa si el pedido espera recojo.' },
    ],
  },
  ready_unassigned: {
    summary: 'Asignar repartidor antes de que pedidos listos pierdan tiempo operativo.',
    steps: [
      { title: 'Abrir delivery listo', detail: 'Filtra pedidos listos sin repartidor.' },
      { title: 'Asignar courier', detail: 'Elige repartidor disponible.' },
      { title: 'Confirmar salida', detail: 'Marca siguiente estado cuando el pedido salga.' },
    ],
  },
  stock: {
    summary: 'Planificar reposicion antes de llegar a cero unidades.',
    steps: [
      { title: 'Abrir stock bajo', detail: 'Ordena por minimo y ventas recientes.' },
      { title: 'Crear compra', detail: 'Registra entrada o lista de compra sugerida.' },
      { title: 'Ajustar catalogo', detail: 'Desactiva temporalmente productos sin reposicion.' },
    ],
  },
  stock_critical: {
    summary: 'Evitar ventas de productos sin stock real.',
    steps: [
      { title: 'Abrir criticos', detail: 'Confirma productos en cero o bajo minimo.' },
      { title: 'Reponer o ajustar', detail: 'Registra compra, ajuste fisico o desactiva el producto.' },
      { title: 'Revisar pedidos', detail: 'Busca pedidos afectados por falta de stock.' },
    ],
  },
  sync: {
    summary: 'Restaurar sincronizacion para mantener cliente, admin y Supabase alineados.',
    steps: [
      { title: 'Abrir diagnostico', detail: 'Revisa eventos y errores de sync.' },
      { title: 'Reintentar cola', detail: 'Ejecuta reintento manual.' },
      { title: 'Escalar error', detail: 'Si persiste, revisa permisos, token o endpoint remoto.' },
    ],
  },
};

export function OperationalAlertActionModal({
  isSaving,
  note,
  onChangeNote,
  onClose,
  onConfirm,
  request,
}: {
  isSaving: boolean;
  note: string;
  onChangeNote: (value: string) => void;
  onClose: () => void;
  onConfirm: () => void;
  request: OperationalAlertActionRequest | null;
}) {
  const statusLabel = request ? acknowledgementStatusLabels[request.status] : '';

  return (
    <Modal visible={request !== null} animationType="fade" transparent>
      <View style={styles.modalOverlay}>
        <View style={styles.confirmationCard}>
          {request ? (
            <>
              <View style={styles.confirmationIcon}>
                <ClipboardCheck color="#ffffff" size={24} strokeWidth={2.5} />
              </View>
              <Text style={styles.confirmationTitle}>Marcar alerta {statusLabel}</Text>
              <Text style={styles.confirmationText}>{request.title}</Text>
              <View style={styles.adminField}>
                <Text style={styles.fieldLabel}>Nota</Text>
                <TextInput
                  multiline
                  placeholder="Contexto, responsable o siguiente accion"
                  placeholderTextColor="#94a3b8"
                  style={[styles.adminInput, styles.adminInputTall]}
                  value={note}
                  onChangeText={onChangeNote}
                />
              </View>
              <View style={styles.confirmationActions}>
                <Pressable disabled={isSaving} style={styles.secondaryAction} onPress={onClose}>
                  <Text style={styles.secondaryActionText}>Cancelar</Text>
                </Pressable>
                <Pressable
                  disabled={isSaving}
                  style={[styles.primaryButton, isSaving && styles.primaryButtonDisabled]}
                  onPress={onConfirm}
                >
                  <ClipboardCheck color="#ffffff" size={15} strokeWidth={2.5} />
                  <Text style={styles.primaryButtonText}>{isSaving ? 'Guardando' : 'Guardar'}</Text>
                </Pressable>
              </View>
            </>
          ) : null}
        </View>
      </View>
    </Modal>
  );
}

export function getAlertIcon(alert: OperationalAlert) {
  if (alert.kind === 'delayed') {
    return <AlertCircle color="#b42318" size={19} strokeWidth={2.6} />;
  }

  if (alert.kind === 'pending') {
    return <Clock3 color="#b45309" size={19} strokeWidth={2.6} />;
  }

  if (alert.kind === 'ready_unassigned') {
    return <Truck color="#b42318" size={19} strokeWidth={2.6} />;
  }

  if (alert.kind === 'ready') {
    return <Truck color="#2563eb" size={19} strokeWidth={2.6} />;
  }

  if (alert.kind === 'stock' || alert.kind === 'stock_critical') {
    return <ArrowDownRight color="#b42318" size={19} strokeWidth={2.6} />;
  }

  if (alert.kind === 'outbox' || alert.kind === 'sync') {
    return <RefreshCw color="#b42318" size={19} strokeWidth={2.6} />;
  }

  if (alert.kind === 'cash_difference') {
    return <CreditCard color="#b45309" size={19} strokeWidth={2.6} />;
  }

  if (alert.kind === 'cash') {
    return <CreditCard color="#0f766e" size={19} strokeWidth={2.6} />;
  }

  return <CheckCircle2 color="#0f766e" size={19} strokeWidth={2.6} />;
}

export function OperationalAlertsPanel({
  alerts,
  getAlertAcknowledgement,
  getAlertKey,
  onOpenAlert,
  onRequestAlertStatus,
}: {
  alerts: OperationalAlert[];
  getAlertAcknowledgement: (alert: OperationalAlert) => OperationalAlertAcknowledgement | undefined;
  getAlertKey: (alert: OperationalAlert) => string;
  onOpenAlert: (alert: OperationalAlert) => void;
  onRequestAlertStatus: (request: OperationalAlertActionRequest) => void;
}) {
  return (
    <View style={styles.alertsPanel}>
      <View style={styles.analyticsHeader}>
        <View>
          <Text style={styles.controlKicker}>Alertas</Text>
          <Text style={styles.controlTitle}>Prioridad operativa</Text>
        </View>
        <AlertCircle color="#0f172a" size={22} strokeWidth={2.4} />
      </View>

      {alerts.length > 0 ? (
        <View style={styles.alertList}>
          {alerts.map((alert) => {
          const acknowledgement = getAlertAcknowledgement(alert);
          const acknowledgementKey = getAlertKey(alert);
          const toneStyle =
            alert.tone === 'red'
              ? styles.alertLineRed
              : alert.tone === 'yellow'
                ? styles.alertLineYellow
                : alert.tone === 'blue'
                  ? styles.alertLineBlue
                  : styles.alertLineGreen;

          return (
            <View key={alert.id} style={[styles.alertLine, toneStyle]}>
              <View style={styles.alertIcon}>{getAlertIcon(alert)}</View>
              <View style={styles.alertCopy}>
                <Text style={styles.alertTitle}>{alert.title}</Text>
                <Text style={styles.alertText}>{alert.text}</Text>
                <AlertAcknowledgementMeta acknowledgement={acknowledgement} />
                <AlertRunbook runbook={dashboardAlertRunbooks[alert.kind]} />
                {alert.tone !== 'green' ? (
                  <View style={styles.notificationActionRow}>
                    <Pressable style={styles.notificationActionButton} onPress={() => onOpenAlert(alert)}>
                      <AlertCircle color="#0f172a" size={14} strokeWidth={2.5} />
                      <Text style={styles.notificationActionText}>Abrir</Text>
                    </Pressable>
                    <AlertStatusActions
                      alertId={alert.id}
                      alertKey={acknowledgementKey}
                      alertSource="dashboard"
                      title={alert.title}
                      onRequestAlertStatus={onRequestAlertStatus}
                    />
                  </View>
                ) : null}
              </View>
              <View style={styles.alertMetaBox}>
                <Text style={styles.alertMeta}>{alert.meta}</Text>
                <Text style={styles.alertAction}>{alert.actionLabel}</Text>
              </View>
            </View>
          );
          })}
        </View>
      ) : (
        <View style={[styles.alertLine, styles.alertLineGreen]}>
          <View style={styles.alertIcon}>
            <CheckCircle2 color="#0f766e" size={19} strokeWidth={2.6} />
          </View>
          <View style={styles.alertCopy}>
            <Text style={styles.alertTitle}>Sin alertas abiertas</Text>
            <Text style={styles.alertText}>Las alertas resueltas o ignoradas ya no ocupan el panel operativo.</Text>
          </View>
        </View>
      )}
    </View>
  );
}

export function PriorityFocusPanel({
  alert,
  onOpenAlert,
}: {
  alert?: OperationalAlert;
  onOpenAlert: (alert: OperationalAlert) => void;
}) {
  if (!alert) {
    return null;
  }

  const toneStyle =
    alert.tone === 'red'
      ? styles.priorityFocusRed
      : alert.tone === 'yellow'
        ? styles.priorityFocusYellow
        : alert.tone === 'blue'
          ? styles.priorityFocusBlue
          : styles.priorityFocusGreen;

  return (
    <Pressable style={[styles.priorityFocusPanel, toneStyle]} onPress={() => onOpenAlert(alert)}>
      <View style={styles.priorityFocusIcon}>{getAlertIcon(alert)}</View>
      <View style={styles.priorityFocusCopy}>
        <Text style={styles.priorityFocusKicker}>Prioridad ahora</Text>
        <Text style={styles.priorityFocusTitle}>{alert.title}</Text>
        <Text numberOfLines={2} style={styles.priorityFocusText}>
          {alert.text}
        </Text>
      </View>
      <View style={styles.priorityFocusAction}>
        <Text style={styles.priorityFocusMeta}>{alert.meta}</Text>
        <Text style={styles.priorityFocusLink}>{alert.actionLabel}</Text>
      </View>
    </Pressable>
  );
}

const getIncidentIcon = (incident: OperationalIncident) => {
  if (incident.kind === 'payment_review') {
    return <CreditCard color="#b45309" size={19} strokeWidth={2.6} />;
  }

  if (incident.kind === 'outbox') {
    return <RefreshCw color="#b42318" size={19} strokeWidth={2.6} />;
  }

  if (incident.kind === 'stock_critical') {
    return <ArrowDownRight color="#b42318" size={19} strokeWidth={2.6} />;
  }

  if (incident.kind === 'delayed_order') {
    return <Clock3 color="#b42318" size={19} strokeWidth={2.6} />;
  }

  if (incident.kind === 'cash_difference') {
    return <CreditCard color="#b45309" size={19} strokeWidth={2.6} />;
  }

  return <AlertCircle color="#b42318" size={19} strokeWidth={2.6} />;
};

export function OperationalIncidentCenterPanel({
  center,
  onOpenIncident,
}: {
  center: OperationalIncidentCenter;
  onOpenIncident: (incident: OperationalIncident) => void;
}) {
  return (
    <View style={styles.alertsPanel}>
      <View style={styles.analyticsHeader}>
        <View>
          <Text style={styles.controlKicker}>Incidencias</Text>
          <Text style={styles.controlTitle}>Centro operativo</Text>
        </View>
        <AlertCircle color={center.highCount > 0 ? '#b42318' : '#0f766e'} size={22} strokeWidth={2.4} />
      </View>

      <View style={styles.controlGrid}>
        <View style={styles.controlItem}>
          <Text style={styles.controlLabel}>Abiertas</Text>
          <Text style={styles.controlValue}>{center.openCount}</Text>
        </View>
        <View style={styles.controlItem}>
          <Text style={styles.controlLabel}>Alta prioridad</Text>
          <Text style={styles.controlValue}>{center.highCount}</Text>
        </View>
      </View>

      {center.incidents.length > 0 ? (
        <View style={styles.alertList}>
          {center.incidents.map((incident) => {
            const toneStyle =
              incident.severity === 'high'
                ? styles.alertLineRed
                : incident.severity === 'medium'
                  ? styles.alertLineYellow
                  : styles.alertLineBlue;

            return (
              <Pressable
                key={incident.id}
                style={[styles.alertLine, toneStyle]}
                onPress={() => onOpenIncident(incident)}
              >
                <View style={styles.alertIcon}>{getIncidentIcon(incident)}</View>
                <View style={styles.alertCopy}>
                  <Text style={styles.alertTitle}>{incident.title}</Text>
                  <Text style={styles.alertText}>{incident.detail}</Text>
                </View>
                <View style={styles.alertMetaBox}>
                  <Text style={styles.alertMeta}>{incident.meta}</Text>
                  <Text style={styles.alertAction}>{incident.actionLabel}</Text>
                </View>
              </Pressable>
            );
          })}
        </View>
      ) : (
        <View style={[styles.alertLine, styles.alertLineGreen]}>
          <View style={styles.alertIcon}>
            <CheckCircle2 color="#0f766e" size={19} strokeWidth={2.6} />
          </View>
          <View style={styles.alertCopy}>
            <Text style={styles.alertTitle}>Operacion sin incidencias</Text>
            <Text style={styles.alertText}>No hay pagos en revision, outbox fallido, stock critico, caja descuadrada, errores recientes ni pedidos atrasados.</Text>
          </View>
        </View>
      )}
    </View>
  );
}

export function OperationalNotificationsPanel({
  notifications,
  onOpenNotification,
  onRequestAlertStatus,
  onSendEmail,
  onSendExternal,
  onSendWhatsApp,
  sendingExternalAlertId,
}: {
  notifications: OperationalNotification[];
  onOpenNotification: (notification: OperationalNotification) => void;
  onRequestAlertStatus: (request: OperationalAlertActionRequest) => void;
  onSendEmail: (notification: OperationalNotification) => void;
  onSendExternal: (notification: OperationalNotification) => void;
  onSendWhatsApp: (notification: OperationalNotification) => void;
  sendingExternalAlertId: string | null;
}) {
  const highCount = notifications.filter((notification) => notification.severity === 'high').length;

  return (
    <View style={styles.alertsPanel}>
      <View style={styles.analyticsHeader}>
        <View>
          <Text style={styles.controlKicker}>Notificaciones</Text>
          <Text style={styles.controlTitle}>Alertas automaticas</Text>
        </View>
        <Bell color={highCount > 0 ? '#b42318' : '#0f766e'} size={22} strokeWidth={2.4} />
      </View>

      <View style={styles.controlGrid}>
        <View style={styles.controlItem}>
          <Text style={styles.controlLabel}>Activas</Text>
          <Text style={styles.controlValue}>{notifications.length}</Text>
        </View>
        <View style={styles.controlItem}>
          <Text style={styles.controlLabel}>Urgentes</Text>
          <Text style={styles.controlValue}>{highCount}</Text>
        </View>
      </View>

      {notifications.length > 0 ? (
        <View style={styles.alertList}>
          {notifications.slice(0, 5).map((notification) => {
            const isSendingExternal = sendingExternalAlertId === notification.id;
            const toneStyle =
              notification.severity === 'high'
                ? styles.alertLineRed
                : notification.severity === 'medium'
                  ? styles.alertLineYellow
                  : styles.alertLineBlue;

            return (
              <View key={notification.id} style={[styles.alertLine, toneStyle]}>
                <View style={styles.alertIcon}>
                  <Bell color={notification.severity === 'high' ? '#b42318' : '#b45309'} size={19} strokeWidth={2.6} />
                </View>
                <View style={styles.alertCopy}>
                  <Text style={styles.alertTitle}>{notification.title}</Text>
                  <Text style={styles.alertText}>{notification.detail}</Text>
                  <AlertAcknowledgementMeta acknowledgement={notification.acknowledgement} />
                  <AlertRunbook runbook={notification.runbook} />
                  <View style={styles.notificationActionRow}>
                    <Pressable style={styles.notificationActionButton} onPress={() => onOpenNotification(notification)}>
                      <AlertCircle color="#0f172a" size={14} strokeWidth={2.5} />
                      <Text style={styles.notificationActionText}>Abrir</Text>
                    </Pressable>
                    <Pressable style={styles.notificationActionButton} onPress={() => onSendWhatsApp(notification)}>
                      <MessageCircle color="#0f766e" size={14} strokeWidth={2.5} />
                      <Text style={styles.notificationActionText}>WhatsApp</Text>
                    </Pressable>
                    <Pressable style={styles.notificationActionButton} onPress={() => onSendEmail(notification)}>
                      <Mail color="#1d4ed8" size={14} strokeWidth={2.5} />
                      <Text style={styles.notificationActionText}>Correo</Text>
                    </Pressable>
                    <Pressable
                      disabled={isSendingExternal}
                      style={[
                        styles.notificationActionButton,
                        isSendingExternal && styles.notificationActionButtonDisabled,
                      ]}
                      onPress={() => onSendExternal(notification)}
                    >
                      <Send color={isSendingExternal ? '#64748b' : '#7c3aed'} size={14} strokeWidth={2.5} />
                      <Text style={styles.notificationActionText}>
                        {isSendingExternal ? 'Enviando' : 'Externo'}
                      </Text>
                    </Pressable>
                    <AlertStatusActions
                      alertId={notification.id}
                      alertKey={notification.acknowledgementKey}
                      alertSource="notification"
                      title={notification.title}
                      onRequestAlertStatus={onRequestAlertStatus}
                    />
                  </View>
                </View>
                <View style={styles.alertMetaBox}>
                  <Text style={styles.alertMeta}>{notification.count}</Text>
                  <Text style={styles.alertAction}>{notification.actionLabel}</Text>
                </View>
              </View>
            );
          })}
        </View>
      ) : (
        <View style={[styles.alertLine, styles.alertLineGreen]}>
          <View style={styles.alertIcon}>
            <CheckCircle2 color="#0f766e" size={19} strokeWidth={2.6} />
          </View>
          <View style={styles.alertCopy}>
            <Text style={styles.alertTitle}>Sin alertas automaticas</Text>
            <Text style={styles.alertText}>No hay pedidos nuevos sin atender, pagos Yape/Plin vencidos, entregas atrasadas, stock critico, resumen diario pendiente, outbox fallido ni errores recientes.</Text>
          </View>
        </View>
      )}
    </View>
  );
}

const getHealthToneStyle = (tone: OperationalHealthSummary['overallTone']) => {
  if (tone === 'red') {
    return styles.alertLineRed;
  }

  if (tone === 'yellow') {
    return styles.alertLineYellow;
  }

  return styles.alertLineGreen;
};

const getHealthToneColor = (tone: OperationalHealthSummary['overallTone']) => {
  if (tone === 'red') {
    return '#b42318';
  }

  if (tone === 'yellow') {
    return '#b45309';
  }

  return '#0f766e';
};

const getHealthIcon = (id: string, tone: OperationalHealthSummary['overallTone']) => {
  const color = getHealthToneColor(tone);

  if (id.includes('outbox')) {
    return <RefreshCw color={color} size={19} strokeWidth={2.6} />;
  }

  if (id.includes('errors') || id.includes('rate-limit')) {
    return <AlertCircle color={color} size={19} strokeWidth={2.6} />;
  }

  if (id.includes('proofs')) {
    return <CreditCard color={color} size={19} strokeWidth={2.6} />;
  }

  if (id.includes('backups')) {
    return <ShieldCheck color={color} size={19} strokeWidth={2.6} />;
  }

  if (id.includes('migrations')) {
    return <Database color={color} size={19} strokeWidth={2.6} />;
  }

  if (id.includes('external-alerts')) {
    return <Send color={color} size={19} strokeWidth={2.6} />;
  }

  return <CheckCircle2 color={color} size={19} strokeWidth={2.6} />;
};

export function OperationalHealthPanel({
  isRefreshing,
  onRequestAlertStatus,
  onRefresh,
  summary,
}: {
  isRefreshing: boolean;
  onRequestAlertStatus: (request: OperationalAlertActionRequest) => void;
  onRefresh: () => void;
  summary: OperationalHealthSummary;
}) {
  const statusLabel =
    summary.overallTone === 'red'
      ? 'Critico'
      : summary.overallTone === 'yellow'
        ? 'Atencion'
        : 'Estable';
  const statusStyle =
    summary.overallTone === 'red'
      ? styles.healthStatusPillRed
      : summary.overallTone === 'yellow'
        ? styles.healthStatusPillYellow
        : styles.healthStatusPillGreen;

  return (
    <View style={styles.alertsPanel}>
      <View style={styles.analyticsHeader}>
        <View>
          <Text style={styles.controlKicker}>Operaciones</Text>
          <Text style={styles.controlTitle}>Salud del sistema</Text>
        </View>
        <View style={styles.healthHeaderActions}>
          <View style={[styles.healthStatusPill, statusStyle]}>
            <Text style={styles.healthStatusText}>{statusLabel}</Text>
          </View>
          <Pressable
            disabled={isRefreshing}
            style={[
              styles.notificationActionButton,
              isRefreshing && styles.notificationActionButtonDisabled,
            ]}
            onPress={onRefresh}
          >
            <RefreshCw color={isRefreshing ? '#64748b' : '#0f172a'} size={14} strokeWidth={2.5} />
            <Text style={styles.notificationActionText}>{isRefreshing ? 'Leyendo' : 'Actualizar'}</Text>
          </Pressable>
        </View>
      </View>

      <View style={styles.controlGrid}>
        <View style={styles.controlItem}>
          <Text style={styles.controlLabel}>Pendientes</Text>
          <Text style={styles.controlValue}>{summary.totalOpenIssues}</Text>
        </View>
        <View style={styles.controlItem}>
          <Text style={styles.controlLabel}>Abuso RPC</Text>
          <Text style={styles.controlValue}>{summary.openRateLimitAlertCount}</Text>
        </View>
        <View style={styles.controlItem}>
          <Text style={styles.controlLabel}>Outbox</Text>
          <Text style={styles.controlValue}>{summary.failedOutboxCount}</Text>
        </View>
        <View style={styles.controlItem}>
          <Text style={styles.controlLabel}>Comprobantes</Text>
          <Text style={styles.controlValue}>{summary.pendingProofCount}</Text>
        </View>
        <View style={styles.controlItem}>
          <Text style={styles.controlLabel}>Migracion</Text>
          <Text style={styles.controlValue}>{summary.latestMigrationVersion ?? 'N/D'}</Text>
        </View>
        <View style={styles.controlItem}>
          <Text style={styles.controlLabel}>Envios fallidos</Text>
          <Text style={styles.controlValue}>{summary.externalAlertFailedCount}</Text>
        </View>
      </View>

      <View style={styles.alertList}>
        {summary.items.map((item) => (
          <View key={item.id} style={[styles.alertLine, getHealthToneStyle(item.tone)]}>
            <View style={styles.alertIcon}>{getHealthIcon(item.id, item.tone)}</View>
            <View style={styles.alertCopy}>
              <Text style={styles.alertTitle}>{item.label}</Text>
              <Text style={styles.alertText}>{item.detail}</Text>
              <AlertAcknowledgementMeta acknowledgement={item.acknowledgement} />
              {item.tone !== 'green' ? (
                <>
                  <AlertRunbook runbook={item.runbook} />
                  <View style={styles.notificationActionRow}>
                    <AlertStatusActions
                      alertId={item.id}
                      alertKey={item.acknowledgementKey}
                      alertSource="health"
                      title={item.label}
                      onRequestAlertStatus={onRequestAlertStatus}
                    />
                  </View>
                </>
              ) : null}
            </View>
            <View style={styles.alertMetaBox}>
              <Text style={styles.alertMeta}>{item.meta}</Text>
              <Text style={styles.alertAction}>{item.actionLabel}</Text>
            </View>
          </View>
        ))}
      </View>
    </View>
  );
}

const getHistoryToneStyle = (item: OperationalAlertHistoryItem) => {
  if (item.status === 'resolved' || item.status === 'ignored') {
    return styles.alertLineGreen;
  }

  if (item.severity === 'high' || item.severity === 'red') {
    return styles.alertLineRed;
  }

  if (item.severity === 'medium' || item.severity === 'yellow') {
    return styles.alertLineYellow;
  }

  return styles.alertLineBlue;
};

export function OperationalAlertHistoryPanel({
  history,
}: {
  history: OperationalAlertHistoryItem[];
}) {
  const openCount = history.filter((item) => item.status === 'open' || item.status === 'reviewed').length;
  const closedCount = history.filter((item) => item.status === 'resolved' || item.status === 'ignored').length;
  const recurringCount = history.filter((item) => item.occurrenceCount > 1).length;

  return (
    <View style={styles.alertsPanel}>
      <View style={styles.analyticsHeader}>
        <View>
          <Text style={styles.controlKicker}>Historial</Text>
          <Text style={styles.controlTitle}>Alertas operativas</Text>
        </View>
        <CalendarClock color={openCount > 0 ? '#b45309' : '#0f766e'} size={22} strokeWidth={2.4} />
      </View>

      <View style={styles.controlGrid}>
        <View style={styles.controlItem}>
          <Text style={styles.controlLabel}>Registradas</Text>
          <Text style={styles.controlValue}>{history.length}</Text>
        </View>
        <View style={styles.controlItem}>
          <Text style={styles.controlLabel}>Abiertas</Text>
          <Text style={styles.controlValue}>{openCount}</Text>
        </View>
        <View style={styles.controlItem}>
          <Text style={styles.controlLabel}>Cerradas</Text>
          <Text style={styles.controlValue}>{closedCount}</Text>
        </View>
        <View style={styles.controlItem}>
          <Text style={styles.controlLabel}>Recurrentes</Text>
          <Text style={styles.controlValue}>{recurringCount}</Text>
        </View>
      </View>

      {history.length > 0 ? (
        <View style={styles.alertList}>
          {history.slice(0, 8).map((item) => (
            <View key={`${item.alertSource}-${item.alertKey}-${item.id}`} style={[styles.alertLine, getHistoryToneStyle(item)]}>
              <View style={styles.alertIcon}>
                <CalendarClock color={item.status === 'resolved' || item.status === 'ignored' ? '#0f766e' : '#b45309'} size={19} strokeWidth={2.6} />
              </View>
              <View style={styles.alertCopy}>
                <Text style={styles.alertTitle}>{item.title}</Text>
                <Text style={styles.alertText}>{item.detail}</Text>
                <View style={styles.alertStateBadge}>
                  <Text style={styles.alertStateText}>
                    {alertHistoryStatusLabels[item.status]} - {alertHistorySourceLabels[item.alertSource]} - {formatAcknowledgementDate(item.lastSeenAt)}
                  </Text>
                  <Text style={styles.alertStateNote}>
                    {item.actorEmail ? `${item.actorEmail}` : 'Sin actor registrado'}
                    {item.note?.trim() ? ` - ${item.note.trim()}` : ''}
                  </Text>
                </View>
              </View>
              <View style={styles.alertMetaBox}>
                <Text style={styles.alertMeta}>{item.occurrenceCount}x</Text>
                <Text style={styles.alertAction}>{formatOpenMinutes(item.openMinutes)}</Text>
              </View>
            </View>
          ))}
        </View>
      ) : (
        <View style={[styles.alertLine, styles.alertLineGreen]}>
          <View style={styles.alertIcon}>
            <CheckCircle2 color="#0f766e" size={19} strokeWidth={2.6} />
          </View>
          <View style={styles.alertCopy}>
            <Text style={styles.alertTitle}>Sin historial remoto</Text>
            <Text style={styles.alertText}>Cuando el cron o el admin registren alertas, apareceran aqui con actor, nota, recurrencias y tiempo abierta.</Text>
          </View>
        </View>
      )}
    </View>
  );
}

const getHealthRunToneStyle = (run: OperationalHealthRun) => {
  if (run.status === 'failed') {
    return styles.alertLineRed;
  }

  if (run.status === 'warning' || run.status === 'running') {
    return styles.alertLineYellow;
  }

  return styles.alertLineGreen;
};

export function OperationalHealthRunsPanel({
  runs,
}: {
  runs: OperationalHealthRun[];
}) {
  const latestRun = runs[0];
  const failedCount = runs.filter((run) => run.status === 'failed').length;
  const warningCount = runs.filter((run) => run.status === 'warning').length;
  const totalSent = runs.reduce((total, run) => total + run.sentCount, 0);

  return (
    <View style={styles.alertsPanel}>
      <View style={styles.analyticsHeader}>
        <View>
          <Text style={styles.controlKicker}>Cron</Text>
          <Text style={styles.controlTitle}>Ejecuciones de salud</Text>
        </View>
        <Clock3 color={failedCount > 0 ? '#b42318' : '#0f766e'} size={22} strokeWidth={2.4} />
      </View>

      <View style={styles.controlGrid}>
        <View style={styles.controlItem}>
          <Text style={styles.controlLabel}>Ultimo estado</Text>
          <Text style={styles.controlValue}>{latestRun ? healthRunStatusLabels[latestRun.status] : 'N/D'}</Text>
        </View>
        <View style={styles.controlItem}>
          <Text style={styles.controlLabel}>Fallos</Text>
          <Text style={styles.controlValue}>{failedCount}</Text>
        </View>
        <View style={styles.controlItem}>
          <Text style={styles.controlLabel}>Alertas</Text>
          <Text style={styles.controlValue}>{warningCount}</Text>
        </View>
        <View style={styles.controlItem}>
          <Text style={styles.controlLabel}>Envios</Text>
          <Text style={styles.controlValue}>{totalSent}</Text>
        </View>
      </View>

      {runs.length > 0 ? (
        <View style={styles.alertList}>
          {runs.slice(0, 6).map((run) => (
            <View key={run.id} style={[styles.alertLine, getHealthRunToneStyle(run)]}>
              <View style={styles.alertIcon}>
                {run.status === 'ok' ? (
                  <CheckCircle2 color="#0f766e" size={19} strokeWidth={2.6} />
                ) : (
                  <AlertCircle color={run.status === 'failed' ? '#b42318' : '#b45309'} size={19} strokeWidth={2.6} />
                )}
              </View>
              <View style={styles.alertCopy}>
                <Text style={styles.alertTitle}>
                  {healthRunStatusLabels[run.status]} - {formatAcknowledgementDate(run.startedAt)}
                </Text>
                <Text style={styles.alertText}>
                  {run.source} - {run.openIssueCount} issue(s), {run.notifiedIssueCount} notificada(s), {run.sentCount} envio(s).
                </Text>
                {run.errors.length > 0 ? (
                  <View style={styles.alertStateBadge}>
                    <Text style={styles.alertStateText}>Errores</Text>
                    <Text style={styles.alertStateNote}>{run.errors.slice(0, 2).map(String).join(' | ')}</Text>
                  </View>
                ) : null}
              </View>
              <View style={styles.alertMetaBox}>
                <Text style={styles.alertMeta}>{formatDurationMs(run.durationMs)}</Text>
                <Text style={styles.alertAction}>{run.closedStaleCount} cierre(s)</Text>
              </View>
            </View>
          ))}
        </View>
      ) : (
        <View style={[styles.alertLine, styles.alertLineYellow]}>
          <View style={styles.alertIcon}>
            <Clock3 color="#b45309" size={19} strokeWidth={2.6} />
          </View>
          <View style={styles.alertCopy}>
            <Text style={styles.alertTitle}>Sin ejecuciones registradas</Text>
            <Text style={styles.alertText}>El historial aparecera despues del primer chequeo remoto.</Text>
          </View>
        </View>
      )}
    </View>
  );
}

export function PrivacyRetentionPanel({
  isRunning,
  onRunCleanup,
  policy,
  summary,
}: {
  isRunning: boolean;
  onRunCleanup: () => void;
  policy: PrivacyRetentionPolicy;
  summary: PrivacyRetentionCleanupSummary | null;
}) {
  return (
    <View style={styles.alertsPanel}>
      <View style={styles.analyticsHeader}>
        <View>
          <Text style={styles.controlKicker}>Privacidad</Text>
          <Text style={styles.controlTitle}>Retencion de datos</Text>
        </View>
        <ShieldCheck color="#0f172a" size={22} strokeWidth={2.4} />
      </View>

      <View style={styles.controlGrid}>
        <View style={styles.controlItem}>
          <Text style={styles.controlLabel}>Comprobantes</Text>
          <Text style={styles.controlValue}>{policy.paymentProofDays} dias</Text>
        </View>
        <View style={styles.controlItem}>
          <Text style={styles.controlLabel}>Errores app</Text>
          <Text style={styles.controlValue}>{policy.appErrorDays} dias</Text>
        </View>
        <View style={styles.controlItem}>
          <Text style={styles.controlLabel}>Backups</Text>
          <Text style={styles.controlValue}>{policy.backupDays} dias</Text>
        </View>
        <View style={styles.controlItem}>
          <Text style={styles.controlLabel}>Auditoria</Text>
          <Text style={styles.controlValue}>{policy.auditDays} dias</Text>
        </View>
      </View>

      {summary ? (
        <Text style={styles.backupPanelText}>
          Ultima limpieza: {summary.appErrorEventsRemoved} errores, {summary.auditEventsRemoved} auditorias, {summary.backupsRemoved} backups, {summary.adminOrderProofsRedacted + summary.customerOrderProofsRedacted} comprobantes.
        </Text>
      ) : (
        <Text style={styles.backupPanelText}>Telefonos de reportes se muestran enmascarados y los comprobantes antiguos se purgan segun politica.</Text>
      )}

      <Pressable
        disabled={isRunning}
        style={[styles.primaryButton, isRunning && styles.primaryButtonDisabled]}
        onPress={onRunCleanup}
      >
        <ShieldCheck color="#ffffff" size={17} strokeWidth={2.7} />
        <Text style={styles.primaryButtonText}>{isRunning ? 'Limpiando' : 'Ejecutar limpieza'}</Text>
      </Pressable>
    </View>
  );
}

export function QuickActionsPanel({
  lowStockCount,
  onAddProduct,
  onShowLowStock,
  onShowPending,
  pendingCount,
}: {
  pendingCount: number;
  lowStockCount: number;
  onAddProduct: () => void;
  onShowLowStock: () => void;
  onShowPending: () => void;
}) {
  return (
    <View style={styles.quickPanel}>
      <View style={styles.quickHeader}>
        <View>
          <Text style={styles.controlKicker}>Acciones rapidas</Text>
          <Text style={styles.controlTitle}>Atajos de operacion</Text>
        </View>
        <BadgeCheck color="#0f766e" size={22} strokeWidth={2.4} />
      </View>

      <View style={styles.quickGrid}>
        <QuickAction
          icon={<PackagePlus color="#ffffff" size={17} strokeWidth={2.7} />}
          label="Nuevo producto"
          meta="Publicar en catalogo"
          onPress={onAddProduct}
          tone="dark"
        />
        <QuickAction
          icon={<Clock3 color="#ffffff" size={17} strokeWidth={2.7} />}
          label="Pendientes"
          meta={`${pendingCount} por confirmar`}
          onPress={onShowPending}
          tone="blue"
        />
        <QuickAction
          icon={<ArrowDownRight color="#ffffff" size={17} strokeWidth={2.7} />}
          label="Stock bajo"
          meta={`${lowStockCount} alertas`}
          onPress={onShowLowStock}
          tone="red"
        />
      </View>
    </View>
  );
}

export function OperationalQueuePanel({
  onOpenOrders,
  orders,
}: {
  orders: AdminOrder[];
  onOpenOrders: () => void;
}) {
  if (orders.length === 0) {
    return (
      <View style={styles.operationalQueuePanel}>
        <View style={styles.operationalQueueHeader}>
          <View>
            <Text style={styles.controlKicker}>Cola operativa</Text>
            <Text style={styles.controlTitle}>Sin pedidos urgentes</Text>
          </View>
          <CheckCircle2 color="#0f766e" size={22} strokeWidth={2.4} />
        </View>
        <Text style={styles.operationalQueueEmpty}>No hay pedidos atrasados, pendientes o listos por atender.</Text>
      </View>
    );
  }

  return (
    <View style={styles.operationalQueuePanel}>
      <View style={styles.operationalQueueHeader}>
        <View>
          <Text style={styles.controlKicker}>Cola operativa</Text>
          <Text style={styles.controlTitle}>Siguiente a atender</Text>
        </View>
        <Pressable style={styles.smallButton} onPress={onOpenOrders}>
          <Text style={styles.smallButtonText}>Ver todo</Text>
        </Pressable>
      </View>

      <View style={styles.operationalQueueList}>
        {orders.map((order) => {
          const status = orderStatusMeta[order.status];
          const delayed = isDelayedOrder(order);

          return (
            <Pressable key={`queue-${order.id}`} style={styles.operationalQueueLine} onPress={onOpenOrders}>
              <View style={[styles.operationalQueueStatusDot, delayed && styles.operationalQueueStatusDotDelayed]} />
              <View style={styles.operationalQueueCopy}>
                <Text numberOfLines={1} style={styles.operationalQueueTitle}>
                  {order.customerName}
                </Text>
                <Text numberOfLines={1} style={styles.operationalQueueMeta}>
                  {status.label} · {formatAgeLabel(getOrderAgeMinutes(order.createdAt))}
                </Text>
              </View>
              <Text style={styles.operationalQueueTotal}>{formatCurrency(order.total)}</Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

export function QuickAction({
  icon,
  label,
  meta,
  onPress,
  tone,
}: {
  icon: React.ReactNode;
  label: string;
  meta: string;
  onPress: () => void;
  tone: 'blue' | 'dark' | 'red';
}) {
  const toneStyle = tone === 'blue' ? styles.quickIconBlue : tone === 'red' ? styles.quickIconRed : styles.quickIconDark;

  return (
    <Pressable style={styles.quickAction} onPress={onPress}>
      <View style={[styles.quickIcon, toneStyle]}>{icon}</View>
      <View style={styles.quickActionCopy}>
        <Text style={styles.quickLabel}>{label}</Text>
        <Text numberOfLines={1} style={styles.quickMeta}>
          {meta}
        </Text>
      </View>
    </Pressable>
  );
}

export function BusinessPulsePanel({
  cashPendingTotal,
  delayedCount,
  lowStockCount,
  payments,
  stats,
  statusCounts,
  topProductName,
}: {
  cashPendingTotal: number;
  delayedCount: number;
  lowStockCount: number;
  payments: PaymentSummary[];
  stats: DashboardStats;
  statusCounts: Record<OrderStatus, number>;
  topProductName: string;
}) {
  const dailyGoal = 500;
  const dailyProgress = Math.min(100, Math.round((stats.salesToday / dailyGoal) * 100));
  const activeFunnelTotal = Math.max(
    1,
    statusCounts.pending + statusCounts.confirmed + statusCounts.ready,
  );
  const paymentLeader = payments.reduce(
    (leader, payment) => (payment.total > leader.total ? payment : leader),
    payments[0] ?? { count: 0, method: 'Efectivo' as PaymentMethod, total: 0 },
  );
  const pendingWidth = `${Math.max(8, Math.round((statusCounts.pending / activeFunnelTotal) * 100))}%` as const;
  const confirmedWidth = `${Math.max(8, Math.round((statusCounts.confirmed / activeFunnelTotal) * 100))}%` as const;
  const readyWidth = `${Math.max(8, Math.round((statusCounts.ready / activeFunnelTotal) * 100))}%` as const;

  return (
    <View style={styles.businessPulsePanel}>
      <View style={styles.businessPulseHeader}>
        <View>
          <Text style={styles.controlKicker}>Dashboard ejecutivo</Text>
          <Text style={styles.businessPulseTitle}>Pulso del negocio</Text>
        </View>
        <View style={styles.businessPulseBadge}>
          <TrendingUp color="#0f766e" size={16} strokeWidth={2.6} />
          <Text style={styles.businessPulseBadgeText}>{dailyProgress}% meta</Text>
        </View>
      </View>

      <View style={styles.businessPulseHero}>
        <View>
          <Text style={styles.businessPulseHeroLabel}>Ventas de hoy</Text>
          <Text style={styles.businessPulseHeroValue}>{formatCurrency(stats.salesToday)}</Text>
          <Text style={styles.businessPulseHeroHint}>Meta referencial {formatCurrency(dailyGoal)}</Text>
        </View>
        <View style={styles.businessPulseGoal}>
          <View style={styles.businessPulseGoalTrack}>
            <View style={[styles.businessPulseGoalBar, { width: `${dailyProgress}%` }]} />
          </View>
          <Text style={styles.businessPulseGoalText}>{stats.ordersToday} pedidos hoy</Text>
        </View>
      </View>

      <View style={styles.businessPulseGrid}>
        <PulseMetric label="Ticket prom." value={formatCurrency(stats.averageTicket)} />
        <PulseMetric label="Pago lider" value={paymentLeader.method} />
        <PulseMetric label="Efectivo pendiente" value={formatCurrency(cashPendingTotal)} />
        <PulseMetric label="Alertas" value={`${delayedCount + lowStockCount}`} />
      </View>

      <View style={styles.businessFunnelPanel}>
        <View style={styles.businessFunnelTop}>
          <Text style={styles.businessFunnelTitle}>Flujo activo</Text>
          <Text style={styles.businessFunnelMeta}>{stats.activeOrders} pedidos abiertos</Text>
        </View>
        <View style={styles.businessFunnelBars}>
          <View style={[styles.businessFunnelBar, styles.businessFunnelPending, { width: pendingWidth }]} />
          <View style={[styles.businessFunnelBar, styles.businessFunnelConfirmed, { width: confirmedWidth }]} />
          <View style={[styles.businessFunnelBar, styles.businessFunnelReady, { width: readyWidth }]} />
        </View>
        <View style={styles.businessFunnelLegend}>
          <Text style={styles.businessFunnelLegendText}>Pend. {statusCounts.pending}</Text>
          <Text style={styles.businessFunnelLegendText}>Conf. {statusCounts.confirmed}</Text>
          <Text style={styles.businessFunnelLegendText}>Listos {statusCounts.ready}</Text>
        </View>
      </View>

      <View style={styles.businessPulseProduct}>
        <Text style={styles.businessPulseProductLabel}>Producto que empuja ventas</Text>
        <Text numberOfLines={1} style={styles.businessPulseProductName}>{topProductName}</Text>
      </View>
    </View>
  );
}

export function PulseMetric({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.pulseMetric}>
      <Text style={styles.pulseMetricLabel}>{label}</Text>
      <Text numberOfLines={1} style={styles.pulseMetricValue}>
        {value}
      </Text>
    </View>
  );
}

export function TopProductsPanel({ products }: { products: Product[] }) {
  const maxSold = Math.max(...products.map((product) => product.soldCount ?? 0), 1);

  return (
    <View style={styles.analyticsPanel}>
      <View style={styles.analyticsHeader}>
        <View>
          <Text style={styles.controlKicker}>Rendimiento</Text>
          <Text style={styles.controlTitle}>Productos mas vendidos</Text>
        </View>
        <TrendingUp color="#0f766e" size={22} strokeWidth={2.4} />
      </View>

      {products.map((product) => {
        const soldCount = product.soldCount ?? 0;
        const percent = `${Math.max(8, Math.round((soldCount / maxSold) * 100))}%` as const;

        return (
          <View key={product.id} style={styles.rankLine}>
            <View style={styles.rankTop}>
              <Text numberOfLines={1} style={styles.rankName}>
                {product.name}
              </Text>
              <Text style={styles.rankCount}>{soldCount} ventas</Text>
            </View>
            <View style={styles.rankTrack}>
              <View style={[styles.rankBar, { width: percent }]} />
            </View>
          </View>
        );
      })}
    </View>
  );
}

export function PaymentSummaryPanel({ payments }: { payments: PaymentSummary[] }) {
  const maxTotal = Math.max(...payments.map((payment) => payment.total), 1);

  return (
    <View style={styles.analyticsPanel}>
      <View style={styles.analyticsHeader}>
        <View>
          <Text style={styles.controlKicker}>Cobros</Text>
          <Text style={styles.controlTitle}>Metodos de pago</Text>
        </View>
        <CreditCard color="#2563eb" size={22} strokeWidth={2.4} />
      </View>

      {payments.map((payment) => {
        const percent = `${Math.max(8, Math.round((payment.total / maxTotal) * 100))}%` as const;

        return (
          <View key={payment.method} style={styles.paymentLine}>
            <View style={styles.paymentTop}>
              <View style={styles.paymentMethod}>
                <View style={styles.paymentDot} />
                <Text style={styles.paymentName}>{payment.method}</Text>
              </View>
              <Text style={styles.paymentAmount}>{formatCurrency(payment.total)}</Text>
            </View>
            <View style={styles.rankTrack}>
              <View style={[styles.paymentBar, { width: percent }]} />
            </View>
            <Text style={styles.paymentCount}>{payment.count} pedidos</Text>
          </View>
        );
      })}
    </View>
  );
}

export function ReportProductsPanel({
  products,
}: {
  products: AdminReportProduct[];
}) {
  const formatPercent = (value: number) => `${Math.round(value * 100)}%`;

  return (
    <View style={styles.analyticsPanel}>
      <View style={styles.analyticsHeader}>
        <View>
          <Text style={styles.controlKicker}>Finanzas</Text>
          <Text style={styles.controlTitle}>Margen real por producto</Text>
        </View>
      </View>
      {products.length === 0 ? (
        <Text style={styles.emptyInlineText}>Aun no hay ventas para calcular.</Text>
      ) : (
        products.slice(0, 8).map((product) => (
          <View key={product.productId || product.name} style={styles.reportLine}>
            <View style={styles.reportCopy}>
              <Text numberOfLines={1} style={styles.reportName}>{product.name}</Text>
              <Text style={styles.reportMeta}>
                {product.quantity} unidades · costo {formatCurrency(product.cost)} · margen {formatPercent(product.marginRate)}
              </Text>
              {product.lowMarginAlert ? (
                <Text style={styles.reportWarning}>Vende alto con margen bajo</Text>
              ) : null}
            </View>
            <View style={styles.reportAmounts}>
              <Text style={styles.reportRevenue}>{formatCurrency(product.revenue)}</Text>
              <Text style={styles.reportProfit}>{formatCurrency(product.profit)}</Text>
            </View>
          </View>
        ))
      )}
    </View>
  );
}

export function OrderCalendarPanel({ days }: { days: AdminReportDay[] }) {
  return (
    <View style={styles.analyticsPanel}>
      <View style={styles.analyticsHeader}>
        <View>
          <Text style={styles.controlKicker}>Calendario</Text>
          <Text style={styles.controlTitle}>Utilidad por dia</Text>
        </View>
        <CalendarClock color="#0f172a" size={22} strokeWidth={2.4} />
      </View>
      {days.map((day) => (
        <View key={day.day} style={styles.calendarLine}>
          <View>
            <Text style={styles.calendarDay}>{day.day}</Text>
            <Text style={styles.calendarCount}>
              {day.count} pedidos · costo {formatCurrency(day.cost)}
            </Text>
          </View>
          <View style={styles.reportAmounts}>
            <Text style={styles.calendarTotal}>{formatCurrency(day.total)}</Text>
            <Text style={styles.reportProfit}>{formatCurrency(day.profit)}</Text>
          </View>
        </View>
      ))}
    </View>
  );
}
