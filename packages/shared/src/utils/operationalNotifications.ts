import type { AdminOrder } from '../services/adminOrderService';
import type { Product } from '../types/shop';
import { formatCurrency } from './currency';
import type { AppErrorEvent } from './errorMonitoring';
import type { OutboxEntry } from './outbox';
import {
  getLatestOperationalAlertAcknowledgement,
  isOperationalAlertClosed,
  type OperationalAlertAcknowledgement,
  type OperationalRunbook,
  type RpcRateLimitAlert,
} from './operationalHealth';

export type OperationalNotificationKind =
  | 'backup_error'
  | 'daily_owner_summary'
  | 'delayed_order'
  | 'error_spike'
  | 'new_order'
  | 'outbox_failed'
  | 'payment_pending_stale'
  | 'payment_review_stale'
  | 'privacy_retention_error'
  | 'rate_limit_abuse'
  | 'staging_failure'
  | 'stock_critical';

export type OperationalNotificationSeverity = 'high' | 'medium' | 'low';
export type OperationalNotificationChannel = 'email' | 'panel' | 'slack' | 'webhook' | 'whatsapp';
export type OperationalNotificationTarget = 'backup' | 'dashboard' | 'orders' | 'products' | 'reports';

export type OperationalNotification = {
  acknowledgement?: OperationalAlertAcknowledgement;
  acknowledgementKey: string;
  actionLabel: string;
  channels: OperationalNotificationChannel[];
  count: number;
  createdAt: string;
  detail: string;
  id: string;
  kind: OperationalNotificationKind;
  runbook: OperationalRunbook;
  severity: OperationalNotificationSeverity;
  target: OperationalNotificationTarget;
  title: string;
};

export type OperationalNotificationPolicy = {
  backupErrorWindowHours: number;
  dailySummaryHour: number;
  errorSpikeMinCount: number;
  newOrderMinutes: number;
  paymentPendingMinutes: number;
  paymentReviewMinutes: number;
};

export const DEFAULT_OPERATIONAL_NOTIFICATION_POLICY: OperationalNotificationPolicy = {
  backupErrorWindowHours: 24,
  dailySummaryHour: 20,
  errorSpikeMinCount: 5,
  newOrderMinutes: 15,
  paymentPendingMinutes: 45,
  paymentReviewMinutes: 60,
};

type OperationalNotificationDraft = Omit<OperationalNotification, 'acknowledgement' | 'acknowledgementKey' | 'runbook'>;

const severityRank: Record<OperationalNotificationSeverity, number> = {
  high: 0,
  medium: 1,
  low: 2,
};

const getTimestamp = (value?: string) => {
  const timestamp = Date.parse(value ?? '');

  return Number.isNaN(timestamp) ? 0 : timestamp;
};

const getAgeMinutes = (value: string | undefined, now: Date) => {
  const timestamp = getTimestamp(value);

  if (timestamp === 0) {
    return 0;
  }

  return Math.max(0, Math.floor((now.getTime() - timestamp) / 60000));
};

const formatAge = (minutes: number) => {
  if (minutes < 60) {
    return `${minutes} min`;
  }

  const hours = Math.floor(minutes / 60);
  const remainingMinutes = minutes % 60;

  return remainingMinutes > 0 ? `${hours} h ${remainingMinutes} min` : `${hours} h`;
};

const isRecentError = (event: AppErrorEvent, now: Date, windowHours: number) => {
  const timestamp = getTimestamp(event.createdAt);

  return timestamp === 0 || now.getTime() - timestamp <= windowHours * 60 * 60 * 1000;
};

const digitalPaymentMethods = new Set<AdminOrder['paymentMethod']>(['Yape', 'Plin']);

const isActiveOrder = (order: AdminOrder) => !['cancelled', 'delivered'].includes(order.status);

const isDigitalPaymentOrder = (order: AdminOrder) => digitalPaymentMethods.has(order.paymentMethod);

const getBusinessDateKey = (date: Date) => [
  date.getFullYear(),
  String(date.getMonth() + 1).padStart(2, '0'),
  String(date.getDate()).padStart(2, '0'),
].join('-');

const isSameBusinessDate = (value: string | undefined, now: Date) => {
  const timestamp = getTimestamp(value);

  return timestamp > 0 && getBusinessDateKey(new Date(timestamp)) === getBusinessDateKey(now);
};

const notificationChannels: OperationalNotificationChannel[] = ['panel', 'whatsapp', 'email'];
const externalNotificationChannels: OperationalNotificationChannel[] = [
  'panel',
  'whatsapp',
  'email',
  'slack',
  'webhook',
];

const notificationRunbooks: Record<OperationalNotificationKind, OperationalRunbook> = {
  backup_error: {
    summary: 'Recuperar el flujo de respaldos antes de operar otro dia sin punto de restauracion.',
    steps: [
      { title: 'Abrir backups', detail: 'Revisa el ultimo error y si existe un respaldo reciente utilizable.' },
      { title: 'Crear respaldo manual', detail: 'Ejecuta backup manual y valida que incluya pedidos, caja, stock y auditoria.' },
      { title: 'Escalar si falla', detail: 'Si Supabase o storage rechaza el respaldo, revisa permisos y espacio antes de publicar.' },
    ],
  },
  daily_owner_summary: {
    summary: 'Enviar al dueno el cierre operativo del dia con ventas, pendientes y riesgos visibles.',
    steps: [
      { title: 'Revisar totales', detail: 'Contrasta ventas, pedidos activos y pagos pendientes antes de enviar.' },
      { title: 'Validar riesgos', detail: 'Confirma si hay stock critico o entregas atrasadas que deban quedar en el resumen.' },
      { title: 'Enviar resumen', detail: 'Usa canal externo para dejar el reporte diario en WhatsApp, email o webhook.' },
    ],
  },
  delayed_order: {
    summary: 'Destrabar pedidos atrasados y evitar promesas de entrega incumplidas.',
    steps: [
      { title: 'Abrir pedidos', detail: 'Filtra atrasados y ordena por antiguedad.' },
      { title: 'Asignar accion', detail: 'Confirma, prepara, asigna repartidor o contacta al cliente.' },
      { title: 'Cerrar seguimiento', detail: 'Deja nota si el retraso depende del cliente o de stock.' },
    ],
  },
  error_spike: {
    summary: 'Encontrar el flujo que genera muchos errores antes de que se repita en produccion.',
    steps: [
      { title: 'Abrir reportes', detail: 'Agrupa errores por accion, pantalla y version.' },
      { title: 'Reproducir el caso', detail: 'Prueba el flujo con datos parecidos al evento dominante.' },
      { title: 'Mitigar', detail: 'Desactiva el flujo riesgoso, corrige datos o prepara hotfix segun impacto.' },
    ],
  },
  new_order: {
    summary: 'Atender pedidos nuevos apenas entran para confirmar pago, stock y promesa de entrega.',
    steps: [
      { title: 'Abrir pedidos', detail: 'Filtra pendientes y revisa los pedidos mas recientes.' },
      { title: 'Confirmar datos', detail: 'Valida cliente, direccion, metodo de pago y productos reservados.' },
      { title: 'Mover flujo', detail: 'Confirma, solicita comprobante o cancela si falta informacion critica.' },
    ],
  },
  outbox_failed: {
    summary: 'Recuperar sincronizaciones fallidas para no perder pedidos ni cambios admin.',
    steps: [
      { title: 'Revisar outbox', detail: 'Identifica si son fallas temporales o conflictos de datos.' },
      { title: 'Reintentar', detail: 'Ejecuta reintento manual con conexion estable.' },
      { title: 'Resolver conflictos', detail: 'Si un cambio remoto gano, decide conservar local, descartar o corregir payload.' },
    ],
  },
  payment_pending_stale: {
    summary: 'Detectar pagos Yape/Plin que siguen pendientes demasiado tiempo y pueden frenar despacho.',
    steps: [
      { title: 'Abrir cola digital', detail: 'Filtra Yape/Plin y ordena por pedidos mas antiguos.' },
      { title: 'Contactar cliente', detail: 'Pide comprobante, numero de operacion o confirma si pagara luego.' },
      { title: 'Actualizar pedido', detail: 'Marca verificado, en revision, rechazado o cancela si no hubo respuesta.' },
    ],
  },
  payment_review_stale: {
    summary: 'Conciliar comprobantes vencidos para liberar pedidos digitales.',
    steps: [
      { title: 'Abrir pagos', detail: 'Filtra pedidos con pago en revision y comprobante adjunto.' },
      { title: 'Validar evidencia', detail: 'Compara monto, numero de operacion, fecha y titular.' },
      { title: 'Actualizar estado', detail: 'Marca verificado, rechazado o pide nuevo comprobante.' },
    ],
  },
  privacy_retention_error: {
    summary: 'Restaurar limpieza de datos para mantener retencion y privacidad en regla.',
    steps: [
      { title: 'Abrir reportes', detail: 'Revisa el evento de limpieza y la tabla o bucket afectado.' },
      { title: 'Reintentar limpieza', detail: 'Ejecuta la tarea con permisos owner y observa el resumen.' },
      { title: 'Corregir bloqueo', detail: 'Si falla storage o RLS, aplica migracion o ajuste de permisos en staging primero.' },
    ],
  },
  rate_limit_abuse: {
    summary: 'Distinguir abuso real de un loop del cliente y cortar el volumen anormal.',
    steps: [
      { title: 'Revisar bucket', detail: 'Identifica RPC, ventana y conteo observado.' },
      { title: 'Contrastar trafico', detail: 'Busca el dispositivo, telefono o IP repetitivo.' },
      { title: 'Bloquear o ajustar', detail: 'Aplica bloqueo perimetral o ajusta limites mientras se corrige el origen.' },
    ],
  },
  staging_failure: {
    summary: 'Corregir staging antes de mover cambios a produccion.',
    steps: [
      { title: 'Leer salida', detail: 'Revisa en que paso fallo: migracion, pedido, RLS, comprobante, cancelacion o stock.' },
      { title: 'Reaplicar migracion', detail: 'Sincroniza schema_migrations y despliega funciones faltantes.' },
      { title: 'Repetir smoke', detail: 'Corre staging:supabase hasta que pase completo.' },
    ],
  },
  stock_critical: {
    summary: 'Evitar ventas sin stock disponible y priorizar reposicion.',
    steps: [
      { title: 'Abrir productos', detail: 'Filtra stock critico y confirma demanda reciente.' },
      { title: 'Crear compra', detail: 'Registra reposicion sugerida o ajusta stock si hubo conteo fisico.' },
      { title: 'Pausar venta', detail: 'Si no hay reposicion inmediata, desactiva productos agotados.' },
    ],
  },
};

const createNotificationAlertKey = (notification: OperationalNotificationDraft) =>
  `${notification.id}:${notification.severity}:${notification.count}`;

const attachNotificationAcknowledgement = (
  notification: OperationalNotificationDraft,
  acknowledgements: OperationalAlertAcknowledgement[],
): OperationalNotification | null => {
  const acknowledgementKey = createNotificationAlertKey(notification);
  const acknowledgement = getLatestOperationalAlertAcknowledgement({
    acknowledgements,
    alertKey: acknowledgementKey,
    alertSource: 'notification',
  });

  if (isOperationalAlertClosed(acknowledgement)) {
    return null;
  }

  return {
    ...notification,
    acknowledgement,
    acknowledgementKey,
    runbook: notificationRunbooks[notification.kind],
  };
};

export const buildOperationalNotifications = ({
  alertAcknowledgements = [],
  appErrorEvents,
  criticalStockProducts,
  delayedOrders,
  now = new Date(),
  orders,
  outboxEntries,
  policy = DEFAULT_OPERATIONAL_NOTIFICATION_POLICY,
  rpcRateLimitAlerts = [],
}: {
  alertAcknowledgements?: OperationalAlertAcknowledgement[];
  appErrorEvents: AppErrorEvent[];
  criticalStockProducts: Product[];
  delayedOrders: AdminOrder[];
  now?: Date;
  orders: AdminOrder[];
  outboxEntries: OutboxEntry[];
  policy?: OperationalNotificationPolicy;
  rpcRateLimitAlerts?: RpcRateLimitAlert[];
}): OperationalNotification[] => {
  const createdAt = now.toISOString();
  const notifications: OperationalNotificationDraft[] = [];
  const newOrders = orders.filter((order) =>
    order.status === 'pending' && getAgeMinutes(order.createdAt, now) <= policy.newOrderMinutes,
  );
  const stalePendingDigitalOrders = orders.filter((order) =>
    isActiveOrder(order) &&
    isDigitalPaymentOrder(order) &&
    order.paymentStatus === 'pending' &&
    getAgeMinutes(order.paymentProofSubmittedAt ?? order.createdAt, now) >= policy.paymentPendingMinutes,
  );
  const staleReviewOrders = orders.filter((order) => {
    if (order.paymentStatus !== 'review_required') {
      return false;
    }

    return getAgeMinutes(order.paymentProofSubmittedAt ?? order.createdAt, now) >= policy.paymentReviewMinutes;
  });
  const failedOutboxEntries = outboxEntries.filter((entry) => entry.status === 'failed' || entry.status === 'conflict');
  const openRateLimitAlerts = rpcRateLimitAlerts.filter((alert) => alert.status === 'open');
  const recentOperationalErrors = appErrorEvents.filter((event) =>
    event.severity !== 'warning' && isRecentError(event, now, policy.backupErrorWindowHours),
  );
  const backupErrors = recentOperationalErrors.filter((event) => event.action.includes('backup'));
  const privacyErrors = recentOperationalErrors.filter((event) => event.action.includes('privacy_retention'));
  const stagingErrors = recentOperationalErrors.filter((event) =>
    `${event.action} ${event.message}`.toLowerCase().includes('staging'),
  );
  const todayOrders = orders.filter((order) => isSameBusinessDate(order.createdAt, now));
  const todayBillableOrders = todayOrders.filter((order) => order.status !== 'cancelled');
  const shouldCreateDailySummary = now.getHours() >= policy.dailySummaryHour && todayOrders.length > 0;

  if (newOrders.length > 0) {
    notifications.push({
      actionLabel: 'Atender ahora',
      channels: notificationChannels,
      count: newOrders.length,
      createdAt,
      detail: `${newOrders.slice(0, 3).map((order) => order.id).join(', ')} acaba(n) de entrar.`,
      id: 'notify-new-orders',
      kind: 'new_order',
      severity: newOrders.length >= 3 ? 'high' : 'medium',
      target: 'orders',
      title: 'Pedido nuevo',
    });
  }

  if (stalePendingDigitalOrders.length > 0) {
    const oldestAge = Math.max(
      ...stalePendingDigitalOrders.map((order) => getAgeMinutes(order.paymentProofSubmittedAt ?? order.createdAt, now)),
    );

    notifications.push({
      actionLabel: 'Revisar Yape/Plin',
      channels: notificationChannels,
      count: stalePendingDigitalOrders.length,
      createdAt,
      detail: `${stalePendingDigitalOrders.length} pago(s) Yape/Plin pendiente(s) por mas de ${formatAge(oldestAge)}.`,
      id: 'notify-payment-pending-stale',
      kind: 'payment_pending_stale',
      severity: oldestAge >= policy.paymentPendingMinutes * 2 ? 'high' : 'medium',
      target: 'orders',
      title: 'Pago Yape/Plin pendiente',
    });
  }

  if (staleReviewOrders.length > 0) {
    const oldestAge = Math.max(
      ...staleReviewOrders.map((order) => getAgeMinutes(order.paymentProofSubmittedAt ?? order.createdAt, now)),
    );

    notifications.push({
      actionLabel: 'Conciliar pagos',
      channels: notificationChannels,
      count: staleReviewOrders.length,
      createdAt,
      detail: `${staleReviewOrders.length} pago(s) en revision por mas de ${formatAge(oldestAge)}.`,
      id: 'notify-payment-review-stale',
      kind: 'payment_review_stale',
      severity: oldestAge >= policy.paymentReviewMinutes * 2 ? 'high' : 'medium',
      target: 'orders',
      title: 'Pago en revision vencido',
    });
  }

  if (delayedOrders.length > 0) {
    notifications.push({
      actionLabel: 'Revisar pedidos',
      channels: notificationChannels,
      count: delayedOrders.length,
      createdAt,
      detail: `${delayedOrders.slice(0, 3).map((order) => order.id).join(', ')} requieren accion.`,
      id: 'notify-delayed-orders',
      kind: 'delayed_order',
      severity: delayedOrders.length >= 3 ? 'high' : 'medium',
      target: 'orders',
      title: 'Pedidos atrasados',
    });
  }

  if (criticalStockProducts.length > 0) {
    notifications.push({
      actionLabel: 'Reponer stock',
      channels: externalNotificationChannels,
      count: criticalStockProducts.length,
      createdAt,
      detail: `${criticalStockProducts.slice(0, 3).map((product) => product.name).join(', ')} en nivel critico.`,
      id: 'notify-critical-stock',
      kind: 'stock_critical',
      severity: 'high',
      target: 'products',
      title: 'Stock critico',
    });
  }

  if (shouldCreateDailySummary) {
    const pendingOrderCount = todayOrders.filter((order) => order.status === 'pending').length;
    const todaySalesTotal = todayBillableOrders.reduce((total, order) => total + Math.max(0, order.total), 0);

    notifications.push({
      actionLabel: 'Enviar resumen',
      channels: externalNotificationChannels,
      count: todayOrders.length,
      createdAt,
      detail: [
        `Hoy: ${todayOrders.length} pedido(s), ${formatCurrency(todaySalesTotal)} en ventas.`,
        `${pendingOrderCount} pendiente(s), ${delayedOrders.length} entrega(s) atrasada(s), ${criticalStockProducts.length} producto(s) en stock critico.`,
      ].join(' '),
      id: `notify-daily-owner-summary-${getBusinessDateKey(now)}`,
      kind: 'daily_owner_summary',
      severity: delayedOrders.length > 0 || criticalStockProducts.length > 0 ? 'medium' : 'low',
      target: 'dashboard',
      title: 'Resumen diario al dueno',
    });
  }

  if (failedOutboxEntries.length > 0) {
    notifications.push({
      actionLabel: 'Reintentar sync',
      channels: notificationChannels,
      count: failedOutboxEntries.length,
      createdAt,
      detail: `${failedOutboxEntries.filter((entry) => entry.status === 'conflict').length} conflicto(s), ${failedOutboxEntries.filter((entry) => entry.status === 'failed').length} falla(s).`,
      id: 'notify-outbox-failed',
      kind: 'outbox_failed',
      severity: failedOutboxEntries.some((entry) => entry.status === 'conflict') ? 'high' : 'medium',
      target: 'dashboard',
      title: 'Outbox fallido',
    });
  }

  if (openRateLimitAlerts.length > 0) {
    notifications.push({
      actionLabel: 'Revisar abuso',
      channels: externalNotificationChannels,
      count: openRateLimitAlerts.length,
      createdAt,
      detail: `${openRateLimitAlerts[0]?.bucket ?? 'rpc'} alcanzo ${openRateLimitAlerts[0]?.observedCount ?? 0}/${openRateLimitAlerts[0]?.maxRequests ?? 0} intentos.`,
      id: 'notify-rate-limit-abuse',
      kind: 'rate_limit_abuse',
      severity: 'high',
      target: 'dashboard',
      title: 'Abuso de RPC publico',
    });
  }

  if (recentOperationalErrors.length >= policy.errorSpikeMinCount) {
    notifications.push({
      actionLabel: 'Revisar errores',
      channels: externalNotificationChannels,
      count: recentOperationalErrors.length,
      createdAt,
      detail: `${recentOperationalErrors.length} error(es) operativos en las ultimas ${policy.backupErrorWindowHours} h.`,
      id: 'notify-error-spike',
      kind: 'error_spike',
      severity: 'high',
      target: 'reports',
      title: 'Muchos errores recientes',
    });
  }

  if (stagingErrors.length > 0) {
    notifications.push({
      actionLabel: 'Validar staging',
      channels: externalNotificationChannels,
      count: stagingErrors.length,
      createdAt,
      detail: `${stagingErrors[0]?.message ?? 'Fallo de staging'} (${stagingErrors.length} reciente(s)).`,
      id: 'notify-staging-failure',
      kind: 'staging_failure',
      severity: 'high',
      target: 'reports',
      title: 'Staging con fallas',
    });
  }

  if (backupErrors.length > 0) {
    notifications.push({
      actionLabel: 'Ver backups',
      channels: notificationChannels,
      count: backupErrors.length,
      createdAt,
      detail: `${backupErrors[0]?.message ?? 'Error de backup'} (${backupErrors.length} reciente(s)).`,
      id: 'notify-backup-error',
      kind: 'backup_error',
      severity: 'high',
      target: 'backup',
      title: 'Backup con error',
    });
  }

  if (privacyErrors.length > 0) {
    notifications.push({
      actionLabel: 'Ver reportes',
      channels: notificationChannels,
      count: privacyErrors.length,
      createdAt,
      detail: `${privacyErrors[0]?.message ?? 'Error de privacidad'} (${privacyErrors.length} reciente(s)).`,
      id: 'notify-privacy-error',
      kind: 'privacy_retention_error',
      severity: 'high',
      target: 'reports',
      title: 'Limpieza de privacidad fallo',
    });
  }

  return notifications
    .map((notification) => attachNotificationAcknowledgement(notification, alertAcknowledgements))
    .filter((notification): notification is OperationalNotification => notification !== null)
    .sort((first, second) => {
      const severityDiff = severityRank[first.severity] - severityRank[second.severity];

      if (severityDiff !== 0) {
        return severityDiff;
      }

      return second.count - first.count;
    });
};

export const createOperationalNotificationMessage = (notification: OperationalNotification) =>
  [
    notification.title,
    notification.detail,
    `Accion: ${notification.actionLabel}.`,
  ].join('\n');

export const createOperationalNotificationWhatsappUrl = (
  notification: OperationalNotification,
  businessWhatsapp = '',
) => {
  const message = encodeURIComponent(createOperationalNotificationMessage(notification));
  const phone = businessWhatsapp.replace(/\D/g, '');

  return phone ? `https://wa.me/${phone}?text=${message}` : `whatsapp://send?text=${message}`;
};

export const createOperationalNotificationEmailUrl = (
  notification: OperationalNotification,
  recipient = '',
) => {
  const subject = encodeURIComponent(`[AppMayda] ${notification.title}`);
  const body = encodeURIComponent(createOperationalNotificationMessage(notification));

  return `mailto:${recipient.trim()}?subject=${subject}&body=${body}`;
};
