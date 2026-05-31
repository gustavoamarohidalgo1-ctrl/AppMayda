import type { AdminOrder } from '../services/adminOrderService';
import type { AdminTeamMember } from '../services/adminTeamService';
import type { OutboxEntry } from './outbox';
import type { OrderClaim } from './orderClaims';
import {
  getLatestPreparationForOrder,
  isPreparationChecklistComplete,
  type OrderPreparationRecord,
} from './orderPreparationQuality';

export type RoleOperationsTaskRole = 'courier' | 'preparer';
export type RoleOperationsTaskPriority = 'high' | 'low' | 'medium';

export type RoleOperationsTask = {
  actionLabel: string;
  assignedTo: string;
  cashToCollect: number;
  customerName: string;
  detail: string;
  dueAt: string;
  evidenceRequired: boolean;
  id: string;
  incidentCount: number;
  minutesToDue: number;
  offlineReady: boolean;
  orderId: string;
  priority: RoleOperationsTaskPriority;
  role: RoleOperationsTaskRole;
  routeHint?: string;
  scanRequired: boolean;
  status: AdminOrder['status'];
  title: string;
};

export type RoleOperationsReport = {
  byRole: Record<RoleOperationsTaskRole, RoleOperationsTask[]>;
  generatedAt: string;
  summary: {
    cashToCollect: number;
    courierTaskCount: number;
    criticalCount: number;
    evidenceRequiredCount: number;
    incidentCount: number;
    offlineQueueCount: number;
    preparationTaskCount: number;
    scanRequiredCount: number;
    totalTasks: number;
  };
  tasks: RoleOperationsTask[];
};

const MS_PER_MINUTE = 60 * 1000;

const parseTime = (value?: string) => {
  const parsed = Date.parse(value ?? '');

  return Number.isNaN(parsed) ? 0 : parsed;
};

const getDueAt = (order: AdminOrder, now: Date, minutes: number) => {
  const base = parseTime(order.estimatedDeliveryAt) || parseTime(order.createdAt) || now.getTime();

  return new Date(base + minutes * MS_PER_MINUTE).toISOString();
};

const getMinutesToDue = (dueAt: string, now: Date) =>
  Math.floor((parseTime(dueAt) - now.getTime()) / MS_PER_MINUTE);

const getPreparerEmail = (teamMembers: AdminTeamMember[], preparation?: OrderPreparationRecord) =>
  preparation?.preparedBy ??
  teamMembers.find((member) => member.role === 'seller')?.email ??
  teamMembers.find((member) => member.role === 'owner')?.email ??
  'preparacion@mayda.local';

const getCourierEmail = (order: AdminOrder, teamMembers: AdminTeamMember[]) =>
  order.courierEmail ??
  teamMembers.find((member) => member.role === 'courier')?.email ??
  'reparto@mayda.local';

const getCashToCollect = (order: AdminOrder) =>
  order.paymentMethod === 'Efectivo' && order.paymentStatus !== 'verified' ? order.total : 0;

const hasOutboxWork = (outboxEntries: OutboxEntry[], orderId: string) =>
  outboxEntries.some((entry) =>
    entry.entityId === orderId &&
    (entry.status === 'queued' || entry.status === 'failed' || entry.status === 'conflict'),
  );

const getIncidentCount = (claims: OrderClaim[], orderId: string) =>
  claims.filter((claim) => claim.orderId === orderId && claim.status !== 'resolved' && claim.status !== 'rejected').length;

const getPriority = (minutesToDue: number, incidentCount: number, evidenceRequired: boolean): RoleOperationsTaskPriority => {
  if (minutesToDue <= 0 || incidentCount > 0) {
    return 'high';
  }

  if (minutesToDue <= 30 || evidenceRequired) {
    return 'medium';
  }

  return 'low';
};

const buildPreparationTask = ({
  claims,
  now,
  order,
  outboxEntries,
  preparation,
  teamMembers,
}: {
  claims: OrderClaim[];
  now: Date;
  order: AdminOrder;
  outboxEntries: OutboxEntry[];
  preparation?: OrderPreparationRecord;
  teamMembers: AdminTeamMember[];
}): RoleOperationsTask => {
  const dueAt = getDueAt(order, now, 45);
  const minutesToDue = getMinutesToDue(dueAt, now);
  const productLines = preparation?.checklist.productLines ?? [];
  const scanRequired = productLines.length === 0 || productLines.some((line) => !line.confirmed || !line.scannedCode);
  const evidenceRequired = !preparation?.photoUri;
  const incidentCount = getIncidentCount(claims, order.id);

  return {
    actionLabel: isPreparationChecklistComplete(preparation?.checklist) ? 'Empacar' : 'Preparar',
    assignedTo: getPreparerEmail(teamMembers, preparation),
    cashToCollect: 0,
    customerName: order.customerName,
    detail: `${order.items.length} producto(s), ${order.items.reduce((total, item) => total + item.quantity, 0)} unidad(es). Confirmar productos, cantidades y pago.`,
    dueAt,
    evidenceRequired,
    id: `role-preparer-${order.id}`,
    incidentCount,
    minutesToDue,
    offlineReady: hasOutboxWork(outboxEntries, order.id),
    orderId: order.id,
    priority: getPriority(minutesToDue, incidentCount, evidenceRequired),
    role: 'preparer',
    scanRequired,
    status: order.status,
    title: `Preparar ${order.id}`,
  };
};

const buildCourierTask = ({
  claims,
  now,
  order,
  outboxEntries,
  preparation,
  teamMembers,
}: {
  claims: OrderClaim[];
  now: Date;
  order: AdminOrder;
  outboxEntries: OutboxEntry[];
  preparation?: OrderPreparationRecord;
  teamMembers: AdminTeamMember[];
}): RoleOperationsTask => {
  const dueAt = getDueAt(order, now, 90);
  const minutesToDue = getMinutesToDue(dueAt, now);
  const evidenceRequired = !preparation?.deliveryEvidenceUri;
  const incidentCount = getIncidentCount(claims, order.id);

  return {
    actionLabel: order.courierEmail ? 'Entregar' : 'Asignar ruta',
    assignedTo: getCourierEmail(order, teamMembers),
    cashToCollect: getCashToCollect(order),
    customerName: order.customerName,
    detail: `${order.deliveryMethod === 'delivery' ? order.customerAddress : 'Recojo en tienda'} · pago ${order.paymentMethod}.`,
    dueAt,
    evidenceRequired,
    id: `role-courier-${order.id}`,
    incidentCount,
    minutesToDue,
    offlineReady: hasOutboxWork(outboxEntries, order.id),
    orderId: order.id,
    priority: getPriority(minutesToDue, incidentCount, evidenceRequired),
    role: 'courier',
    routeHint: order.deliveryZoneId ?? order.customerAddress,
    scanRequired: false,
    status: order.status,
    title: `Despachar ${order.id}`,
  };
};

const compareTasks = (first: RoleOperationsTask, second: RoleOperationsTask) => {
  const priorityRank: Record<RoleOperationsTaskPriority, number> = { high: 0, medium: 1, low: 2 };

  if (priorityRank[first.priority] !== priorityRank[second.priority]) {
    return priorityRank[first.priority] - priorityRank[second.priority];
  }

  return first.minutesToDue - second.minutesToDue || first.orderId.localeCompare(second.orderId);
};

export const buildRoleOperationsReport = ({
  claims = [],
  now = new Date(),
  orders,
  outboxEntries = [],
  preparations = [],
  teamMembers = [],
}: {
  claims?: OrderClaim[];
  now?: Date;
  orders: AdminOrder[];
  outboxEntries?: OutboxEntry[];
  preparations?: OrderPreparationRecord[];
  teamMembers?: AdminTeamMember[];
}): RoleOperationsReport => {
  const openOrders = orders.filter((order) => !['cancelled', 'delivered'].includes(order.status));
  const preparationTasks = openOrders
    .filter((order) => order.status === 'pending' || order.status === 'confirmed')
    .map((order) => buildPreparationTask({
      claims,
      now,
      order,
      outboxEntries,
      preparation: getLatestPreparationForOrder(preparations, order.id),
      teamMembers,
    }));
  const courierTasks = openOrders
    .filter((order) => order.status === 'ready' && order.deliveryMethod === 'delivery')
    .map((order) => buildCourierTask({
      claims,
      now,
      order,
      outboxEntries,
      preparation: getLatestPreparationForOrder(preparations, order.id),
      teamMembers,
    }));
  const tasks = [...preparationTasks, ...courierTasks].sort(compareTasks);

  return {
    byRole: {
      courier: courierTasks.sort(compareTasks),
      preparer: preparationTasks.sort(compareTasks),
    },
    generatedAt: now.toISOString(),
    summary: {
      cashToCollect: tasks.reduce((total, task) => total + task.cashToCollect, 0),
      courierTaskCount: courierTasks.length,
      criticalCount: tasks.filter((task) => task.priority === 'high').length,
      evidenceRequiredCount: tasks.filter((task) => task.evidenceRequired).length,
      incidentCount: tasks.reduce((total, task) => total + task.incidentCount, 0),
      offlineQueueCount: tasks.filter((task) => task.offlineReady).length,
      preparationTaskCount: preparationTasks.length,
      scanRequiredCount: tasks.filter((task) => task.scanRequired).length,
      totalTasks: tasks.length,
    },
    tasks,
  };
};
