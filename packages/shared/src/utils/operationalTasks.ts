import type { AdminOrder } from '../services/adminOrderService';
import type { AdminTeamMember } from '../services/adminTeamService';
import type { CashClosure } from '../services/cashCloseService';
import type { Product } from '../types/shop';
import { getAdminOrderAgeMinutes } from './adminPerformance';
import type { OrderClaim } from './orderClaims';
import type { OutboxEntry } from './outbox';
import type { PaymentReconciliationReport } from './paymentReconciliation';
import type { Supplier360Report } from './supplier360';

export type OperationalTaskDomain =
  | 'cash'
  | 'claims'
  | 'orders'
  | 'payments'
  | 'stock'
  | 'suppliers'
  | 'sync';

export type OperationalTaskPriority = 'critical' | 'high' | 'low' | 'medium';
export type OperationalTaskStatus = 'blocked' | 'in_progress' | 'open' | 'ready_to_close';

export type OperationalTaskEvidence = {
  label: string;
  value: string;
};

export type OperationalTaskLine = {
  actionLabel: string;
  assignedRole: AdminTeamMember['role'];
  assignedTo?: string;
  closeChecklist: string[];
  createdAt: string;
  detail: string;
  domain: OperationalTaskDomain;
  dueAt: string;
  evidence: OperationalTaskEvidence[];
  id: string;
  priority: OperationalTaskPriority;
  sourceId: string;
  status: OperationalTaskStatus;
  title: string;
};

export type OperationalTaskResponsibleSummary = {
  email: string;
  overdueCount: number;
  taskCount: number;
};

export type OperationalTasksReport = {
  generatedAt: string;
  responsibleSummary: OperationalTaskResponsibleSummary[];
  tasks: OperationalTaskLine[];
  summary: {
    assignedCount: number;
    blockedCount: number;
    criticalCount: number;
    evidenceRequiredCount: number;
    highPriorityCount: number;
    openCount: number;
    overdueCount: number;
    taskCount: number;
    unassignedCount: number;
  };
};

const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;

const priorityRank: Record<OperationalTaskPriority, number> = {
  critical: 0,
  high: 1,
  medium: 2,
  low: 3,
};

const getTaskWindowMs = (priority: OperationalTaskPriority) => {
  if (priority === 'critical') {
    return 2 * HOUR_MS;
  }

  if (priority === 'high') {
    return 6 * HOUR_MS;
  }

  if (priority === 'medium') {
    return 24 * HOUR_MS;
  }

  return 3 * DAY_MS;
};

const getAssignee = (
  teamMembers: AdminTeamMember[],
  preferredRoles: AdminTeamMember['role'][],
) => {
  const assignee = teamMembers.find((member) => preferredRoles.includes(member.role));

  return {
    assignedRole: preferredRoles[0],
    assignedTo: assignee?.email,
  };
};

const createTask = ({
  actionLabel,
  closeChecklist,
  detail,
  domain,
  evidence,
  now,
  preferredRoles,
  priority,
  sourceId,
  teamMembers,
  title,
}: {
  actionLabel: string;
  closeChecklist: string[];
  detail: string;
  domain: OperationalTaskDomain;
  evidence: OperationalTaskEvidence[];
  now: Date;
  preferredRoles: AdminTeamMember['role'][];
  priority: OperationalTaskPriority;
  sourceId: string;
  teamMembers: AdminTeamMember[];
  title: string;
}): OperationalTaskLine => {
  const assignee = getAssignee(teamMembers, preferredRoles);
  const dueAt = new Date(now.getTime() + getTaskWindowMs(priority)).toISOString();
  const status: OperationalTaskStatus = assignee.assignedTo
    ? evidence.length > 0 && closeChecklist.length > 0
      ? 'in_progress'
      : 'open'
    : 'blocked';

  return {
    actionLabel,
    ...assignee,
    closeChecklist,
    createdAt: now.toISOString(),
    detail,
    domain,
    dueAt,
    evidence,
    id: `${domain}-${sourceId}`,
    priority,
    sourceId,
    status,
    title,
  };
};

const isActiveOrder = (order: AdminOrder) => !['cancelled', 'delivered'].includes(order.status);

const getProductStockPriority = (product: Product): OperationalTaskPriority => {
  if (product.stock <= 0) {
    return 'critical';
  }

  const minimumStock = Math.max(1, product.minStock ?? 0);

  return product.stock <= minimumStock ? 'high' : 'medium';
};

export const buildOperationalTasksReport = ({
  cashClosurePreview,
  claims,
  now = new Date(),
  orders,
  outboxEntries,
  paymentReconciliationReport,
  products,
  supplier360Report,
  teamMembers,
}: {
  cashClosurePreview: CashClosure;
  claims: OrderClaim[];
  now?: Date;
  orders: AdminOrder[];
  outboxEntries: OutboxEntry[];
  paymentReconciliationReport: PaymentReconciliationReport;
  products: Product[];
  supplier360Report: Supplier360Report;
  teamMembers: AdminTeamMember[];
}): OperationalTasksReport => {
  const tasks: OperationalTaskLine[] = [];

  orders
    .filter(isActiveOrder)
    .filter((order) => getAdminOrderAgeMinutes(order.createdAt, now.getTime()) >= (order.status === 'ready' ? 90 : 120))
    .slice(0, 8)
    .forEach((order) => {
      const ageMinutes = getAdminOrderAgeMinutes(order.createdAt, now.getTime());

      tasks.push(createTask({
        actionLabel: 'Abrir pedido',
        closeChecklist: ['Actualizar estado operativo', 'Registrar nota interna', 'Confirmar contacto con cliente'],
        detail: `${order.customerName} lleva ${ageMinutes} min en estado ${order.status}.`,
        domain: 'orders',
        evidence: [
          { label: 'Pedido', value: order.id },
          { label: 'Cliente', value: order.customerPhone },
        ],
        now,
        preferredRoles: ['seller', 'owner'],
        priority: ageMinutes >= 240 ? 'critical' : 'high',
        sourceId: order.id,
        teamMembers,
        title: 'Pedido observado',
      }));
    });

  paymentReconciliationReport.issues.slice(0, 10).forEach((issue) => {
    tasks.push(createTask({
      actionLabel: 'Conciliar pago',
      closeChecklist: ['Validar comprobante', 'Actualizar estado de pago', 'Adjuntar motivo o evidencia'],
      detail: issue.detail,
      domain: 'payments',
      evidence: [
        { label: 'Pedido', value: issue.orderId },
        { label: 'Metodo', value: issue.method },
      ],
      now,
      preferredRoles: ['cashier', 'accountant', 'owner'],
      priority: issue.severity === 'high' ? 'critical' : 'high',
      sourceId: issue.id,
      teamMembers,
      title: issue.title,
    }));
  });

  products
    .filter((product) => product.active && product.stock <= Math.max(1, product.minStock ?? 0))
    .slice(0, 10)
    .forEach((product) => {
      tasks.push(createTask({
        actionLabel: 'Reponer stock',
        closeChecklist: ['Validar stock fisico', 'Registrar ajuste o compra', 'Confirmar stock disponible'],
        detail: `${product.name} tiene ${product.stock} ${product.unit}; minimo ${product.minStock ?? 0}.`,
        domain: 'stock',
        evidence: [
          { label: 'Producto', value: product.id },
          { label: 'Stock', value: String(product.stock) },
        ],
        now,
        preferredRoles: ['seller', 'owner'],
        priority: getProductStockPriority(product),
        sourceId: product.id,
        teamMembers,
        title: product.stock <= 0 ? 'Quiebre de stock' : 'Stock bajo',
      }));
    });

  if (Math.abs(cashClosurePreview.difference) >= 0.01) {
    const difference = Math.abs(cashClosurePreview.difference);

    tasks.push(createTask({
      actionLabel: 'Revisar caja',
      closeChecklist: ['Contar caja nuevamente', 'Registrar motivo', 'Solicitar aprobacion si aplica'],
      detail: `Diferencia preliminar de caja: ${cashClosurePreview.difference.toFixed(2)}.`,
      domain: 'cash',
      evidence: [
        { label: 'Fecha caja', value: cashClosurePreview.businessDate },
        { label: 'Diferencia', value: cashClosurePreview.difference.toFixed(2) },
      ],
      now,
      preferredRoles: ['cashier', 'accountant', 'owner'],
      priority: difference >= 20 ? 'critical' : 'high',
      sourceId: cashClosurePreview.businessDate,
      teamMembers,
      title: 'Diferencia de caja',
    }));
  }

  claims
    .filter((claim) => claim.status === 'open' || claim.status === 'in_review')
    .slice(0, 8)
    .forEach((claim) => {
      tasks.push(createTask({
        actionLabel: 'Resolver reclamo',
        closeChecklist: ['Contactar cliente', 'Definir compensacion', 'Cerrar reclamo con evidencia'],
        detail: `${claim.customerName}: ${claim.impact.summary}`,
        domain: 'claims',
        evidence: [
          { label: 'Pedido', value: claim.orderId },
          { label: 'Estado', value: claim.status },
        ],
        now,
        preferredRoles: ['seller', 'owner'],
        priority: claim.status === 'open' ? 'high' : 'medium',
        sourceId: claim.id,
        teamMembers,
        title: 'Reclamo pendiente',
      }));
    });

  supplier360Report.suppliers
    .filter((supplier) => supplier.risk !== 'green')
    .slice(0, 6)
    .forEach((supplier) => {
      tasks.push(createTask({
        actionLabel: 'Revisar proveedor',
        closeChecklist: ['Validar deuda y diferencias', 'Contactar proveedor', 'Definir compra o alternativa'],
        detail: `${supplier.supplierName}: deuda ${supplier.debtAmount.toFixed(2)}, diferencia ${supplier.differenceAmount.toFixed(2)}.`,
        domain: 'suppliers',
        evidence: [
          { label: 'Proveedor', value: supplier.supplierName },
          { label: 'Ranking', value: String(supplier.rankingScore) },
        ],
        now,
        preferredRoles: ['accountant', 'owner'],
        priority: supplier.risk === 'red' ? 'high' : 'medium',
        sourceId: supplier.supplierName,
        teamMembers,
        title: 'Proveedor observado',
      }));
    });

  outboxEntries
    .filter((entry) => entry.status === 'failed' || entry.status === 'conflict')
    .slice(0, 6)
    .forEach((entry) => {
      tasks.push(createTask({
        actionLabel: 'Resolver sync',
        closeChecklist: ['Revisar error', 'Reintentar o resolver conflicto', 'Confirmar sincronizacion'],
        detail: entry.lastError ?? `Accion ${entry.actionType} quedo en ${entry.status}.`,
        domain: 'sync',
        evidence: [
          { label: 'Entidad', value: entry.entityId },
          { label: 'Estado', value: entry.status },
        ],
        now,
        preferredRoles: ['owner'],
        priority: entry.status === 'conflict' ? 'critical' : 'high',
        sourceId: entry.id,
        teamMembers,
        title: 'Sincronizacion pendiente',
      }));
    });

  const sortedTasks = tasks.sort((first, second) => {
    const priorityDelta = priorityRank[first.priority] - priorityRank[second.priority];

    return priorityDelta || Date.parse(first.dueAt) - Date.parse(second.dueAt) || first.title.localeCompare(second.title);
  });
  const responsibleSummary = [...sortedTasks.reduce<Map<string, OperationalTaskResponsibleSummary>>((summary, task) => {
    const key = task.assignedTo ?? 'sin-responsable';
    const current = summary.get(key) ?? { email: task.assignedTo ?? 'Sin responsable', overdueCount: 0, taskCount: 0 };

    summary.set(key, {
      ...current,
      overdueCount: current.overdueCount + (Date.parse(task.dueAt) < now.getTime() ? 1 : 0),
      taskCount: current.taskCount + 1,
    });

    return summary;
  }, new Map()).values()].sort((first, second) => second.taskCount - first.taskCount || first.email.localeCompare(second.email));

  return {
    generatedAt: now.toISOString(),
    responsibleSummary,
    tasks: sortedTasks,
    summary: {
      assignedCount: sortedTasks.filter((task) => Boolean(task.assignedTo)).length,
      blockedCount: sortedTasks.filter((task) => task.status === 'blocked').length,
      criticalCount: sortedTasks.filter((task) => task.priority === 'critical').length,
      evidenceRequiredCount: sortedTasks.filter((task) => task.evidence.length > 0 || task.closeChecklist.length > 0).length,
      highPriorityCount: sortedTasks.filter((task) => task.priority === 'high').length,
      openCount: sortedTasks.filter((task) => task.status === 'open' || task.status === 'in_progress' || task.status === 'blocked').length,
      overdueCount: sortedTasks.filter((task) => Date.parse(task.dueAt) < now.getTime()).length,
      taskCount: sortedTasks.length,
      unassignedCount: sortedTasks.filter((task) => !task.assignedTo).length,
    },
  };
};
