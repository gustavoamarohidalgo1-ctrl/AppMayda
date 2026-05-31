import type { StoredAdminBackupRecord } from '../services/adminBackupService';
import type { AdminOrder } from '../services/adminOrderService';
import type { AppErrorEvent } from './errorMonitoring';
import type { OutboxEntry } from './outbox';

export const EXPECTED_SCHEMA_MIGRATION_VERSION = '049';

export type RpcRateLimitAlert = {
  bucket: string;
  firstSeenAt: string;
  id: string;
  lastSeenAt: string;
  maxRequests: number;
  observedCount: number;
  status: 'acknowledged' | 'open';
  windowSeconds: number;
  windowStart: string;
};

export type SchemaMigrationRecord = {
  appliedAt: string;
  name: string;
  source: 'bootstrap' | 'manual' | 'migration';
  version: string;
};

export type ExternalAlertChannel = 'email' | 'slack' | 'webhook' | 'whatsapp';
export type ExternalAlertDeliveryStatus = 'failed' | 'sent' | 'skipped';

export type ExternalAlertDelivery = {
  channel: ExternalAlertChannel;
  createdAt: string;
  errorMessage?: string;
  id: string;
  notificationId: string;
  responseStatus?: number;
  status: ExternalAlertDeliveryStatus;
};

export type OperationalHealthRunStatus = 'failed' | 'ok' | 'running' | 'warning';

export type OperationalHealthRun = {
  channels: string[];
  closedStaleCount: number;
  createdAt: string;
  durationMs?: number;
  errors: unknown[];
  finishedAt?: string;
  id: string;
  issues: unknown[];
  notifiedIssueCount: number;
  openIssueCount: number;
  sentCount: number;
  source: string;
  startedAt: string;
  status: OperationalHealthRunStatus;
};

export type OperationalHealthTone = 'green' | 'red' | 'yellow';
export type OperationalAlertAcknowledgementStatus = 'ignored' | 'resolved' | 'reviewed';
export type OperationalAlertSource = 'dashboard' | 'health' | 'notification';

export type OperationalRunbookStep = {
  detail: string;
  title: string;
};

export type OperationalRunbook = {
  steps: OperationalRunbookStep[];
  summary: string;
};

export type OperationalAlertAcknowledgement = {
  actorEmail: string;
  alertId: string;
  alertKey: string;
  alertSource: OperationalAlertSource;
  createdAt: string;
  id: string;
  note: string;
  status: OperationalAlertAcknowledgementStatus;
  updatedAt: string;
};

export type OperationalAlertEventStatus = 'ignored' | 'open' | 'resolved' | 'reviewed';

export type OperationalAlertEvent = {
  acknowledgedAt?: string;
  acknowledgedBy?: string;
  acknowledgementNote?: string;
  alertId: string;
  alertKey: string;
  alertSource: OperationalAlertSource;
  closedAt?: string;
  createdAt: string;
  detail: string;
  firstSeenAt: string;
  id: string;
  lastNotifiedAt?: string;
  lastSeenAt: string;
  occurrenceCount: number;
  severity: 'green' | 'high' | 'low' | 'medium' | 'red' | 'yellow';
  status: OperationalAlertEventStatus;
  title: string;
  updatedAt: string;
};

export type OperationalAlertHistoryItem = {
  actorEmail?: string;
  alertId: string;
  alertKey: string;
  alertSource: OperationalAlertSource;
  detail: string;
  firstSeenAt: string;
  id: string;
  lastSeenAt: string;
  note?: string;
  occurrenceCount: number;
  openMinutes: number;
  severity: OperationalAlertEvent['severity'];
  status: OperationalAlertEventStatus;
  title: string;
};

export type OperationalHealthItem = {
  acknowledgement?: OperationalAlertAcknowledgement;
  acknowledgementKey: string;
  actionLabel: string;
  detail: string;
  id: string;
  label: string;
  meta: string;
  runbook: OperationalRunbook;
  tone: OperationalHealthTone;
};

export type OperationalHealthSummary = {
  externalAlertFailedCount: number;
  failedOutboxCount: number;
  latestBackupAgeHours?: number;
  latestBackupAt?: string;
  latestMigrationVersion?: string;
  openRateLimitAlertCount: number;
  overallTone: OperationalHealthTone;
  pendingProofCount: number;
  recentErrorCount: number;
  schemaMigrationBehind: boolean;
  totalOpenIssues: number;
  items: OperationalHealthItem[];
};

const getTimestamp = (value?: string) => {
  const timestamp = Date.parse(value ?? '');

  return Number.isNaN(timestamp) ? 0 : timestamp;
};

const getAgeHours = (value: string | undefined, now: Date) => {
  const timestamp = getTimestamp(value);

  if (timestamp === 0) {
    return undefined;
  }

  return Math.max(0, Math.floor((now.getTime() - timestamp) / (60 * 60 * 1000)));
};

const isRecentError = (event: AppErrorEvent, now: Date, windowHours: number) => {
  const timestamp = getTimestamp(event.createdAt);

  return timestamp === 0 || now.getTime() - timestamp <= windowHours * 60 * 60 * 1000;
};

const compareMigrationVersions = (current: string | undefined, expected: string) =>
  Number(current ?? 0) - Number(expected);

const getOpenMinutes = (startedAt: string, endedAt: string | undefined, now: Date) => {
  const startTimestamp = getTimestamp(startedAt);
  const endTimestamp = getTimestamp(endedAt) || now.getTime();

  if (startTimestamp === 0) {
    return 0;
  }

  return Math.max(0, Math.floor((endTimestamp - startTimestamp) / 60000));
};

export const isOperationalAlertClosed = (acknowledgement?: OperationalAlertAcknowledgement) =>
  acknowledgement?.status === 'ignored' || acknowledgement?.status === 'resolved';

export const getLatestOperationalAlertAcknowledgement = ({
  acknowledgements,
  alertKey,
  alertSource,
}: {
  acknowledgements: OperationalAlertAcknowledgement[];
  alertKey: string;
  alertSource: OperationalAlertSource;
}) =>
  acknowledgements
    .filter((acknowledgement) =>
      acknowledgement.alertSource === alertSource && acknowledgement.alertKey === alertKey,
    )
    .sort((first, second) => getTimestamp(second.updatedAt) - getTimestamp(first.updatedAt))[0];

export const buildOperationalAlertHistory = ({
  acknowledgements,
  events,
  now = new Date(),
}: {
  acknowledgements: OperationalAlertAcknowledgement[];
  events: OperationalAlertEvent[];
  now?: Date;
}): OperationalAlertHistoryItem[] => {
  const eventKeys = new Set(events.map((event) => `${event.alertSource}:${event.alertKey}`));
  const eventRows = events.map((event) => {
    const acknowledgement = getLatestOperationalAlertAcknowledgement({
      acknowledgements,
      alertKey: event.alertKey,
      alertSource: event.alertSource,
    });
    const status = acknowledgement?.status ?? event.status;
    const closedAt = status === 'resolved' || status === 'ignored'
      ? acknowledgement?.updatedAt ?? event.closedAt ?? event.updatedAt
      : event.closedAt;

    return {
      actorEmail: acknowledgement?.actorEmail ?? event.acknowledgedBy,
      alertId: event.alertId,
      alertKey: event.alertKey,
      alertSource: event.alertSource,
      detail: event.detail,
      firstSeenAt: event.firstSeenAt,
      id: event.id,
      lastSeenAt: event.lastSeenAt,
      note: acknowledgement?.note ?? event.acknowledgementNote,
      occurrenceCount: event.occurrenceCount,
      openMinutes: getOpenMinutes(event.firstSeenAt, closedAt, now),
      severity: event.severity,
      status,
      title: event.title,
    };
  });
  const acknowledgementOnlyRows = acknowledgements
    .filter((acknowledgement) => !eventKeys.has(`${acknowledgement.alertSource}:${acknowledgement.alertKey}`))
    .map((acknowledgement) => ({
      actorEmail: acknowledgement.actorEmail,
      alertId: acknowledgement.alertId,
      alertKey: acknowledgement.alertKey,
      alertSource: acknowledgement.alertSource,
      detail: acknowledgement.note || `Alerta ${acknowledgement.status}.`,
      firstSeenAt: acknowledgement.createdAt,
      id: acknowledgement.id,
      lastSeenAt: acknowledgement.updatedAt,
      note: acknowledgement.note,
      occurrenceCount: 1,
      openMinutes: getOpenMinutes(acknowledgement.createdAt, acknowledgement.updatedAt, now),
      severity: 'low' as const,
      status: acknowledgement.status,
      title: acknowledgement.alertId,
    }));

  return [...eventRows, ...acknowledgementOnlyRows].sort(
    (first, second) => getTimestamp(second.lastSeenAt) - getTimestamp(first.lastSeenAt),
  );
};

const createHealthAlertKey = (id: string, tone: OperationalHealthTone, meta: string) =>
  `${id}:${tone}:${meta}`;

const attachHealthAcknowledgement = (
  item: Omit<OperationalHealthItem, 'acknowledgement' | 'acknowledgementKey'>,
  acknowledgements: OperationalAlertAcknowledgement[],
): OperationalHealthItem | null => {
  const acknowledgementKey = createHealthAlertKey(item.id, item.tone, item.meta);
  const acknowledgement = getLatestOperationalAlertAcknowledgement({
    acknowledgements,
    alertKey: acknowledgementKey,
    alertSource: 'health',
  });

  if (isOperationalAlertClosed(acknowledgement)) {
    return null;
  }

  return {
    ...item,
    acknowledgement,
    acknowledgementKey,
  };
};

export const buildOperationalHealthSummary = ({
  alertAcknowledgements = [],
  appErrorEvents,
  backupRecords,
  externalAlertDeliveries,
  expectedMigrationVersion = EXPECTED_SCHEMA_MIGRATION_VERSION,
  now = new Date(),
  orders,
  outboxEntries,
  rpcRateLimitAlerts,
  schemaMigrations,
}: {
  alertAcknowledgements?: OperationalAlertAcknowledgement[];
  appErrorEvents: AppErrorEvent[];
  backupRecords: StoredAdminBackupRecord[];
  externalAlertDeliveries: ExternalAlertDelivery[];
  expectedMigrationVersion?: string;
  now?: Date;
  orders: AdminOrder[];
  outboxEntries: OutboxEntry[];
  rpcRateLimitAlerts: RpcRateLimitAlert[];
  schemaMigrations: SchemaMigrationRecord[];
}): OperationalHealthSummary => {
  const failedOutboxEntries = outboxEntries.filter((entry) => entry.status === 'failed' || entry.status === 'conflict');
  const recentErrors = appErrorEvents.filter((event) =>
    event.severity !== 'warning' && isRecentError(event, now, 24),
  );
  const openRateLimitAlerts = rpcRateLimitAlerts.filter((alert) => alert.status === 'open');
  const failedExternalDeliveries = externalAlertDeliveries.filter((delivery) => delivery.status === 'failed');
  const pendingProofOrders = orders.filter((order) =>
    order.paymentMethod !== 'Efectivo' &&
    order.status !== 'cancelled' &&
    (
      order.paymentStatus === 'review_required' ||
      (
        order.paymentStatus === 'pending' &&
        Boolean(order.paymentProofImageUrl || order.paymentOperationNumber || order.paymentProofSubmittedAt)
      )
    ),
  );
  const latestBackup = [...backupRecords].sort(
    (first, second) => getTimestamp(second.createdAt) - getTimestamp(first.createdAt),
  )[0];
  const latestBackupAgeHours = getAgeHours(latestBackup?.createdAt, now);
  const migrationVersions = schemaMigrations
    .map((migration) => migration.version)
    .sort((first, second) => Number(first) - Number(second));
  const latestMigrationVersion = migrationVersions[migrationVersions.length - 1];
  const schemaMigrationBehind = compareMigrationVersions(latestMigrationVersion, expectedMigrationVersion) < 0;
  const backupMissingOrStale = !latestBackup || latestBackupAgeHours === undefined || latestBackupAgeHours > 48;
  const rawItems: Array<Omit<OperationalHealthItem, 'acknowledgement' | 'acknowledgementKey'>> = [
    {
      actionLabel: failedOutboxEntries.length > 0 ? 'Revisar' : 'OK',
      detail: failedOutboxEntries.length > 0
        ? `${failedOutboxEntries.filter((entry) => entry.status === 'conflict').length} conflictos y ${failedOutboxEntries.filter((entry) => entry.status === 'failed').length} fallas.`
        : 'No hay acciones locales bloqueadas.',
      id: 'health-outbox',
      label: 'Outbox fallido',
      meta: String(failedOutboxEntries.length),
      runbook: {
        summary: 'Recuperar acciones locales bloqueadas antes de que se acumulen pedidos o cambios de stock.',
        steps: [
          { title: 'Abrir sincronizacion', detail: 'Revisa conflictos y fallas en el centro de sincronizacion.' },
          { title: 'Reintentar con red estable', detail: 'Ejecuta reintento manual y observa si cambia a sincronizado.' },
          { title: 'Resolver conflicto', detail: 'Si el servidor rechazo el payload, compara local vs remoto y decide conservar, descartar o corregir.' },
        ],
      },
      tone: failedOutboxEntries.length > 0 ? 'red' : 'green',
    },
    {
      actionLabel: recentErrors.length > 0 ? 'Ver reportes' : 'OK',
      detail: recentErrors.length > 0
        ? `${recentErrors.length} error(es) no-warning en las ultimas 24 h.`
        : 'Sin errores recientes de severidad alta.',
      id: 'health-errors',
      label: 'Errores recientes',
      meta: String(recentErrors.length),
      runbook: {
        summary: 'Reducir errores repetidos antes de que afecten checkout, admin o respaldo.',
        steps: [
          { title: 'Abrir reportes', detail: 'Agrupa por pantalla, accion y severidad para encontrar el origen dominante.' },
          { title: 'Reproducir flujo', detail: 'Prueba el flujo exacto con el usuario, pedido o producto afectado.' },
          { title: 'Registrar seguimiento', detail: 'Si no se corrige en el momento, deja la alerta revisada con nota y responsable.' },
        ],
      },
      tone: recentErrors.length > 5 ? 'red' : recentErrors.length > 0 ? 'yellow' : 'green',
    },
    {
      actionLabel: openRateLimitAlerts.length > 0 ? 'Revisar abuso' : 'OK',
      detail: openRateLimitAlerts.length > 0
        ? `${openRateLimitAlerts[0]?.bucket ?? 'rpc'} alcanzo limite de uso.`
        : 'No hay ventanas de rate limit abiertas.',
      id: 'health-rate-limit',
      label: 'Abuso RPC',
      meta: String(openRateLimitAlerts.length),
      runbook: {
        summary: 'Confirmar si el trafico viene de ataque, loop de app o uso legitimo inusual.',
        steps: [
          { title: 'Revisar bucket', detail: 'Identifica el RPC afectado y la ventana con mas intentos.' },
          { title: 'Comparar cliente/IP', detail: 'Busca loops por dispositivo o trafico externo repetitivo.' },
          { title: 'Escalar bloqueo', detail: 'Si continua, aplica bloqueo en Cloudflare/API Gateway o reduce limites temporalmente.' },
        ],
      },
      tone: openRateLimitAlerts.length > 0 ? 'red' : 'green',
    },
    {
      actionLabel: pendingProofOrders.length > 0 ? 'Conciliar' : 'OK',
      detail: pendingProofOrders.length > 0
        ? 'Hay pagos digitales con evidencia pendiente de verificacion.'
        : 'No hay comprobantes esperando revision.',
      id: 'health-payment-proofs',
      label: 'Comprobantes pendientes',
      meta: String(pendingProofOrders.length),
      runbook: {
        summary: 'Cerrar pagos digitales que ya tienen evidencia antes de preparar o entregar pedidos.',
        steps: [
          { title: 'Abrir pedidos', detail: 'Filtra pagos en revision y ordena por antiguedad.' },
          { title: 'Validar operacion', detail: 'Compara monto, telefono, fecha y numero de operacion contra Yape/Plin.' },
          { title: 'Actualizar pago', detail: 'Marca verificado, rechazado o pide nuevo comprobante segun corresponda.' },
        ],
      },
      tone: pendingProofOrders.length > 0 ? 'yellow' : 'green',
    },
    {
      actionLabel: backupMissingOrStale ? 'Crear backup' : 'OK',
      detail: latestBackup
        ? `Ultimo respaldo hace ${latestBackupAgeHours ?? 0} h.`
        : 'No hay respaldo local o remoto registrado.',
      id: 'health-backups',
      label: 'Backups',
      meta: latestBackup ? `${latestBackupAgeHours ?? 0} h` : '0',
      runbook: {
        summary: 'Mantener un punto de recuperacion fresco para pedidos, caja, clientes e inventario.',
        steps: [
          { title: 'Crear respaldo', detail: 'Genera un backup manual si el ultimo supera la ventana operativa.' },
          { title: 'Verificar contenido', detail: 'Confirma que incluya productos, pedidos, caja, auditoria y stock.' },
          { title: 'Probar recuperacion', detail: 'Si hay sospecha de corrupcion, ejecuta un recovery drill en staging.' },
        ],
      },
      tone: backupMissingOrStale ? 'yellow' : 'green',
    },
    {
      actionLabel: schemaMigrationBehind ? 'Aplicar migracion' : 'OK',
      detail: latestMigrationVersion
        ? `Base en ${latestMigrationVersion}; esperado ${expectedMigrationVersion}.`
        : `No se pudo leer schema_migrations; esperado ${expectedMigrationVersion}.`,
      id: 'health-migrations',
      label: 'Migraciones',
      meta: latestMigrationVersion ?? 'N/D',
      runbook: {
        summary: 'Alinear staging/produccion con la ultima migracion local antes de publicar.',
        steps: [
          { title: 'Comparar versiones', detail: 'Revisa schema_migrations contra la version esperada local.' },
          { title: 'Aplicar pendiente', detail: 'Ejecuta migraciones numericas faltantes en Supabase.' },
          { title: 'Validar release', detail: 'Corre release:migrations, validate y smoke antes de seguir.' },
        ],
      },
      tone: schemaMigrationBehind ? 'red' : 'green',
    },
    {
      actionLabel: failedExternalDeliveries.length > 0 ? 'Revisar canal' : 'OK',
      detail: failedExternalDeliveries.length > 0
        ? `${failedExternalDeliveries.length} envio(s) externo(s) fallaron.`
        : 'Los envios externos recientes no reportan fallas.',
      id: 'health-external-alerts',
      label: 'Alertas externas',
      meta: String(failedExternalDeliveries.length),
      runbook: {
        summary: 'Restaurar canales externos para que abuso, errores o stock critico salgan del admin.',
        steps: [
          { title: 'Revisar secretos', detail: 'Confirma webhooks y destinatarios configurados en Supabase.' },
          { title: 'Probar canal', detail: 'Reenvia una alerta y observa codigo de respuesta por canal.' },
          { title: 'Cambiar destino', detail: 'Si un proveedor falla, usa webhook general como respaldo temporal.' },
        ],
      },
      tone: failedExternalDeliveries.length > 0 ? 'yellow' : 'green',
    },
  ];
  const items = rawItems
    .map((item) => attachHealthAcknowledgement(item, alertAcknowledgements))
    .filter((item): item is OperationalHealthItem => item !== null);
  const totalOpenIssues = items.filter((item) => item.tone !== 'green').length;
  const overallTone = items.some((item) => item.tone === 'red')
    ? 'red'
    : items.some((item) => item.tone === 'yellow')
      ? 'yellow'
      : 'green';

  return {
    externalAlertFailedCount: failedExternalDeliveries.length,
    failedOutboxCount: failedOutboxEntries.length,
    latestBackupAgeHours,
    latestBackupAt: latestBackup?.createdAt,
    latestMigrationVersion,
    openRateLimitAlertCount: openRateLimitAlerts.length,
    overallTone,
    pendingProofCount: pendingProofOrders.length,
    recentErrorCount: recentErrors.length,
    schemaMigrationBehind,
    totalOpenIssues,
    items,
  };
};
