import type { AdminOrder } from '../services/adminOrderService';
import {
  createPreparationChecklistFromOrder,
  isPreparationChecklistComplete,
  type OrderPreparationRecord,
} from './orderPreparationQuality';

export type PickingWorkflowStage =
  | 'blocked'
  | 'delivered'
  | 'packed'
  | 'picked'
  | 'ready'
  | 'received'
  | 'validated';

export type PickingWorkflowLine = {
  blocker?: string;
  completedStages: PickingWorkflowStage[];
  currentStage: PickingWorkflowStage;
  customerName: string;
  id: string;
  missingQuantity: number;
  nextAction: string;
  orderId: string;
  packedBy?: string;
  productCount: number;
  readyForDispatch: boolean;
  responsible: string;
  stageLabel: string;
  status: AdminOrder['status'];
  unitCount: number;
};

export type PickingWorkflowReport = {
  lines: PickingWorkflowLine[];
  queues: Record<PickingWorkflowStage, PickingWorkflowLine[]>;
  summary: {
    blockedCount: number;
    deliveredCount: number;
    packedCount: number;
    pickedCount: number;
    readyCount: number;
    receivedCount: number;
    totalOpen: number;
    validatedCount: number;
  };
};

const stageLabels: Record<PickingWorkflowStage, string> = {
  blocked: 'Bloqueado',
  delivered: 'Entregado',
  packed: 'Empaquetado',
  picked: 'Picking completo',
  ready: 'Listo',
  received: 'Recibido',
  validated: 'Validado',
};

const getLatestPreparation = (preparations: OrderPreparationRecord[], orderId: string) =>
  preparations
    .filter((preparation) => preparation.orderId === orderId)
    .sort((first, second) => Date.parse(second.updatedAt) - Date.parse(first.updatedAt))[0];

const getCompletedStages = (
  order: AdminOrder,
  preparation: OrderPreparationRecord | undefined,
): PickingWorkflowStage[] => {
  const stages: PickingWorkflowStage[] = ['received'];
  const checklist = createPreparationChecklistFromOrder(order, preparation?.checklist);
  const productLines = checklist.productLines ?? [];
  const allProductsChecked = productLines.length === 0 || productLines.every((line) => line.confirmed);
  const allQuantitiesChecked = productLines.length === 0 || productLines.every((line) => line.checkedQuantity >= line.expectedQuantity);

  if (order.paymentStatus === 'verified' && checklist.productsConfirmed && checklist.quantitiesConfirmed) {
    stages.push('validated');
  }

  if (allProductsChecked && allQuantitiesChecked && checklist.productsConfirmed) {
    stages.push('picked');
  }

  if (isPreparationChecklistComplete(checklist) && preparation?.photoUri) {
    stages.push('packed');
  }

  if (order.status === 'ready' || order.status === 'delivered') {
    stages.push('ready');
  }

  if (order.status === 'delivered') {
    stages.push('delivered');
  }

  return stages;
};

const getCurrentStage = ({
  completedStages,
  order,
  preparation,
}: {
  completedStages: PickingWorkflowStage[];
  order: AdminOrder;
  preparation?: OrderPreparationRecord;
}): { blocker?: string; currentStage: PickingWorkflowStage; nextAction: string } => {
  if (order.status === 'cancelled') {
    return { blocker: 'Pedido cancelado.', currentStage: 'blocked', nextAction: 'Revisar devolucion o reposicion.' };
  }

  if (order.paymentStatus === 'rejected' || order.paymentStatus === 'refunded') {
    return { blocker: `Pago ${order.paymentStatus}.`, currentStage: 'blocked', nextAction: 'Resolver pago antes de preparar.' };
  }

  if (!completedStages.includes('validated')) {
    return { currentStage: 'validated', nextAction: 'Validar pago, productos y cantidades.' };
  }

  if (!completedStages.includes('picked')) {
    return { currentStage: 'picked', nextAction: 'Confirmar lineas, escaneo y faltantes.' };
  }

  if (!completedStages.includes('packed')) {
    return { currentStage: 'packed', nextAction: preparation?.photoUri ? 'Completar checklist.' : 'Tomar evidencia y cerrar empaque.' };
  }

  if (!completedStages.includes('ready')) {
    return { currentStage: 'ready', nextAction: 'Marcar pedido como listo para despacho o recojo.' };
  }

  if (!completedStages.includes('delivered')) {
    return { currentStage: 'delivered', nextAction: 'Entregar y guardar evidencia si aplica.' };
  }

  return { currentStage: 'delivered', nextAction: 'Pedido cerrado.' };
};

const sortWorkflowLines = (lines: PickingWorkflowLine[]) => {
  const rank: Record<PickingWorkflowStage, number> = {
    blocked: 0,
    validated: 1,
    picked: 2,
    packed: 3,
    ready: 4,
    received: 5,
    delivered: 6,
  };

  return [...lines].sort((first, second) => rank[first.currentStage] - rank[second.currentStage] || first.orderId.localeCompare(second.orderId));
};

export const buildPickingWorkflowReport = ({
  orders,
  preparations,
}: {
  orders: AdminOrder[];
  preparations: OrderPreparationRecord[];
}): PickingWorkflowReport => {
  const lines = orders.map<PickingWorkflowLine>((order) => {
    const preparation = getLatestPreparation(preparations, order.id);
    const checklist = createPreparationChecklistFromOrder(order, preparation?.checklist);
    const completedStages = getCompletedStages(order, preparation);
    const stageState = getCurrentStage({ completedStages, order, preparation });
    const productLines = checklist.productLines ?? [];
    const missingQuantity = productLines.reduce((total, line) => total + Math.max(0, line.missingQuantity), 0);

    return {
      blocker: stageState.blocker,
      completedStages,
      currentStage: stageState.currentStage,
      customerName: order.customerName,
      id: `picking-workflow-${order.id}`,
      missingQuantity,
      nextAction: stageState.nextAction,
      orderId: order.id,
      packedBy: preparation?.preparedBy,
      productCount: productLines.filter((line) => line.confirmed).length,
      readyForDispatch: completedStages.includes('packed') && !stageState.blocker,
      responsible: stageState.currentStage === 'delivered' ? order.courierEmail ?? 'Sin repartidor' : preparation?.preparedBy ?? 'Sin preparador',
      stageLabel: stageLabels[stageState.currentStage],
      status: order.status,
      unitCount: order.items.reduce((total, item) => total + Math.max(0, item.quantity), 0),
    };
  });
  const queues: Record<PickingWorkflowStage, PickingWorkflowLine[]> = {
    blocked: [],
    delivered: [],
    packed: [],
    picked: [],
    ready: [],
    received: [],
    validated: [],
  };

  lines.forEach((line) => {
    queues[line.currentStage].push(line);
  });

  Object.keys(queues).forEach((stage) => {
    queues[stage as PickingWorkflowStage] = sortWorkflowLines(queues[stage as PickingWorkflowStage]);
  });

  return {
    lines: sortWorkflowLines(lines),
    queues,
    summary: {
      blockedCount: queues.blocked.length,
      deliveredCount: queues.delivered.length,
      packedCount: queues.packed.length,
      pickedCount: queues.picked.length,
      readyCount: queues.ready.length,
      receivedCount: queues.received.length,
      totalOpen: lines.filter((line) => line.currentStage !== 'delivered').length,
      validatedCount: queues.validated.length,
    },
  };
};
