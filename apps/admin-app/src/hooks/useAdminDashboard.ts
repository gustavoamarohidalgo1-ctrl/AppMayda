import { useMemo } from 'react';

import type { AdminOrder } from '@appmayda/shared/admin';
import type { AdminTeamMember } from '@appmayda/shared/admin';
import type { CashClosure } from '@appmayda/shared/admin';
import type { Product, OrderStatus, PaymentMethod } from '@appmayda/shared/admin';
import { formatCurrency } from '@appmayda/shared/admin';
import {
  buildAdminDashboardStats,
  getAdminOrderAgeMinutes,
} from '@appmayda/shared/admin';
import { buildSyncDiagnostics } from '@appmayda/shared/sync';
import type { OutboxEntry } from '@appmayda/shared/sync';
import type { SyncEvent } from '@appmayda/shared/sync';
import type { DashboardStats, OperationalAlert, PaymentSummary } from '../types/admin';

type UseAdminDashboardParams = {
  cashClosurePreview: CashClosure;
  cashOrders: AdminOrder[];
  criticalStockProducts: Product[];
  delayedOrders: AdminOrder[];
  lowStockProducts: Product[];
  orders: AdminOrder[];
  outboxEntries: OutboxEntry[];
  paymentMethods: PaymentMethod[];
  products: Product[];
  readyOrders: AdminOrder[];
  readyOrdersWithoutCourier: AdminOrder[];
  sessionClock: Date;
  stockRiskProducts: Product[];
  statusCounts: Record<OrderStatus, number>;
  syncEvents: SyncEvent[];
  teamMembers: AdminTeamMember[];
};

const CASH_DIFFERENCE_ALERT_AMOUNT = 5;

const formatAgeLabel = (minutes: number) => {
  if (minutes < 60) {
    return `${minutes} min`;
  }

  const hours = Math.floor(minutes / 60);
  const restMinutes = minutes % 60;

  return restMinutes > 0 ? `${hours} h ${restMinutes} min` : `${hours} h`;
};

export function useAdminDashboard({
  cashClosurePreview,
  cashOrders,
  criticalStockProducts,
  delayedOrders,
  lowStockProducts,
  orders,
  outboxEntries,
  paymentMethods,
  products,
  readyOrders,
  readyOrdersWithoutCourier,
  sessionClock,
  stockRiskProducts,
  statusCounts,
  syncEvents,
  teamMembers,
}: UseAdminDashboardParams) {
  const dashboardStats = useMemo<DashboardStats>(
    () => buildAdminDashboardStats({ now: sessionClock, orders, products }),
    [orders, products, sessionClock],
  );

  const paymentSummary = useMemo(() => {
    const summary = paymentMethods.reduce<Record<PaymentMethod, PaymentSummary>>(
      (accumulator, method) => ({
        ...accumulator,
        [method]: { method, count: 0, total: 0 },
      }),
      {} as Record<PaymentMethod, PaymentSummary>,
    );

    orders
      .filter((order) => order.status !== 'cancelled')
      .forEach((order) => {
        summary[order.paymentMethod].count += 1;
        summary[order.paymentMethod].total += order.total;
      });

    return paymentMethods.map((method) => summary[method]);
  }, [orders, paymentMethods]);

  const syncDiagnostics = useMemo(
    () =>
      buildSyncDiagnostics({
        events: syncEvents,
        orders,
        outboxEntries,
      }),
    [orders, outboxEntries, syncEvents],
  );

  const failedOutboxEntries = useMemo(() => {
    return outboxEntries.filter((entry) => entry.status === 'failed' || entry.status === 'conflict');
  }, [outboxEntries]);

  const courierMembers = useMemo(() => {
    return teamMembers.filter((member) => member.role === 'courier');
  }, [teamMembers]);

  const operationalAlerts = useMemo<OperationalAlert[]>(() => {
    const alerts: OperationalAlert[] = [];

    if (failedOutboxEntries.length > 0 || syncDiagnostics.staleOutboxCount > 0) {
      alerts.push({
        actionLabel: 'Revisar outbox',
        id: 'outbox-failed',
        kind: 'outbox',
        meta: `${syncDiagnostics.pendingOutboxCount} pendientes`,
        text: failedOutboxEntries.length > 0
          ? `${failedOutboxEntries.length} acciones fallaron o estan en conflicto.`
          : `${syncDiagnostics.staleOutboxCount} acciones llevan demasiado tiempo sin cerrar.`,
        title: 'Outbox requiere atencion',
        tone: 'red',
      });
    }

    if (delayedOrders.length > 0) {
      const oldestAge = delayedOrders.reduce(
        (oldest, order) => Math.max(oldest, getAdminOrderAgeMinutes(order.createdAt)),
        0,
      );

      alerts.push({
        actionLabel: 'Ver atrasados',
        id: 'delayed-orders',
        kind: 'delayed',
        meta: `${delayedOrders.length} pedidos`,
        text: `El mas antiguo lleva ${formatAgeLabel(oldestAge)} sin cerrarse.`,
        title: 'Pedidos fuera de tiempo',
        tone: 'red',
      });
    }

    if (readyOrdersWithoutCourier.length > 0) {
      alerts.push({
        actionLabel: 'Asignar',
        id: 'ready-without-courier',
        kind: 'ready_unassigned',
        meta: `${readyOrdersWithoutCourier.length} sin repartidor`,
        text: 'Pedidos de delivery ya listos necesitan repartidor antes de salir.',
        title: 'Listos sin repartidor',
        tone: 'red',
      });
    }

    if (criticalStockProducts.length > 0) {
      alerts.push({
        actionLabel: 'Reponer',
        id: 'critical-stock',
        kind: 'stock_critical',
        meta: `${criticalStockProducts.length} criticos`,
        text: 'Productos activos estan en cero o por debajo de la mitad del minimo.',
        title: 'Stock critico',
        tone: 'red',
      });
    }

    if (Math.abs(cashClosurePreview.difference) >= CASH_DIFFERENCE_ALERT_AMOUNT) {
      const difference = Math.abs(cashClosurePreview.difference);

      alerts.push({
        actionLabel: 'Revisar caja',
        id: 'cash-difference',
        kind: 'cash_difference',
        meta: formatCurrency(cashClosurePreview.difference),
        text: `El cierre preliminar tiene ${formatCurrency(difference)} de diferencia contra lo esperado.`,
        title: 'Diferencia alta en caja',
        tone: difference >= CASH_DIFFERENCE_ALERT_AMOUNT * 4 ? 'red' : 'yellow',
      });
    }

    if (statusCounts.pending > 0) {
      alerts.push({
        actionLabel: 'Confirmar',
        id: 'pending-orders',
        kind: 'pending',
        meta: `${statusCounts.pending} pendientes`,
        text: 'Hay pedidos esperando primera confirmacion.',
        title: 'Pedidos por confirmar',
        tone: 'yellow',
      });
    }

    if (readyOrders.length > readyOrdersWithoutCourier.length) {
      const assignedReadyCount = readyOrders.length - readyOrdersWithoutCourier.length;

      alerts.push({
        actionLabel: 'Despachar',
        id: 'ready-orders',
        kind: 'ready',
        meta: `${assignedReadyCount} listos`,
        text: 'Estos pedidos ya pueden pasar a entrega o recojo.',
        title: 'Listos para entregar',
        tone: 'blue',
      });
    }

    const criticalProductIds = new Set(criticalStockProducts.map((product) => product.id));
    const warningStockProducts = stockRiskProducts.filter((product) => !criticalProductIds.has(product.id));

    if (warningStockProducts.length > 0) {
      const belowMinimumCount = lowStockProducts.filter((product) => !criticalProductIds.has(product.id)).length;

      alerts.push({
        actionLabel: 'Reponer',
        id: 'low-stock',
        kind: 'stock',
        meta: `${warningStockProducts.length} alertas`,
        text: belowMinimumCount > 0
          ? `${belowMinimumCount} ya estan bajo minimo y otros se acercan al quiebre.`
          : 'Productos activos se acercan al minimo por demanda reciente.',
        title: 'Riesgo de quiebre',
        tone: 'yellow',
      });
    }

    if (cashOrders.length > 0) {
      alerts.push({
        actionLabel: 'Ver cobros',
        id: 'cash-orders',
        kind: 'cash',
        meta: formatCurrency(cashOrders.reduce((total, order) => total + order.total, 0)),
        text: 'Pedidos activos con pago en efectivo por cobrar.',
        title: 'Efectivo pendiente',
        tone: 'green',
      });
    }

    if (alerts.length === 0) {
      alerts.push({
        actionLabel: 'Ver pedidos',
        id: 'healthy-operation',
        kind: 'healthy',
        meta: 'Sin alertas',
        text: 'No hay atrasos, stock critico, outbox fallido ni caja descuadrada.',
        title: 'Operacion en orden',
        tone: 'green',
      });
    }

    return alerts.slice(0, 6);
  }, [
    cashClosurePreview.difference,
    cashOrders,
    criticalStockProducts,
    delayedOrders,
    failedOutboxEntries,
    lowStockProducts,
    readyOrders,
    readyOrdersWithoutCourier,
    stockRiskProducts,
    statusCounts.pending,
    syncDiagnostics,
  ]);

  return {
    courierMembers,
    dashboardStats,
    failedOutboxEntries,
    operationalAlerts,
    paymentSummary,
    syncDiagnostics,
  };
}
