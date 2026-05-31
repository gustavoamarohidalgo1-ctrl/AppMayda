import { useEffect, useMemo, useState } from 'react';
import * as ImagePicker from 'expo-image-picker';
import {
  Alert,
  Image,
  type ImageStyle,
  Linking,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from 'react-native';
import {
  AlertTriangle,
  BadgeCheck,
  CalendarClock,
  CheckCircle2,
  Clock3,
  Copy,
  CreditCard,
  MapPin,
  MessageCircle,
  Phone,
  ReceiptText,
  Truck,
  XCircle,
} from 'lucide-react-native';

import {
  canTransitionOrderStatus,
  createPreparationChecklistFromOrder,
  createSignedPaymentProofUrl,
  emptyPreparationChecklist,
  formatCurrency,
  getDeliveryZoneById,
  getOrderClaimReasonLabel,
  getOrderClaimStatusLabel,
  getNextOperationalOrderStatus,
  orderClaimReasonOptions,
  orderClaimStatusOptions,
  summarizePaymentReconciliationIssues,
} from '@appmayda/shared/admin';
import type {
  AdminOrder,
  AdminOrderCourierHistoryEvent,
  AdminOrderPaymentHistoryEvent,
  AdminOrderStatusHistoryEvent,
  AdminTeamMember,
  AuditEvent,
  CreateOrderClaimInput,
  OrderClaim,
  OrderClaimReason,
  OrderClaimStatus,
  OrderPreparationChecklist,
  OrderPreparationRecord,
  OrderStatus,
  PaymentReconciliationIssue,
  PaymentStatus,
  ReturnsRefundsReport,
  StockMovement,
} from '@appmayda/shared/admin';
import { styles } from '../../styles/adminStyles';
import {
  formatAgeLabel,
  formatEtaLabel,
  formatOrderDate,
  getOrderAgeMinutes,
  isDelayedOrder,
  orderStatusMeta,
  paymentStatusMeta,
} from './orderPresentation';
import { buildOrderTimelineEvents, OrderTimelinePanel } from './OrderTimelinePanel';

type ClipboardCapableGlobal = typeof globalThis & {
  navigator?: {
    clipboard?: {
      writeText?: (text: string) => Promise<void>;
    };
  };
};

const normalizePhoneNumber = (value: string) => value.replace(/\D/g, '');

const paymentApprovalActions: Array<{
  label: string;
  status: Extract<PaymentStatus, 'rejected' | 'review_required' | 'verified'>;
  testId: string;
}> = [
  { label: 'Aprobar pago', status: 'verified', testId: 'payment-approve-button' },
  { label: 'Enviar a revision', status: 'review_required', testId: 'payment-review-button' },
  { label: 'Rechazar pago', status: 'rejected', testId: 'payment-reject-button' },
];

const buildOrderSummary = (order: AdminOrder) => {
  const address =
    order.deliveryMethod === 'delivery'
      ? order.customerAddress
      : 'Recojo en tienda';
  const items = order.items
    .map((item) => `${item.quantity} x ${item.productName}`)
    .join(', ');

  return [
    `Pedido ${order.id}`,
    `Cliente: ${order.customerName}`,
    `Telefono: ${order.customerPhone}`,
    `Entrega: ${address}`,
    `Pago: ${order.paymentMethod} (${paymentStatusMeta[order.paymentStatus].label})`,
    `Estado: ${orderStatusMeta[order.status].label}`,
    `Items: ${items}`,
    `Total: ${formatCurrency(order.total)}`,
  ].join('\n');
};

export function OrderProgress({ status }: { status: OrderStatus }) {
  if (status === 'cancelled') {
    return (
      <View style={styles.cancelledProgress}>
        <XCircle color="#b42318" size={16} strokeWidth={2.5} />
        <Text style={styles.cancelledProgressText}>Pedido cancelado</Text>
      </View>
    );
  }

  const steps: Array<{ key: Exclude<OrderStatus, 'cancelled'>; label: string }> = [
    { key: 'pending', label: 'Pedido' },
    { key: 'confirmed', label: 'Confirmado' },
    { key: 'ready', label: 'Listo' },
    { key: 'delivered', label: 'Entregado' },
  ];
  const currentIndex = steps.findIndex((step) => step.key === status);

  return (
    <View style={styles.progressSteps}>
      {steps.map((step, index) => {
        const isComplete = index <= currentIndex;

        return (
          <View key={step.key} style={styles.progressStep}>
            <View style={[styles.progressDot, isComplete && styles.progressDotActive]} />
            <Text style={[styles.progressLabel, isComplete && styles.progressLabelActive]}>{step.label}</Text>
          </View>
        );
      })}
    </View>
  );
}

export function OrderCard({
  auditEvents = [],
  canChangeStatus = canTransitionOrderStatus,
  claims = [],
  compact,
  couriers = [],
  courierHistory = [],
  order,
  paymentReconciliationIssues = [],
  paymentHistory = [],
  preparation,
  returnsRefundLines = [],
  statusHistory = [],
  stockMovements = [],
  onAssignCourier,
  onChangeClaimStatus,
  onContactCustomer,
  onCreateClaim,
  onChangeStatus,
  onChangeNote,
  onChangePaymentStatus,
  onSavePreparation,
  onSetEta,
}: {
  auditEvents?: AuditEvent[];
  canChangeStatus?: (currentStatus: OrderStatus, nextStatus: OrderStatus) => boolean;
  claims?: OrderClaim[];
  compact?: boolean;
  couriers?: AdminTeamMember[];
  courierHistory?: AdminOrderCourierHistoryEvent[];
  order: AdminOrder;
  paymentReconciliationIssues?: PaymentReconciliationIssue[];
  paymentHistory?: AdminOrderPaymentHistoryEvent[];
  preparation?: OrderPreparationRecord;
  returnsRefundLines?: ReturnsRefundsReport['lines'];
  statusHistory?: AdminOrderStatusHistoryEvent[];
  stockMovements?: StockMovement[];
  onAssignCourier?: (orderId: string, courierEmail: string) => void;
  onChangeClaimStatus?: (claimId: string, status: OrderClaimStatus) => Promise<void> | void;
  onContactCustomer: (order: AdminOrder) => void;
  onCreateClaim?: (orderId: string, input: Omit<CreateOrderClaimInput, 'createdBy' | 'orderId'>) => Promise<void> | void;
  onChangeStatus: (orderId: string, status: AdminOrder['status']) => void;
  onChangeNote?: (orderId: string, note: string) => void;
  onChangePaymentStatus?: (orderId: string, paymentStatus: PaymentStatus, note?: string) => void;
  onSavePreparation?: (request: {
    checklist: OrderPreparationChecklist;
    deliveryEvidenceUri?: string;
    orderId: string;
    photoUri?: string;
  }) => Promise<void> | void;
  onSetEta?: (orderId: string, minutes: number | null) => void;
}) {
  const [internalNoteDraft, setInternalNoteDraft] = useState(order.internalNote ?? '');
  const [claimFormVisible, setClaimFormVisible] = useState(false);
  const [claimNoteDraft, setClaimNoteDraft] = useState('');
  const [claimPhotoUriDraft, setClaimPhotoUriDraft] = useState('');
  const [claimReasonDraft, setClaimReasonDraft] = useState<OrderClaimReason>('wrong_product');
  const [preparationChecklistDraft, setPreparationChecklistDraft] = useState<OrderPreparationChecklist>(
    () => createPreparationChecklistFromOrder(order, preparation?.checklist ?? emptyPreparationChecklist()),
  );
  const [deliveryEvidenceUriDraft, setDeliveryEvidenceUriDraft] = useState(preparation?.deliveryEvidenceUri ?? '');
  const [preparationPhotoUriDraft, setPreparationPhotoUriDraft] = useState(preparation?.photoUri ?? '');
  const [signedPaymentProofUrl, setSignedPaymentProofUrl] = useState<string | undefined>();
  const [paymentReviewNoteDraft, setPaymentReviewNoteDraft] = useState('');
  const status = orderStatusMeta[order.status];
  const paymentStatus = paymentStatusMeta[order.paymentStatus];
  const nextStatus = getNextOperationalOrderStatus(order.status);
  const allowedNextStatus = nextStatus && canChangeStatus(order.status, nextStatus) ? nextStatus : null;
  const canCancelOrder = canChangeStatus(order.status, 'cancelled');
  const deliveryZoneLabel =
    order.deliveryMethod === 'delivery' && order.deliveryZoneId ? getDeliveryZoneById(order.deliveryZoneId).label : '';
  const deliveryFeeLabel =
    order.deliveryMethod === 'delivery'
      ? order.deliveryFee && order.deliveryFee > 0
        ? formatCurrency(order.deliveryFee)
        : 'Gratis'
      : 'Sin delivery';
  const hasPaymentProof = Boolean(
    order.paymentOperationNumber || order.paymentProofImageUrl || order.paymentProofSubmittedAt,
  );
  const hasPaymentReconciliationIssues = paymentReconciliationIssues.length > 0;
  const activeClaimCount = claims.filter((claim) => claim.status === 'open' || claim.status === 'in_review').length;
  const preparationLines = preparationChecklistDraft.productLines ?? [];
  const preparationComplete =
    preparationChecklistDraft.paymentConfirmed &&
    preparationChecklistDraft.productsConfirmed &&
    preparationChecklistDraft.quantitiesConfirmed &&
    preparationLines.every((line) => line.confirmed && line.checkedQuantity >= line.expectedQuantity && line.missingQuantity === 0);
  const canSendToReview = hasPaymentReconciliationIssues && order.paymentStatus !== 'review_required';
  const ageMinutes = getOrderAgeMinutes(order.createdAt);
  const delayed = isDelayedOrder(order);
  const priority =
    delayed
      ? { label: 'Prioridad alta', style: styles.orderPriorityHigh, textStyle: styles.orderPriorityTextHigh }
      : order.status === 'pending'
        ? { label: 'Prioridad media', style: styles.orderPriorityMedium, textStyle: styles.orderPriorityTextMedium }
        : { label: 'Prioridad normal', style: styles.orderPriorityNormal, textStyle: styles.orderPriorityTextNormal };
  const timelineEvents = useMemo(
    () => buildOrderTimelineEvents({
      auditEvents,
      claims,
      courierHistory,
      order,
      paymentHistory,
      paymentReconciliationIssues,
      preparation,
      returnsRefundLines,
      statusHistory,
      stockMovements,
    }),
    [
      auditEvents,
      claims,
      courierHistory,
      order,
      paymentHistory,
      paymentReconciliationIssues,
      preparation,
      returnsRefundLines,
      statusHistory,
      stockMovements,
    ],
  );
  const callOrderCustomer = async () => {
    const digits = normalizePhoneNumber(order.customerPhone);

    if (!digits) {
      Alert.alert('Telefono no disponible', 'Este pedido no tiene un numero valido para llamar.');
      return;
    }

    try {
      await Linking.openURL(`tel:${digits}`);
    } catch {
      Alert.alert('No se pudo llamar', 'Revisa el numero del cliente o la app de telefono.');
    }
  };
  const copyOrderSummary = async () => {
    const summary = buildOrderSummary(order);
    const clipboard = (globalThis as ClipboardCapableGlobal).navigator?.clipboard;

    if (clipboard?.writeText) {
      try {
        await clipboard.writeText(summary);
        Alert.alert('Resumen copiado', 'El resumen del pedido quedo listo para pegar.');
        return;
      } catch {
        // Fall through to the readable summary so the admin does not lose the context.
      }
    }

    Alert.alert('Resumen del pedido', summary);
  };
  const pickClaimPhoto = async () => {
    const permissionResult = await ImagePicker.requestMediaLibraryPermissionsAsync();

    if (!permissionResult.granted) {
      Alert.alert('Permiso requerido', 'Necesitamos acceso a tus imagenes para adjuntar la foto del reclamo.');
      return;
    }

    const result = await ImagePicker.launchImageLibraryAsync({
      allowsEditing: false,
      mediaTypes: ['images'],
      quality: 0.75,
    });

    if (result.canceled || !result.assets[0]?.uri) {
      return;
    }

    setClaimPhotoUriDraft(result.assets[0].uri);
  };
  const pickPreparationPhoto = async () => {
    const permissionResult = await ImagePicker.requestMediaLibraryPermissionsAsync();

    if (!permissionResult.granted) {
      Alert.alert('Permiso requerido', 'Necesitamos acceso a tus imagenes para adjuntar la foto del pedido preparado.');
      return;
    }

    const result = await ImagePicker.launchImageLibraryAsync({
      allowsEditing: false,
      mediaTypes: ['images'],
      quality: 0.75,
    });

    if (result.canceled || !result.assets[0]?.uri) {
      return;
    }

    setPreparationPhotoUriDraft(result.assets[0].uri);
  };
  const pickDeliveryEvidencePhoto = async () => {
    const permissionResult = await ImagePicker.requestMediaLibraryPermissionsAsync();

    if (!permissionResult.granted) {
      Alert.alert('Permiso requerido', 'Necesitamos acceso a tus imagenes para adjuntar la evidencia de entrega.');
      return;
    }

    const result = await ImagePicker.launchImageLibraryAsync({
      allowsEditing: false,
      mediaTypes: ['images'],
      quality: 0.75,
    });

    if (result.canceled || !result.assets[0]?.uri) {
      return;
    }

    setDeliveryEvidenceUriDraft(result.assets[0].uri);
  };
  const togglePreparationChecklist = (field: keyof OrderPreparationChecklist) => {
    setPreparationChecklistDraft((current) => ({
      ...current,
      [field]: !current[field],
    }));
  };
  const updatePreparationLine = (
    productId: string,
    updater: (line: NonNullable<OrderPreparationChecklist['productLines']>[number]) => NonNullable<OrderPreparationChecklist['productLines']>[number],
  ) => {
    setPreparationChecklistDraft((current) => {
      const normalizedChecklist = createPreparationChecklistFromOrder(order, current);
      const productLines = (normalizedChecklist.productLines ?? []).map((line) =>
        line.productId === productId ? updater(line) : line,
      );
      const allLinesComplete = productLines.every((line) =>
        line.confirmed && line.checkedQuantity >= line.expectedQuantity && line.missingQuantity === 0,
      );

      return {
        ...normalizedChecklist,
        productLines,
        productsConfirmed: allLinesComplete,
        quantitiesConfirmed: allLinesComplete,
      };
    });
  };
  const submitPreparation = async () => {
    await onSavePreparation?.({
      checklist: createPreparationChecklistFromOrder(order, preparationChecklistDraft),
      deliveryEvidenceUri: deliveryEvidenceUriDraft,
      orderId: order.id,
      photoUri: preparationPhotoUriDraft,
    });
  };
  const submitClaim = async () => {
    if (!claimNoteDraft.trim() && !claimPhotoUriDraft.trim()) {
      Alert.alert('Evidencia requerida', 'Agrega una nota interna o una foto para registrar el reclamo.');
      return;
    }

    await onCreateClaim?.(order.id, {
      note: claimNoteDraft,
      photoUri: claimPhotoUriDraft,
      reason: claimReasonDraft,
    });
    setClaimNoteDraft('');
    setClaimPhotoUriDraft('');
    setClaimReasonDraft('wrong_product');
    setClaimFormVisible(false);
  };

  useEffect(() => {
    setInternalNoteDraft(order.internalNote ?? '');
  }, [order.id, order.internalNote]);

  useEffect(() => {
    setPreparationChecklistDraft(createPreparationChecklistFromOrder(order, preparation?.checklist ?? emptyPreparationChecklist()));
    setDeliveryEvidenceUriDraft(preparation?.deliveryEvidenceUri ?? '');
    setPreparationPhotoUriDraft(preparation?.photoUri ?? '');
  }, [order, preparation?.checklist, preparation?.deliveryEvidenceUri, preparation?.photoUri]);

  useEffect(() => {
    setPaymentReviewNoteDraft('');
    setClaimFormVisible(false);
    setClaimNoteDraft('');
    setClaimPhotoUriDraft('');
    setClaimReasonDraft('wrong_product');
  }, [order.id]);

  useEffect(() => {
    let isActive = true;

    setSignedPaymentProofUrl(undefined);

    if (!order.paymentProofImageUrl) {
      return () => {
        isActive = false;
      };
    }

    createSignedPaymentProofUrl(order.paymentProofImageUrl)
      .then((url) => {
        if (isActive) {
          setSignedPaymentProofUrl(url);
        }
      })
      .catch(() => {
        if (isActive) {
          setSignedPaymentProofUrl(undefined);
        }
      });

    return () => {
      isActive = false;
    };
  }, [order.id, order.paymentProofImageUrl]);

  return (
    <View testID={`admin-order-card-${order.id}`} style={styles.orderCard}>
      <View style={styles.orderTopRow}>
        <View>
          <Text style={styles.orderId}>{order.id}</Text>
          <Text style={styles.orderCustomer}>{order.customerName}</Text>
        </View>
        <View style={styles.orderBadges}>
          <View style={[styles.statusPill, { backgroundColor: status.bg }]}>
            <Text style={[styles.statusPillText, { color: status.color }]}>{status.label}</Text>
          </View>
          {order.status !== 'delivered' && order.status !== 'cancelled' ? (
            <View style={[styles.orderAgePill, delayed && styles.orderAgePillDelayed]}>
              <Clock3 color={delayed ? '#b42318' : '#64748b'} size={12} strokeWidth={2.6} />
              <Text style={[styles.orderAgeText, delayed && styles.orderAgeTextDelayed]}>
                {formatAgeLabel(ageMinutes)}
              </Text>
            </View>
          ) : null}
          {!compact ? (
            <View style={[styles.orderPriorityPill, priority.style]}>
              <Text style={[styles.orderPriorityText, priority.textStyle]}>{priority.label}</Text>
            </View>
          ) : null}
          {!compact ? (
            <View style={[styles.paymentStatusPill, { backgroundColor: paymentStatus.bg }]}>
              <Text style={[styles.paymentStatusText, { color: paymentStatus.color }]}>{paymentStatus.label}</Text>
            </View>
          ) : null}
        </View>
      </View>

      <View style={styles.orderInfoGrid}>
        <View style={styles.orderInfoLine}>
          <Phone color="#64748b" size={15} />
          <Text numberOfLines={1} style={styles.orderInfoText}>
            {order.customerPhone}
          </Text>
        </View>
        <View style={styles.orderInfoLine}>
          <Truck color="#64748b" size={15} />
          <Text numberOfLines={1} style={styles.orderInfoText}>
            {order.deliveryMethod === 'delivery'
              ? `${deliveryZoneLabel ? `${deliveryZoneLabel} - ` : ''}${order.customerAddress}`
              : 'Recojo en tienda'}
          </Text>
        </View>
        <View style={styles.orderInfoLine}>
          <CreditCard color="#64748b" size={15} />
          <Text numberOfLines={1} style={styles.orderInfoText}>
            {order.paymentMethod}{order.paymentTiming === 'now' ? ' - pagar ahora' : ' - al recibir'} · {paymentStatus.label}
          </Text>
        </View>
        <View style={styles.orderInfoLine}>
          <CalendarClock color="#64748b" size={15} />
          <Text numberOfLines={1} style={styles.orderInfoText}>
            {order.deliveryWindow ? `${order.deliveryWindow} - ` : ''}{formatOrderDate(order.createdAt)}
          </Text>
        </View>
        {order.addressReference ? (
          <View style={styles.orderInfoLine}>
            <MapPin color="#64748b" size={15} />
            <Text numberOfLines={1} style={styles.orderInfoText}>
              Ref. {order.addressReference}
            </Text>
          </View>
        ) : null}
      </View>

      {!compact ? <OrderProgress status={order.status} /> : null}

      {!compact ? <OrderTimelinePanel events={timelineEvents} /> : null}

      {!compact ? (
        <View style={styles.paymentProofPanel}>
          <View style={styles.orderOpsHeader}>
            <View style={styles.paymentIssueTitleRow}>
              <CheckCircle2 color={preparationComplete ? '#0f766e' : '#b45309'} size={16} strokeWidth={2.5} />
              <Text style={styles.orderOpsTitle}>Calidad de preparacion</Text>
            </View>
            <Text style={styles.orderOpsMeta}>
              {preparation?.preparedBy ? preparation.preparedBy.split('@')[0] : 'Sin preparar'}
            </Text>
          </View>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.orderOpsChips}>
            {[
              { field: 'productsConfirmed' as const, label: 'Productos' },
              { field: 'quantitiesConfirmed' as const, label: 'Cantidades' },
              { field: 'paymentConfirmed' as const, label: 'Pago' },
            ].map((item) => {
              const isActive = preparationChecklistDraft[item.field];

              return (
                <Pressable
                  key={`${order.id}-prep-${item.field}`}
                  style={[styles.orderOpsChip, isActive && styles.orderOpsChipActive]}
                  onPress={() => togglePreparationChecklist(item.field)}
                >
                  <Text style={[styles.orderOpsChipText, isActive && styles.orderOpsChipTextActive]}>
                    {item.label}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>
          <View style={styles.preparationLineList}>
            {preparationLines.map((line) => (
              <View key={`${order.id}-prep-line-${line.productId}`} style={styles.preparationLine}>
                <View style={styles.reportCopy}>
                  <Text numberOfLines={1} style={styles.reportName}>{line.productName}</Text>
                  <Text style={styles.reportMeta}>
                    esperado {line.expectedQuantity} · revisado {line.checkedQuantity} · faltante {line.missingQuantity}
                  </Text>
                  <TextInput
                    placeholder="Codigo escaneado o referencia manual"
                    placeholderTextColor="#94a3b8"
                    style={styles.preparationScanInput}
                    value={line.scannedCode ?? ''}
                    onChangeText={(value) =>
                      updatePreparationLine(line.productId, (currentLine) => ({
                        ...currentLine,
                        scannedCode: value,
                      }))
                    }
                  />
                </View>
                <View style={styles.supplierActions}>
                  <Pressable
                    style={[styles.orderEtaButton, line.confirmed && styles.statusMiniButtonActive]}
                    onPress={() =>
                      updatePreparationLine(line.productId, (currentLine) => ({
                        ...currentLine,
                        checkedQuantity: currentLine.expectedQuantity,
                        confirmed: true,
                        missingQuantity: 0,
                      }))
                    }
                  >
                    <CheckCircle2 color={line.confirmed ? '#ffffff' : '#0f766e'} size={13} strokeWidth={2.5} />
                    <Text style={[styles.orderEtaText, line.confirmed && styles.statusMiniButtonTextActive]}>
                      OK
                    </Text>
                  </Pressable>
                  <Pressable
                    style={styles.orderEtaButton}
                    onPress={() =>
                      updatePreparationLine(line.productId, (currentLine) => ({
                        ...currentLine,
                        checkedQuantity: Math.max(0, currentLine.checkedQuantity - 1),
                        confirmed: false,
                        missingQuantity: currentLine.missingQuantity + 1,
                      }))
                    }
                  >
                    <AlertTriangle color="#b45309" size={13} strokeWidth={2.5} />
                    <Text style={styles.orderEtaText}>Falta</Text>
                  </Pressable>
                </View>
              </View>
            ))}
          </View>
          <View style={styles.orderEtaRow}>
            <Pressable
              style={[styles.orderEtaButton, preparationChecklistDraft.missingProductsConfirmed && styles.statusMiniButtonActive]}
              onPress={() => togglePreparationChecklist('missingProductsConfirmed')}
            >
              <Text style={[styles.orderEtaText, preparationChecklistDraft.missingProductsConfirmed && styles.statusMiniButtonTextActive]}>
                Faltantes revisados
              </Text>
            </Pressable>
            <Pressable
              style={[styles.orderEtaButton, preparationChecklistDraft.substitutionsApproved && styles.statusMiniButtonActive]}
              onPress={() => togglePreparationChecklist('substitutionsApproved')}
            >
              <Text style={[styles.orderEtaText, preparationChecklistDraft.substitutionsApproved && styles.statusMiniButtonTextActive]}>
                Sustituciones aprobadas
              </Text>
            </Pressable>
          </View>
          <View style={styles.orderEtaRow}>
            <Pressable style={styles.orderEtaButton} onPress={pickPreparationPhoto}>
              <ReceiptText color="#0f172a" size={14} strokeWidth={2.5} />
              <Text style={styles.orderEtaText}>Foto preparada</Text>
            </Pressable>
            {preparationPhotoUriDraft ? (
              <Pressable style={styles.orderEtaButton} onPress={() => setPreparationPhotoUriDraft('')}>
                <Text style={styles.orderEtaText}>Quitar foto</Text>
              </Pressable>
            ) : null}
            <Pressable style={styles.orderEtaButton} onPress={pickDeliveryEvidencePhoto}>
              <Truck color="#0f172a" size={14} strokeWidth={2.5} />
              <Text style={styles.orderEtaText}>Foto entrega</Text>
            </Pressable>
            {deliveryEvidenceUriDraft ? (
              <Pressable style={styles.orderEtaButton} onPress={() => setDeliveryEvidenceUriDraft('')}>
                <Text style={styles.orderEtaText}>Quitar entrega</Text>
              </Pressable>
            ) : null}
            {onSavePreparation ? (
              <Pressable style={styles.orderEtaButton} onPress={submitPreparation}>
                <CheckCircle2 color="#0f766e" size={14} strokeWidth={2.5} />
                <Text style={styles.orderEtaText}>Guardar checklist</Text>
              </Pressable>
            ) : null}
          </View>
          {preparationPhotoUriDraft ? (
            <View style={styles.paymentProofImageButton}>
              <Image source={{ uri: preparationPhotoUriDraft }} style={styles.paymentProofImage as ImageStyle} />
              <Text style={styles.paymentProofOpenText}>Foto del pedido preparado</Text>
            </View>
          ) : null}
          {deliveryEvidenceUriDraft ? (
            <View style={styles.paymentProofImageButton}>
              <Image source={{ uri: deliveryEvidenceUriDraft }} style={styles.paymentProofImage as ImageStyle} />
              <Text style={styles.paymentProofOpenText}>Evidencia de entrega</Text>
            </View>
          ) : null}
          <Text style={styles.paymentIssueText}>
            {preparationComplete ? 'Checklist completo para marcar listo.' : 'Falta confirmar checklist antes de marcar listo.'}
          </Text>
        </View>
      ) : null}

      {!compact ? (
        <View style={styles.quickStatusPanel}>
          <Text style={styles.orderOpsLabel}>Cambio rapido</Text>
          <View style={styles.quickStatusRow}>
            {(['pending', 'confirmed', 'ready', 'delivered'] as OrderStatus[]).map((statusOption) => {
              const isActive = order.status === statusOption;
              const canSelectStatus = canChangeStatus(order.status, statusOption);
              const optionMeta = orderStatusMeta[statusOption];

              return (
                <Pressable
                  key={`${order.id}-${statusOption}`}
                  disabled={isActive || !canSelectStatus}
                  testID={`admin-order-${order.id}-status-${statusOption}`}
                  style={[
                    styles.quickStatusButton,
                    isActive && styles.quickStatusButtonActive,
                    !canSelectStatus && !isActive && styles.quickStatusButtonDisabled,
                  ]}
                  onPress={() => onChangeStatus(order.id, statusOption)}
                >
                  <Text style={[
                    styles.quickStatusText,
                    isActive && styles.quickStatusTextActive,
                    !isActive && { color: optionMeta.color },
                  ]}>
                    {optionMeta.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>
      ) : null}

      {!compact ? (
        <View style={styles.orderMoneyGrid}>
          <View style={styles.orderMoneyItem}>
            <Text style={styles.orderMoneyLabel}>Subtotal</Text>
            <Text style={styles.orderMoneyValue}>{formatCurrency(order.subtotal ?? order.total)}</Text>
          </View>
          <View style={styles.orderMoneyItem}>
            <Text style={styles.orderMoneyLabel}>Delivery</Text>
            <Text style={styles.orderMoneyValue}>{deliveryFeeLabel}</Text>
          </View>
          <View style={styles.orderMoneyItem}>
            <Text style={styles.orderMoneyLabel}>Descuento</Text>
            <Text style={styles.orderMoneyValue}>{formatCurrency(order.discount ?? 0)}</Text>
          </View>
          <View style={styles.orderMoneyItem}>
            <Text style={styles.orderMoneyLabel}>Pago</Text>
            <Text style={[styles.orderMoneyValue, { color: paymentStatus.color }]}>{paymentStatus.label}</Text>
          </View>
        </View>
      ) : null}

      {!compact && hasPaymentProof ? (
        <View testID={`admin-order-${order.id}-payment-proof-panel`} style={styles.paymentProofPanel}>
          <View style={styles.orderOpsHeader}>
            <Text style={styles.orderOpsTitle}>Comprobante</Text>
            <Text style={styles.orderOpsMeta}>
              {order.paymentProofSubmittedAt ? formatOrderDate(order.paymentProofSubmittedAt) : 'Pendiente'}
            </Text>
          </View>
          {order.paymentOperationNumber ? (
            <View testID={`admin-order-${order.id}-payment-operation`} style={styles.paymentProofLine}>
              <ReceiptText color="#0f766e" size={15} strokeWidth={2.5} />
              <Text style={styles.paymentProofText}>Operacion {order.paymentOperationNumber}</Text>
            </View>
          ) : null}
          {order.paymentProofImageUrl && signedPaymentProofUrl ? (
            <Pressable
              testID={`admin-order-${order.id}-payment-proof-open`}
              style={styles.paymentProofImageButton}
              onPress={() => Linking.openURL(signedPaymentProofUrl).catch(() => undefined)}
            >
              <Image
                source={{ uri: signedPaymentProofUrl }}
                style={styles.paymentProofImage as ImageStyle}
                testID={`admin-order-${order.id}-payment-proof-image`}
              />
              <Text style={styles.paymentProofOpenText}>Abrir imagen</Text>
            </Pressable>
          ) : order.paymentProofImageUrl ? (
            <View testID={`admin-order-${order.id}-payment-proof-pending`} style={styles.paymentProofLine}>
              <ReceiptText color="#64748b" size={15} strokeWidth={2.5} />
              <Text style={styles.paymentProofText}>Imagen privada pendiente de acceso admin</Text>
            </View>
          ) : null}
        </View>
      ) : null}

      {!compact && hasPaymentReconciliationIssues ? (
        <View style={styles.paymentIssuePanel}>
          <View style={styles.orderOpsHeader}>
            <View style={styles.paymentIssueTitleRow}>
              <AlertTriangle color="#b42318" size={16} strokeWidth={2.5} />
              <Text style={styles.orderOpsTitle}>Conciliacion requiere revision</Text>
            </View>
            <Text style={styles.orderOpsMeta}>{paymentReconciliationIssues.length}</Text>
          </View>
          {paymentReconciliationIssues.slice(0, 3).map((issue) => (
            <View key={issue.id} style={styles.paymentIssueLine}>
              <Text style={styles.paymentIssueTitle}>{issue.title}</Text>
              <Text style={styles.paymentIssueText}>{issue.detail}</Text>
            </View>
          ))}
          {canSendToReview ? (
            <Pressable
              style={styles.paymentIssueAction}
              onPress={() =>
                onChangePaymentStatus?.(
                  order.id,
                  'review_required',
                  summarizePaymentReconciliationIssues(paymentReconciliationIssues),
                )
              }
            >
              <Text style={styles.paymentIssueActionText}>Enviar a revision</Text>
            </Pressable>
          ) : null}
        </View>
      ) : null}

      {!compact ? (
        <View style={styles.paymentIssuePanel}>
          <View style={styles.orderOpsHeader}>
            <View style={styles.paymentIssueTitleRow}>
              <AlertTriangle color={activeClaimCount > 0 ? '#b42318' : '#0f766e'} size={16} strokeWidth={2.5} />
              <Text style={styles.orderOpsTitle}>Devoluciones / Reclamos</Text>
            </View>
            <Text style={styles.orderOpsMeta}>{activeClaimCount} activo(s)</Text>
          </View>

          {claims.length > 0 ? (
            <View style={styles.diagnosticsList}>
              {claims.slice(0, 3).map((claim) => (
                <View key={claim.id} style={styles.paymentIssueLine}>
                  <View style={styles.orderOpsHeader}>
                    <Text style={styles.paymentIssueTitle}>{getOrderClaimReasonLabel(claim.reason)}</Text>
                    <Text style={styles.orderOpsMeta}>{getOrderClaimStatusLabel(claim.status)}</Text>
                  </View>
                  <Text style={styles.paymentIssueText}>{claim.note ?? 'Sin nota interna.'}</Text>
                  <Text style={styles.paymentIssueText}>{claim.impact.summary}</Text>
                  {claim.photoUri ? (
                    <Pressable
                      style={styles.paymentProofLine}
                      onPress={() => Linking.openURL(claim.photoUri ?? '').catch(() => undefined)}
                    >
                      <ReceiptText color="#0f766e" size={15} strokeWidth={2.5} />
                      <Text style={styles.paymentProofText}>Foto adjunta</Text>
                    </Pressable>
                  ) : null}
                  {onChangeClaimStatus ? (
                    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.orderOpsChips}>
                      {orderClaimStatusOptions.map((statusOption) => {
                        const isActive = claim.status === statusOption;

                        return (
                          <Pressable
                            key={`${claim.id}-${statusOption}`}
                            disabled={isActive}
                            style={[styles.orderOpsChip, isActive && styles.orderOpsChipActive]}
                            onPress={() => onChangeClaimStatus(claim.id, statusOption)}
                          >
                            <Text style={[styles.orderOpsChipText, isActive && styles.orderOpsChipTextActive]}>
                              {getOrderClaimStatusLabel(statusOption)}
                            </Text>
                          </Pressable>
                        );
                      })}
                    </ScrollView>
                  ) : null}
                </View>
              ))}
            </View>
          ) : (
            <Text style={styles.paymentIssueText}>Sin reclamos registrados para este pedido.</Text>
          )}

          {onCreateClaim ? (
            <>
              <Pressable
                style={styles.paymentIssueAction}
                onPress={() => setClaimFormVisible((current) => !current)}
              >
                <Text style={styles.paymentIssueActionText}>
                  {claimFormVisible ? 'Ocultar formulario' : 'Registrar reclamo'}
                </Text>
              </Pressable>
              {claimFormVisible ? (
                <View style={styles.diagnosticsList}>
                  <Text style={styles.orderOpsLabel}>Motivo</Text>
                  <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.orderOpsChips}>
                    {orderClaimReasonOptions.map((reason) => {
                      const isActive = claimReasonDraft === reason;

                      return (
                        <Pressable
                          key={`${order.id}-${reason}`}
                          style={[styles.orderOpsChip, isActive && styles.orderOpsChipActive]}
                          onPress={() => setClaimReasonDraft(reason)}
                        >
                          <Text style={[styles.orderOpsChipText, isActive && styles.orderOpsChipTextActive]}>
                            {getOrderClaimReasonLabel(reason)}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </ScrollView>

                  <Text style={styles.orderOpsLabel}>Nota interna</Text>
                  <TextInput
                    multiline
                    placeholder="Ej. falto una bolsa, cliente adjunta foto, revisar compensacion"
                    placeholderTextColor="#94a3b8"
                    style={styles.orderNoteInput}
                    value={claimNoteDraft}
                    onChangeText={setClaimNoteDraft}
                  />

                  <View style={styles.orderEtaRow}>
                    <Pressable style={styles.orderEtaButton} onPress={pickClaimPhoto}>
                      <ReceiptText color="#0f172a" size={14} strokeWidth={2.5} />
                      <Text style={styles.orderEtaText}>Adjuntar foto</Text>
                    </Pressable>
                    {claimPhotoUriDraft ? (
                      <Pressable style={styles.orderEtaButton} onPress={() => setClaimPhotoUriDraft('')}>
                        <Text style={styles.orderEtaText}>Quitar foto</Text>
                      </Pressable>
                    ) : null}
                  </View>

                  {claimPhotoUriDraft ? (
                    <View style={styles.paymentProofImageButton}>
                      <Image source={{ uri: claimPhotoUriDraft }} style={styles.paymentProofImage as ImageStyle} />
                      <Text style={styles.paymentProofOpenText}>Foto lista para adjuntar</Text>
                    </View>
                  ) : null}

                  <Text style={styles.paymentIssueText}>
                    {claimReasonDraft ? getOrderClaimReasonLabel(claimReasonDraft) : ''}: se calculara impacto en caja, stock y cliente.
                  </Text>

                  <Pressable style={styles.paymentIssueAction} onPress={submitClaim}>
                    <Text style={styles.paymentIssueActionText}>Guardar reclamo</Text>
                  </Pressable>
                </View>
              ) : null}
            </>
          ) : null}
        </View>
      ) : null}

      {!compact ? (
        <View style={styles.orderOpsPanel}>
          <View style={styles.orderOpsHeader}>
            <Text style={styles.orderOpsTitle}>Operacion</Text>
            <Text style={styles.orderOpsMeta}>ETA {formatEtaLabel(order.estimatedDeliveryAt)}</Text>
          </View>

          <Text style={styles.orderOpsLabel}>Repartidor</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.orderOpsChips}>
            <Pressable
              style={[styles.orderOpsChip, !order.courierEmail && styles.orderOpsChipActive]}
              onPress={() => onAssignCourier?.(order.id, '')}
            >
              <Text style={[styles.orderOpsChipText, !order.courierEmail && styles.orderOpsChipTextActive]}>
                Sin asignar
              </Text>
            </Pressable>
            {couriers.map((courier) => {
              const isAssigned = order.courierEmail === courier.email;

              return (
                <Pressable
                  key={`${order.id}-${courier.email}`}
                  style={[styles.orderOpsChip, isAssigned && styles.orderOpsChipActive]}
                  onPress={() => onAssignCourier?.(order.id, courier.email)}
                >
                  <Text style={[styles.orderOpsChipText, isAssigned && styles.orderOpsChipTextActive]}>
                    {courier.email.split('@')[0]}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>

          <Text style={styles.orderOpsLabel}>Tiempo estimado</Text>
          <View style={styles.orderEtaRow}>
            {[30, 45, 60].map((minutes) => (
              <Pressable key={minutes} style={styles.orderEtaButton} onPress={() => onSetEta?.(order.id, minutes)}>
                <Clock3 color="#0f172a" size={14} strokeWidth={2.5} />
                <Text style={styles.orderEtaText}>{minutes} min</Text>
              </Pressable>
            ))}
            <Pressable style={styles.orderEtaButton} onPress={() => onSetEta?.(order.id, null)}>
              <Text style={styles.orderEtaText}>Limpiar</Text>
            </Pressable>
          </View>

          {onChangePaymentStatus ? (
            <>
              <Text style={styles.orderOpsLabel}>Revision de pago</Text>
              <TextInput
                multiline
                placeholder="Nota obligatoria: operacion validada, motivo de revision o rechazo"
                placeholderTextColor="#94a3b8"
                style={styles.paymentReviewNoteInput}
                testID={`admin-order-${order.id}-payment-review-note`}
                value={paymentReviewNoteDraft}
                onChangeText={setPaymentReviewNoteDraft}
              />
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.orderOpsChips}>
                {paymentApprovalActions.map((action) => {
                  const isActive = order.paymentStatus === action.status;
                  const optionMeta = paymentStatusMeta[action.status];

                  return (
                    <Pressable
                      key={`${order.id}-${action.status}`}
                      disabled={isActive}
                      testID={`admin-order-${order.id}-${action.testId}`}
                      style={[styles.orderOpsChip, isActive && styles.orderOpsChipActive]}
                      onPress={() => {
                        onChangePaymentStatus(order.id, action.status, paymentReviewNoteDraft);
                        setPaymentReviewNoteDraft('');
                      }}
                    >
                      <Text
                        style={[
                          styles.orderOpsChipText,
                          isActive && styles.orderOpsChipTextActive,
                          !isActive && { color: optionMeta.color },
                        ]}
                      >
                        {action.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </ScrollView>
            </>
          ) : null}

          <Text style={styles.orderOpsLabel}>Nota interna</Text>
          <TextInput
            multiline
            placeholder="Ej. cliente pide llamada antes de llegar"
            placeholderTextColor="#94a3b8"
            style={styles.orderNoteInput}
            value={internalNoteDraft}
            onBlur={() => {
              if (internalNoteDraft !== (order.internalNote ?? '')) {
                onChangeNote?.(order.id, internalNoteDraft);
              }
            }}
            onChangeText={setInternalNoteDraft}
          />
        </View>
      ) : null}

      {!compact ? (
        <View style={styles.orderItems}>
          {order.items.map((item) => (
            <View key={`${order.id}-${item.productId}`} style={styles.orderItemLine}>
              <Text style={styles.orderItemText}>
                {item.quantity} x {item.productName}
              </Text>
              <Text style={styles.orderItemPrice}>{formatCurrency(item.price * item.quantity)}</Text>
            </View>
          ))}
        </View>
      ) : null}

      <View style={styles.orderFooter}>
        <Text style={styles.orderTotal}>{formatCurrency(order.total)}</Text>
        <View style={styles.orderActions}>
          {!compact ? (
            <Pressable style={styles.orderContactAction} onPress={callOrderCustomer}>
              <Phone color="#2563eb" size={15} strokeWidth={2.5} />
              <Text style={styles.orderContactText}>Llamar</Text>
            </Pressable>
          ) : null}
          {!compact ? (
            <Pressable style={styles.orderContactAction} onPress={() => onContactCustomer(order)}>
              <MessageCircle color="#2563eb" size={15} strokeWidth={2.5} />
              <Text style={styles.orderContactText}>WhatsApp</Text>
            </Pressable>
          ) : null}
          {!compact ? (
            <Pressable style={styles.orderContactAction} onPress={copyOrderSummary}>
              <Copy color="#2563eb" size={15} strokeWidth={2.5} />
              <Text style={styles.orderContactText}>Copiar</Text>
            </Pressable>
          ) : null}
          {allowedNextStatus || canCancelOrder ? (
            <>
            {!compact && canCancelOrder ? (
              <Pressable style={styles.orderCancelAction} onPress={() => onChangeStatus(order.id, 'cancelled')}>
                <XCircle color="#b42318" size={15} strokeWidth={2.5} />
                <Text style={styles.orderCancelText}>Cancelar</Text>
              </Pressable>
            ) : null}
            {allowedNextStatus ? (
              <Pressable
                testID={`admin-order-${order.id}-next-status`}
                style={styles.orderAction}
                onPress={() => onChangeStatus(order.id, allowedNextStatus)}
              >
                <CheckCircle2 color="#ffffff" size={16} strokeWidth={2.5} />
                <Text style={styles.orderActionText}>
                  {allowedNextStatus === 'confirmed' ? 'Confirmar' : allowedNextStatus === 'ready' ? 'Listo' : 'Entregar'}
                </Text>
              </Pressable>
            ) : null}
            </>
          ) : (
            <View style={styles.orderDone}>
              <BadgeCheck color="#0f766e" size={16} />
              <Text style={styles.orderDoneText}>Cerrado</Text>
            </View>
          )}
        </View>
      </View>
    </View>
  );
}
