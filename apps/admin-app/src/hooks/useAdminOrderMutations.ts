import { Alert, Linking } from 'react-native';
import type { Dispatch, SetStateAction } from 'react';

import {
  BUSINESS_NAME,
  type AdminOrder,
  type AdminOrderCourierHistoryEvent,
  type AdminOrderPatch,
  type AdminOrderPaymentHistoryEvent,
  type AdminOrderStatusHistoryEvent,
  type AdminRole,
  type AdminSession,
  type AuditEntityType,
  type AuditEvent,
  type CashClosure,
  type CreateOrderClaimInput,
  type CustomerProfile,
  type OrderClaim,
  type OrderClaimStatus,
  type OrderPreparationChecklist,
  type OrderPreparationRecord,
  type PaymentStatus,
  type Product,
  type ReturnRefundWorkflowAction,
  type StockMovement,
  applyReturnRefundWorkflowAction,
  buildCriticalApprovalRequirement,
  buildStrongConfirmationPhrase,
  canRoleChangeOrderStatus,
  canRoleManageOrderDetails,
  canRoleManageOrderPayment,
  createOrderClaim,
  createOrderPreparationRecord,
  createLocalAdminOrderCourierHistoryEvent,
  createLocalAdminOrderPaymentHistoryEvent,
  createLocalAdminOrderStatusHistoryEvent,
  getOrderClaimReasonLabel,
  getOrderClaimStatusLabel,
  getReturnRefundWorkflowStatusLabel,
  getCourierDispatchEtaMinutes,
  getCashClosureForOrder,
  getStockReservationQuantities,
  isOrderPreparedForReady,
  normalizeCustomerPhone,
  recordStockMovement,
  releaseReservedStockForOrder,
  saveCustomerNote,
  saveAdminOrderCourierHistory,
  saveAdminOrderPatch,
  saveAdminOrderPaymentHistory,
  saveAdminOrders,
  saveAdminOrderStatusHistory,
  saveOrderClaims,
  saveOrderPreparations,
  updateOrderClaimStatus as updateOrderClaimStatusRecord,
} from '@appmayda/shared/admin';
import { saveProducts } from '@appmayda/shared/catalog';

import type { StrongConfirmationRequest } from '../types/admin';
import { orderStatusMeta, paymentStatusMeta } from '../components/orders/orderPresentation';

type RecordAdminAudit = (
  action: string,
  entityType: AuditEntityType,
  entityId: string,
  detail: string,
  riskLevel?: AuditEvent['riskLevel'],
  metadata?: AuditEvent['metadata'],
) => Promise<void>;

type UseAdminOrderMutationsParams = {
  adminRole: AdminRole;
  adminSession: AdminSession | null;
  cashClosures: CashClosure[];
  customerProfiles: Record<string, CustomerProfile>;
  onRecordAudit: RecordAdminAudit;
  orderClaims: OrderClaim[];
  orderPreparations: OrderPreparationRecord[];
  orders: AdminOrder[];
  products: Product[];
  requestStrongConfirmation: (request: StrongConfirmationRequest) => void;
  setCustomerProfiles: Dispatch<SetStateAction<Record<string, CustomerProfile>>>;
  setOrderClaims: Dispatch<SetStateAction<OrderClaim[]>>;
  setOrderPreparations: Dispatch<SetStateAction<OrderPreparationRecord[]>>;
  setOrderCourierHistory: Dispatch<SetStateAction<AdminOrderCourierHistoryEvent[]>>;
  setOrderPaymentHistory: Dispatch<SetStateAction<AdminOrderPaymentHistoryEvent[]>>;
  setOrders: Dispatch<SetStateAction<AdminOrder[]>>;
  setOrderStatusHistory: Dispatch<SetStateAction<AdminOrderStatusHistoryEvent[]>>;
  setProducts: Dispatch<SetStateAction<Product[]>>;
  setStockMovements: Dispatch<SetStateAction<StockMovement[]>>;
};

const normalizePhone = (value: string) => value.replace(/\D/g, '');

const appendOrderNote = (currentNote: string | undefined, entry: string) =>
  [currentNote?.trim(), `[Reparto ${new Date().toISOString()}] ${entry}`]
    .filter(Boolean)
    .join('\n');

const paymentApprovalStatuses = new Set<PaymentStatus>(['verified', 'review_required', 'rejected']);

export function useAdminOrderMutations({
  adminRole,
  adminSession,
  cashClosures,
  customerProfiles,
  onRecordAudit,
  orderClaims,
  orderPreparations,
  orders,
  products,
  requestStrongConfirmation,
  setCustomerProfiles,
  setOrderClaims,
  setOrderPreparations,
  setOrderCourierHistory,
  setOrderPaymentHistory,
  setOrders,
  setOrderStatusHistory,
  setProducts,
  setStockMovements,
}: UseAdminOrderMutationsParams) {
  const assertOrderIsEditable = (orderId: string) => {
    const lockedClosure = getCashClosureForOrder(orderId, cashClosures);

    if (!lockedClosure) {
      return true;
    }

    Alert.alert(
      'Pedido bloqueado por caja',
      `El pedido ${orderId} ya esta incluido en el cierre ${lockedClosure.businessDate}.`,
    );
    return false;
  };

  const persistOrders = async (nextOrders: AdminOrder[], orderId?: string, patch?: AdminOrderPatch) => {
    const previousOrder = orderId ? orders.find((order) => order.id === orderId) : undefined;
    setOrders(nextOrders);

    if (
      orderId &&
      patch?.status &&
      previousOrder &&
      previousOrder.status !== patch.status
    ) {
      const nextHistoryEvent = createLocalAdminOrderStatusHistoryEvent({
        actorEmail: adminSession?.email,
        nextStatus: patch.status,
        orderId,
        previousStatus: previousOrder.status,
      });

      setOrderStatusHistory((currentHistory) => {
        const nextHistory = [nextHistoryEvent, ...currentHistory].slice(0, 500);
        saveAdminOrderStatusHistory(nextHistory).catch(() => undefined);
        return nextHistory;
      });
    }

    if (
      orderId &&
      patch?.paymentStatus &&
      previousOrder &&
      previousOrder.paymentStatus !== patch.paymentStatus
    ) {
      const nextPaymentHistoryEvent = createLocalAdminOrderPaymentHistoryEvent({
        actorEmail: adminSession?.email,
        nextPaymentStatus: patch.paymentStatus,
        note: patch.paymentStatusNote,
        orderId,
        previousPaymentStatus: previousOrder.paymentStatus,
      });

      setOrderPaymentHistory((currentHistory) => {
        const nextHistory = [nextPaymentHistoryEvent, ...currentHistory].slice(0, 500);
        saveAdminOrderPaymentHistory(nextHistory).catch(() => undefined);
        return nextHistory;
      });
    }

    if (orderId && patch) {
      await saveAdminOrderPatch(nextOrders, orderId, patch);
      return;
    }

    await saveAdminOrders(nextOrders);
  };

  const persistOrderClaims = async (nextClaims: OrderClaim[]) => {
    setOrderClaims(nextClaims);
    await saveOrderClaims(nextClaims);
  };

  const persistOrderPreparations = async (nextPreparations: OrderPreparationRecord[]) => {
    setOrderPreparations(nextPreparations);
    await saveOrderPreparations(nextPreparations);
  };

  const appendClaimCustomerNote = async (order: AdminOrder, claim: OrderClaim, detail: string) => {
    const phone = normalizeCustomerPhone(order.customerPhone);
    const currentNote = customerProfiles[phone]?.note?.trim();
    const nextNote = [
      currentNote,
      `[Reclamo ${claim.id}] ${detail}`,
    ].filter(Boolean).join('\n');
    const profile = await saveCustomerNote({
      displayName: order.customerName,
      note: nextNote,
      phone,
    });

    setCustomerProfiles((current) => ({
      ...current,
      [profile.phone]: profile,
    }));
  };

  const applyOrderStatusChange = async (orderId: string, status: AdminOrder['status']) => {
    const currentOrder = orders.find((order) => order.id === orderId);

    if (!currentOrder || !canRoleChangeOrderStatus(adminRole, currentOrder.status, status)) {
      Alert.alert('Cambio no permitido', 'Ese pedido ya no puede pasar a ese estado.');
      return;
    }

    if (!assertOrderIsEditable(orderId)) {
      return;
    }

    if (status === 'ready' && !isOrderPreparedForReady(orderPreparations, orderId)) {
      Alert.alert(
        'Checklist requerido',
        'Confirma productos, cantidades y metodo de pago antes de marcar el pedido como listo.',
      );
      return;
    }

    const nextOrders = orders.map((order) => (order.id === orderId ? { ...order, status } : order));
    await persistOrders(nextOrders, orderId, { status });
    await onRecordAudit(
      'order_status_changed',
      'order',
      orderId,
      `${currentOrder?.status ?? 'desconocido'} -> ${status}`,
      status === 'cancelled' ? 'high' : 'normal',
    );

    if (!currentOrder || status !== 'cancelled' || currentOrder.status === 'cancelled') {
      return;
    }

    const nextProducts = releaseReservedStockForOrder(products, currentOrder.items);
    const releasedQuantities = getStockReservationQuantities(currentOrder.items);

    setProducts(nextProducts);
    await saveProducts(nextProducts, { syncRemote: false });
    const movements = await Promise.all(
      [...releasedQuantities.entries()].map(async ([productId, releasedQuantity]) => {
        const previousProduct = products.find((product) => product.id === productId);
        const nextProduct = nextProducts.find((product) => product.id === productId);
        const orderLine = currentOrder.items.find((item) => item.productId === productId);

        if (!previousProduct || !nextProduct) {
          return null;
        }

        return recordStockMovement(
          {
            productId,
            productName: orderLine?.productName ?? previousProduct.name,
            quantity: releasedQuantity,
            previousStock: previousProduct.stock,
            nextStock: nextProduct.stock,
            type: 'restore',
            reason: `Pedido cancelado ${currentOrder.id}`,
          },
          { syncRemote: false },
        );
      }),
    );
    setStockMovements((current) => [
      ...movements.filter((movement): movement is StockMovement => Boolean(movement)),
      ...current,
    ].slice(0, 80));
  };

  const updateOrderStatus = async (orderId: string, status: AdminOrder['status']) => {
    const currentOrder = orders.find((order) => order.id === orderId);

    if (!currentOrder || !canRoleChangeOrderStatus(adminRole, currentOrder.status, status)) {
      Alert.alert('Cambio no permitido', 'Ese pedido ya no puede pasar a ese estado.');
      return;
    }

    if (!assertOrderIsEditable(orderId)) {
      return;
    }

    if (status !== 'cancelled' || currentOrder.status === 'cancelled') {
      await applyOrderStatusChange(orderId, status);
      return;
    }

    const cancelApproval = buildCriticalApprovalRequirement({
      action: 'order_cancel',
      targetLabel: `${currentOrder.id} - ${currentOrder.customerName}`,
    });

    requestStrongConfirmation({
      action: 'cancel_order',
      approvalRequirement: cancelApproval,
      detail: cancelApproval.detail,
      entityId: currentOrder.id,
      entityType: 'order',
      message: cancelApproval.message,
      minimumReasonLength: cancelApproval.minimumReasonLength,
      onConfirm: () => applyOrderStatusChange(orderId, status),
      phrase: buildStrongConfirmationPhrase('cancel_order', currentOrder.id),
      reasonLabel: 'Motivo de cancelacion',
      reasonRequired: cancelApproval.requiresReason,
      requiresRemote: true,
      requiresOwnerApproval: cancelApproval.requiresOwner,
      title: cancelApproval.title,
    });
  };

  const assignOrderCourier = async (orderId: string, courierEmail?: string) => {
    if (!canRoleManageOrderDetails(adminRole)) {
      Alert.alert('Accion no permitida', 'Tu rol no puede asignar repartidores.');
      return;
    }

    if (!assertOrderIsEditable(orderId)) {
      return;
    }

    const nextCourierEmail = courierEmail || undefined;
    const currentOrder = orders.find((order) => order.id === orderId);
    const nextOrders = orders.map((order) =>
      order.id === orderId ? { ...order, courierEmail: nextCourierEmail } : order,
    );
    await persistOrders(nextOrders, orderId, { courierEmail: nextCourierEmail });

    if (currentOrder && currentOrder.courierEmail !== nextCourierEmail) {
      const nextHistoryEvent = createLocalAdminOrderCourierHistoryEvent({
        actorEmail: adminSession?.email,
        nextCourierEmail,
        orderId,
        previousCourierEmail: currentOrder.courierEmail,
      });

      setOrderCourierHistory((currentHistory) => {
        const nextHistory = [nextHistoryEvent, ...currentHistory].slice(0, 500);
        saveAdminOrderCourierHistory(nextHistory).catch(() => undefined);
        return nextHistory;
      });
    }

    await onRecordAudit(
      'order_courier_assigned',
      'order',
      orderId,
      courierEmail ? `Repartidor ${courierEmail}` : 'Repartidor removido',
    );
  };

  const setOrderEta = async (orderId: string, minutes: number | null) => {
    if (!canRoleManageOrderDetails(adminRole)) {
      Alert.alert('Accion no permitida', 'Tu rol no puede modificar el tiempo estimado.');
      return;
    }

    if (!assertOrderIsEditable(orderId)) {
      return;
    }

    const estimatedDeliveryAt = minutes === null ? undefined : new Date(Date.now() + minutes * 60000).toISOString();
    const nextOrders = orders.map((order) =>
      order.id === orderId ? { ...order, estimatedDeliveryAt } : order,
    );
    await persistOrders(nextOrders, orderId, { estimatedDeliveryAt });
    await onRecordAudit(
      'order_eta_updated',
      'order',
      orderId,
      minutes === null ? 'ETA removido' : `ETA ${minutes} min`,
    );
  };

  const updateOrderPaymentStatus = async (orderId: string, paymentStatus: PaymentStatus, note = '') => {
    if (!canRoleManageOrderPayment(adminRole)) {
      Alert.alert('Accion no permitida', 'Tu rol no puede validar pagos.');
      return;
    }

    if (!assertOrderIsEditable(orderId)) {
      return;
    }

    const currentOrder = orders.find((order) => order.id === orderId);

    if (!currentOrder || currentOrder.paymentStatus === paymentStatus) {
      return;
    }

    if (paymentStatus === 'refunded' && adminRole !== 'owner') {
      Alert.alert('Aprobacion del dueno requerida', 'Solo el dueno puede aprobar reembolsos.');
      return;
    }

    const nextOrders = orders.map((order) =>
      order.id === orderId ? { ...order, paymentStatus } : order,
    );

    const normalizedNote = note.trim();

    if (paymentApprovalStatuses.has(paymentStatus) && !normalizedNote) {
      Alert.alert(
        'Nota requerida',
        'Agrega una nota de revision para aprobar, mandar a revision o rechazar el pago.',
      );
      return;
    }

    const applyPaymentStatusChange = async () => {
      await persistOrders(nextOrders, orderId, {
        paymentStatus,
        paymentStatusNote: normalizedNote || undefined,
      });
      await onRecordAudit(
        'order_payment_status_changed',
        'order',
        orderId,
        `${paymentStatusMeta[currentOrder.paymentStatus].label} -> ${paymentStatusMeta[paymentStatus].label}${
          normalizedNote ? `: ${normalizedNote}` : ''
        }`,
        paymentStatus === 'refunded' || paymentStatus === 'rejected' || paymentStatus === 'review_required'
          ? 'high'
          : 'normal',
        {
          approval_action: paymentStatus === 'verified' ? 'paid' : paymentStatus,
          note: normalizedNote || null,
          previous_payment_status: currentOrder.paymentStatus,
          next_payment_status: paymentStatus,
          payment_method: currentOrder.paymentMethod,
          payment_operation_number: currentOrder.paymentOperationNumber ?? null,
          payment_proof_image_url: currentOrder.paymentProofImageUrl ?? null,
        },
      );
    };

    const refundApproval = paymentStatus === 'refunded'
      ? buildCriticalApprovalRequirement({
          action: 'refund_payment',
          amount: currentOrder.total,
          targetLabel: orderId,
        })
      : null;

    requestStrongConfirmation({
      action: paymentStatus === 'refunded' ? 'approve_payment_refund' : 'change_payment_status',
      approvalRequirement: refundApproval ?? undefined,
      detail: refundApproval?.detail ?? `${orderId}: ${paymentStatusMeta[currentOrder.paymentStatus].label} -> ${paymentStatusMeta[paymentStatus].label}`,
      entityId: orderId,
      entityType: 'order',
      message: refundApproval?.message ?? 'Cambiar el pago afecta conciliacion, caja y reportes.',
      minimumReasonLength: refundApproval?.minimumReasonLength,
      onConfirm: applyPaymentStatusChange,
      phrase: buildStrongConfirmationPhrase(paymentStatus === 'refunded' ? 'approve_payment_refund' : 'change_payment_status', orderId),
      reasonLabel: refundApproval ? 'Motivo del reembolso' : undefined,
      reasonRequired: refundApproval?.requiresReason,
      requiresRemote: paymentStatus === 'refunded',
      requiresOwnerApproval: refundApproval?.requiresOwner,
      title: refundApproval?.title ?? 'Cambiar estado de pago',
    });
  };

  const updateOrderInternalNote = async (orderId: string, internalNote: string) => {
    if (!canRoleManageOrderDetails(adminRole)) {
      Alert.alert('Accion no permitida', 'Tu rol no puede editar notas internas.');
      return;
    }

    if (!assertOrderIsEditable(orderId)) {
      return;
    }

    const trimmedNote = internalNote.trim();
    const nextInternalNote = trimmedNote || undefined;
    const nextOrders = orders.map((order) =>
      order.id === orderId ? { ...order, internalNote: nextInternalNote } : order,
    );
    await persistOrders(nextOrders, orderId, { internalNote: nextInternalNote });
    await onRecordAudit('order_internal_note_updated', 'order', orderId, trimmedNote || 'Nota vacia');
  };

  const assertCourierDeliveryActionAllowed = (order: AdminOrder, actionLabel: string) => {
    if (order.deliveryMethod !== 'delivery' || order.status !== 'ready') {
      Alert.alert('Accion no disponible', `${actionLabel} solo aplica a pedidos delivery listos.`);
      return false;
    }

    if (!canRoleChangeOrderStatus(adminRole, order.status, 'delivered')) {
      Alert.alert('Accion no permitida', 'Tu rol no puede gestionar esta entrega.');
      return false;
    }

    return assertOrderIsEditable(order.id);
  };

  const markOrderOnTheWay = async (orderId: string) => {
    const currentOrder = orders.find((order) => order.id === orderId);

    if (!currentOrder || !assertCourierDeliveryActionAllowed(currentOrder, 'Estoy en camino')) {
      return;
    }

    const etaMinutes = getCourierDispatchEtaMinutes(currentOrder.deliveryZoneId);
    const estimatedDeliveryAt = new Date(Date.now() + etaMinutes * 60000).toISOString();
    const nextInternalNote = appendOrderNote(currentOrder.internalNote, `Repartidor en camino. ETA ${etaMinutes} min.`);
    const nextOrders = orders.map((order) =>
      order.id === orderId ? { ...order, estimatedDeliveryAt, internalNote: nextInternalNote } : order,
    );

    await persistOrders(nextOrders, orderId, { estimatedDeliveryAt, internalNote: nextInternalNote });
    await onRecordAudit(
      'order_courier_on_the_way',
      'order',
      orderId,
      `Repartidor en camino - ETA ${etaMinutes} min`,
    );
  };

  const recordDeliveryIssue = async (orderId: string, reason: string) => {
    const currentOrder = orders.find((order) => order.id === orderId);
    const normalizedReason = reason.trim();

    if (!currentOrder || !assertCourierDeliveryActionAllowed(currentOrder, 'No se pudo entregar')) {
      return;
    }

    if (!normalizedReason) {
      Alert.alert('Motivo requerido', 'Escribe por que no se pudo entregar el pedido.');
      return;
    }

    const nextInternalNote = appendOrderNote(currentOrder.internalNote, `No se pudo entregar: ${normalizedReason}`);
    const nextOrders = orders.map((order) =>
      order.id === orderId ? { ...order, estimatedDeliveryAt: undefined, internalNote: nextInternalNote } : order,
    );

    await persistOrders(nextOrders, orderId, {
      estimatedDeliveryAt: undefined,
      internalNote: nextInternalNote,
    });
    await onRecordAudit(
      'order_delivery_issue_recorded',
      'order',
      orderId,
      normalizedReason,
      'high',
    );
  };

  const registerOrderClaim = async (
    orderId: string,
    input: Omit<CreateOrderClaimInput, 'createdBy' | 'orderId'>,
  ) => {
    if (!canRoleManageOrderDetails(adminRole)) {
      Alert.alert('Accion no permitida', 'Tu rol no puede registrar reclamos.');
      return;
    }

    const currentOrder = orders.find((order) => order.id === orderId);

    if (!currentOrder) {
      Alert.alert('Pedido no encontrado', 'No se pudo encontrar el pedido para este reclamo.');
      return;
    }

    const claim = createOrderClaim({
      input: {
        ...input,
        createdBy: adminSession?.email,
        orderId,
      },
      order: currentOrder,
    });
    const nextClaims = [claim, ...orderClaims].slice(0, 500);

    await persistOrderClaims(nextClaims);
    await appendClaimCustomerNote(
      currentOrder,
      claim,
      `${getOrderClaimReasonLabel(claim.reason)} abierto. ${claim.note ?? claim.impact.summary}`,
    );
    await onRecordAudit(
      'order_claim_registered',
      'order',
      orderId,
      `${getOrderClaimReasonLabel(claim.reason)}: ${claim.note ?? 'sin nota'}`,
      'high',
      {
        claimId: claim.id,
        impact: claim.impact,
        photoUri: claim.photoUri ?? null,
        reason: claim.reason,
      },
    );
  };

  const saveOrderPreparationChecklist = async ({
    checklist,
    deliveryEvidenceUri,
    orderId,
    photoUri,
  }: {
    checklist: OrderPreparationChecklist;
    deliveryEvidenceUri?: string;
    orderId: string;
    photoUri?: string;
  }) => {
    if (!canRoleManageOrderDetails(adminRole)) {
      Alert.alert('Accion no permitida', 'Tu rol no puede registrar preparacion.');
      return;
    }

    const currentOrder = orders.find((order) => order.id === orderId);

    if (!currentOrder) {
      Alert.alert('Pedido no encontrado', 'No se pudo encontrar el pedido para preparar.');
      return;
    }

    if (!assertOrderIsEditable(orderId)) {
      return;
    }

    const currentPreparation = orderPreparations.find((preparation) => preparation.orderId === orderId);
    const nextPreparation = createOrderPreparationRecord({
      input: {
        checklist,
        deliveryEvidenceUri,
        orderId,
        photoUri,
        preparedBy: adminSession?.email,
      },
      previousRecord: currentPreparation,
    });
    const nextPreparations = [
      nextPreparation,
      ...orderPreparations.filter((preparation) => preparation.id !== nextPreparation.id),
    ].slice(0, 500);

    await persistOrderPreparations(nextPreparations);
    await onRecordAudit(
      'order_preparation_checklist_saved',
      'order',
      orderId,
      `Preparado por ${nextPreparation.preparedBy}`,
      'normal',
      {
        checklist: nextPreparation.checklist,
        hasDeliveryEvidence: Boolean(nextPreparation.deliveryEvidenceUri),
        hasPhoto: Boolean(nextPreparation.photoUri),
        missingProductCount: (nextPreparation.checklist.productLines ?? []).reduce(
          (total, line) => total + Math.max(0, line.missingQuantity),
          0,
        ),
        preparedBy: nextPreparation.preparedBy,
        substitutionsApproved: Boolean(nextPreparation.checklist.substitutionsApproved),
      },
    );
  };

  const advanceReturnRefundWorkflow = async (claimId: string, action: ReturnRefundWorkflowAction) => {
    const currentClaim = orderClaims.find((claim) => claim.id === claimId);

    if (!currentClaim) {
      Alert.alert('Caso no encontrado', 'No se pudo encontrar la devolucion seleccionada.');
      return;
    }

    const order = orders.find((item) => item.id === currentClaim.orderId);

    if (!order) {
      Alert.alert('Pedido no encontrado', 'No se pudo encontrar el pedido asociado.');
      return;
    }

    if (!canRoleManageOrderDetails(adminRole)) {
      Alert.alert('Accion no permitida', 'Tu rol no puede gestionar devoluciones ni reembolsos.');
      return;
    }

    if (!assertOrderIsEditable(order.id)) {
      return;
    }

    if ((action === 'approve' || action === 'reject' || action === 'mark_refunded') && adminRole !== 'owner') {
      Alert.alert('Aprobacion del dueno requerida', 'Solo el dueno puede aprobar, rechazar o ejecutar reembolsos.');
      return;
    }

    if (action === 'mark_refunded' && !canRoleManageOrderPayment(adminRole)) {
      Alert.alert('Accion no permitida', 'Tu rol no puede cambiar pagos.');
      return;
    }

    const nextClaim = applyReturnRefundWorkflowAction({
      action,
      actorEmail: adminSession?.email,
      claim: currentClaim,
      note: `${getOrderClaimReasonLabel(currentClaim.reason)} - ${order.id}`,
      refundAmount: action === 'mark_refunded' ? order.total : undefined,
    });
    const nextClaims = orderClaims.map((claim) => (claim.id === claimId ? nextClaim : claim));

    await persistOrderClaims(nextClaims);

    if (action === 'mark_stock_adjusted') {
      const orderLine = order.items.find((item) => products.some((product) => product.id === item.productId));
      const product = orderLine ? products.find((item) => item.id === orderLine.productId) : undefined;

      if (product && orderLine) {
        const movement = await recordStockMovement(
          {
            productId: product.id,
            productName: product.name,
            quantity: 0,
            previousStock: product.stock,
            nextStock: product.stock,
            type: 'adjustment',
            reason: `Revision devolucion ${order.id} ${currentClaim.id}`,
          },
          { syncRemote: false },
        );
        setStockMovements((current) => [movement, ...current].slice(0, 80));
      }
    }

    if (action === 'mark_refunded' && order.paymentStatus !== 'refunded') {
      const nextOrders = orders.map((item) =>
        item.id === order.id ? { ...item, paymentStatus: 'refunded' as PaymentStatus } : item,
      );

      await persistOrders(nextOrders, order.id, {
        paymentStatus: 'refunded',
        paymentStatusNote: `Reembolso por caso ${currentClaim.id}`,
      });
    }

    if (action === 'reject' || action === 'mark_refunded' || action === 'close') {
      await appendClaimCustomerNote(
        order,
        nextClaim,
        `${getOrderClaimReasonLabel(nextClaim.reason)} ${getReturnRefundWorkflowStatusLabel(nextClaim.returnRefundWorkflow?.status ?? 'closed').toLowerCase()}.`,
      );
    }

    await onRecordAudit(
      `return_refund_workflow_${action}`,
      'order',
      order.id,
      `${currentClaim.id}: ${getReturnRefundWorkflowStatusLabel(nextClaim.returnRefundWorkflow?.status ?? 'requested')}`,
      action === 'approve' || action === 'reject' || action === 'mark_refunded' ? 'high' : 'normal',
      {
        claimId,
        customer_phone: currentClaim.customerPhone,
        refund_amount: nextClaim.returnRefundWorkflow?.refundAmount ?? null,
        workflow_status: nextClaim.returnRefundWorkflow?.status ?? null,
      },
    );
  };

  const changeOrderClaimStatus = async (claimId: string, status: OrderClaimStatus) => {
    const currentClaim = orderClaims.find((claim) => claim.id === claimId);

    if (!currentClaim) {
      Alert.alert('Reclamo no encontrado', 'No se pudo encontrar el reclamo seleccionado.');
      return;
    }

    if (!canRoleManageOrderDetails(adminRole)) {
      Alert.alert('Accion no permitida', 'Tu rol no puede cambiar reclamos.');
      return;
    }

    const nextClaim = updateOrderClaimStatusRecord({ claim: currentClaim, status });
    const nextClaims = orderClaims.map((claim) => (claim.id === claimId ? nextClaim : claim));
    const order = orders.find((item) => item.id === currentClaim.orderId);

    await persistOrderClaims(nextClaims);

    if (order && (status === 'resolved' || status === 'rejected')) {
      await appendClaimCustomerNote(
        order,
        nextClaim,
        `${getOrderClaimReasonLabel(nextClaim.reason)} ${getOrderClaimStatusLabel(status).toLowerCase()}.`,
      );
    }

    await onRecordAudit(
      'order_claim_status_changed',
      'order',
      currentClaim.orderId,
      `${getOrderClaimStatusLabel(currentClaim.status)} -> ${getOrderClaimStatusLabel(status)}`,
      status === 'resolved' || status === 'rejected' ? 'high' : 'normal',
      {
        claimId,
        impact: nextClaim.impact,
        nextStatus: status,
        previousStatus: currentClaim.status,
      },
    );
  };

  const contactOrderCustomer = async (order: AdminOrder) => {
    const digits = normalizePhone(order.customerPhone);
    const phone = digits.startsWith('51') ? digits : `51${digits}`;
    const message = `Hola ${order.customerName}, te escribimos de ${BUSINESS_NAME} sobre tu pedido ${order.id}. Estado: ${
      orderStatusMeta[order.status].label
    }.`;
    const url = `https://wa.me/${phone}?text=${encodeURIComponent(message)}`;

    try {
      await Linking.openURL(url);
      await onRecordAudit('order_whatsapp_opened', 'order', order.id, `${order.customerName} - ${phone}`);
    } catch {
      Alert.alert('No se pudo abrir WhatsApp', 'Revisa el numero del cliente e intenta nuevamente.');
    }
  };

  return {
    advanceReturnRefundWorkflow,
    assignOrderCourier,
    changeOrderClaimStatus,
    contactOrderCustomer,
    markOrderOnTheWay,
    recordDeliveryIssue,
    registerOrderClaim,
    saveOrderPreparationChecklist,
    setOrderEta,
    updateOrderInternalNote,
    updateOrderPaymentStatus,
    updateOrderStatus,
  };
}
