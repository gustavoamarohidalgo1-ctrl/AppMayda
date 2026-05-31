import { useMemo, useState, type Dispatch, type SetStateAction } from 'react';
import { Alert, FlatList, Linking, Modal, Pressable, Text, TextInput, View } from 'react-native';
import {
  AlertTriangle,
  CheckCircle2,
  CreditCard,
  ListOrdered,
  MapPin,
  MessageCircle,
  PackageCheck,
  Phone,
  RefreshCw,
  Truck,
} from 'lucide-react-native';

import {
  buildCourierDispatchSummary,
  buildCourierRoutePlan,
  canRoleChangeOrderStatus,
  canRolePerform,
  formatCurrency,
  getOrderClaimReasonLabel,
  getOrderClaimStatusLabel,
  OrderStatusFilters,
} from '@appmayda/shared/admin';
import { FilterChipRow, type FilterChipRowItem } from '@appmayda/shared/admin';
import { PaginationControls } from '@appmayda/shared/admin';
import { SearchBar } from '@appmayda/shared/admin';
import { SectionHeader } from '@appmayda/shared/components/ui';
import type {
  DashboardStats,
  OrderDateFilter,
  OrderFilter,
  PaymentFilter,
} from '../types/admin';
import type {
  AdminOrder,
  AdminOrderCourierHistoryEvent,
  AdminOrderPaymentHistoryEvent,
  AdminOrderStatusHistoryEvent,
  AdvancedOrderQualityReport,
  CreateOrderClaimInput,
  OrderClaim,
  OrderClaimStatus,
  OrderClaimSummary,
  OrderPreparationChecklist,
  OrderPreparationRecord,
  ReturnRefundWorkflowAction,
  PickPackDispatchReport,
  PaymentReconciliationIssue,
  PaymentReconciliationReport,
  PreparationQualityReport,
  ReturnsRefundsReport,
  Support360Report,
  SupportCenterReport,
} from '@appmayda/shared/admin';
import type { AdminRole, AdminTeamMember } from '@appmayda/shared/admin';
import type { AuditEvent } from '@appmayda/shared/admin';
import type { StockMovement } from '@appmayda/shared/admin';
import type { OrderStatus, PaymentMethod, PaymentStatus } from '@appmayda/shared/admin';
import type { PaginationResult } from '@appmayda/shared/admin';
import { EmptyAdminState } from '../components/common/AdminCommon';
import {
  OrderCard,
  OrderCommandPanel,
  OrderExtraFiltersPanel,
  OrderKanbanPanel,
} from '../components/orders';
import { styles } from '../styles/adminStyles';

type StatusCounts = Record<OrderStatus, number>;
type CashCloseStats = { pendingCashTotal: number };
type OrderStatusChange = (orderId: string, status: OrderStatus) => Promise<void>;
type OrderLifecycle = {
  activeOrders: AdminOrder[];
  historicalOrders: AdminOrder[];
};
const digitalPaymentMethods: PaymentMethod[] = ['Yape', 'Plin'];
const duplicatePaymentIssueTypes = new Set<PaymentReconciliationIssue['type']>([
  'duplicate_operation_number',
  'duplicate_payment_proof',
]);
const pendingProofIssueTypes = new Set<PaymentReconciliationIssue['type']>([
  'missing_payment_evidence',
  'pending_submitted_payment',
]);

const normalizePhone = (value: string) => value.replace(/\D/g, '');

function AdminListSeparator() {
  return <View style={styles.adminListSeparator} />;
}

const callOrderCustomer = async (order: AdminOrder) => {
  const digits = normalizePhone(order.customerPhone);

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

const getDispatchAddress = (order: AdminOrder) =>
  order.deliveryMethod === 'delivery' ? order.customerAddress : 'Recojo en tienda';

function CourierDispatchPanel({
  adminRole,
  allOrders,
  courierMembers,
  orderStatusHistoryByOrderId,
  onAssignCourier,
  onChangeStatus,
  onContactCustomer,
  onMarkOnTheWay,
  onRecordDeliveryIssue,
  onShowReady,
}: {
  adminRole: AdminRole;
  allOrders: AdminOrder[];
  courierMembers: AdminTeamMember[];
  orderStatusHistoryByOrderId: Record<string, AdminOrderStatusHistoryEvent[]>;
  onAssignCourier: (orderId: string, courierEmail?: string) => void | Promise<void>;
  onChangeStatus: OrderStatusChange;
  onContactCustomer: (order: AdminOrder) => void;
  onMarkOnTheWay: (orderId: string) => Promise<void>;
  onRecordDeliveryIssue: (orderId: string, reason: string) => Promise<void>;
  onShowReady: () => void;
}) {
  const [deliveryIssueOrder, setDeliveryIssueOrder] = useState<AdminOrder | null>(null);
  const [deliveryIssueReason, setDeliveryIssueReason] = useState('');
  const routePlan = buildCourierRoutePlan({
    couriers: courierMembers,
    orders: allOrders,
    statusHistoryByOrderId: orderStatusHistoryByOrderId,
  });
  const dispatchGroups = routePlan.routes;
  const dispatchSummary = buildCourierDispatchSummary(allOrders, new Date(), { statusHistoryByOrderId: orderStatusHistoryByOrderId });
  const closeDeliveryIssueModal = () => {
    setDeliveryIssueOrder(null);
    setDeliveryIssueReason('');
  };
  const saveDeliveryIssue = async () => {
    if (!deliveryIssueOrder) {
      return;
    }

    if (!deliveryIssueReason.trim()) {
      Alert.alert('Motivo requerido', 'Escribe por que no se pudo entregar el pedido.');
      return;
    }

    await onRecordDeliveryIssue(deliveryIssueOrder.id, deliveryIssueReason);
    closeDeliveryIssueModal();
  };

  return (
    <View style={styles.paymentFilterPanel}>
      <View style={styles.productSortHeader}>
        <Truck color="#0f172a" size={18} strokeWidth={2.5} />
        <Text style={styles.productSortTitle}>Vista repartidor</Text>
      </View>

      <View style={styles.controlGrid}>
        <View style={styles.controlItem}>
          <Text style={styles.controlLabel}>Entregados hoy</Text>
          <Text style={styles.controlValue}>{dispatchSummary.deliveredToday}</Text>
        </View>
        <View style={styles.controlItem}>
          <Text style={styles.controlLabel}>Pendientes</Text>
          <Text style={styles.controlValue}>{dispatchSummary.pendingDispatch}</Text>
        </View>
        <View style={styles.controlItem}>
          <Text style={styles.controlLabel}>Efectivo por cobrar</Text>
          <Text style={styles.controlValue}>{formatCurrency(dispatchSummary.cashToCollect)}</Text>
        </View>
      </View>

      {routePlan.courierWorkloads.length > 0 ? (
        <View style={styles.diagnosticsList}>
          <View style={styles.productSortHeader}>
            <ListOrdered color="#0f172a" size={16} strokeWidth={2.5} />
            <Text style={styles.orderOpsLabel}>Carga diaria por repartidor</Text>
          </View>
          {routePlan.courierWorkloads.slice(0, 4).map((workload) => (
            <View key={`courier-workload-${workload.courierEmail}`} style={styles.reportLine}>
              <View style={styles.reportCopy}>
                <Text numberOfLines={1} style={styles.reportName}>{workload.courierEmail}</Text>
                <Text style={styles.reportMeta}>
                  activos {workload.activeCount} · listos {workload.readyCount} · en camino {workload.onTheWayCount}
                </Text>
              </View>
              <Text style={styles.reportRevenue}>{formatCurrency(workload.cashToCollect)}</Text>
            </View>
          ))}
        </View>
      ) : null}

      {dispatchGroups.length > 0 ? (
        <View style={styles.courierRouteList}>
          {dispatchGroups.map((group, groupIndex) => (
            <View key={group.zoneId} style={styles.courierZoneGroup}>
              <View style={styles.courierZoneHeader}>
                <View>
                  <Text style={styles.orderOpsLabel}>Ruta {groupIndex + 1}</Text>
                  <Text style={styles.courierZoneTitle}>{group.zoneLabel}</Text>
                </View>
                <Text style={styles.courierRouteMeta}>{group.orders.length} pedidos</Text>
              </View>
              <Text style={styles.courierSummaryText}>
                {group.zoneHint} · efectivo {formatCurrency(group.totalCashToCollect)}
              </Text>

              {group.orders.map(({ assignmentReason, cashToCollect, etaMinutes, order, priority, sequence, suggestedCourierEmail }) => {
                const canDeliver = canRoleChangeOrderStatus(adminRole, order.status, 'delivered');
                const priorityStyle =
                  priority.tone === 'red'
                    ? { pill: styles.orderPriorityHigh, text: styles.orderPriorityTextHigh }
                    : priority.tone === 'yellow'
                      ? { pill: styles.orderPriorityMedium, text: styles.orderPriorityTextMedium }
                      : { pill: styles.orderPriorityNormal, text: styles.orderPriorityTextNormal };

                return (
                  <View key={`courier-${order.id}`} style={styles.courierOrderLine}>
                    <View style={styles.courierOrderMain}>
                      <View style={styles.courierOrderTop}>
                        <View>
                          <Text style={styles.diagnosticsEntity}>#{sequence} {order.id} - {order.customerName}</Text>
                          <Text style={styles.diagnosticsError}>
                            {order.customerPhone} · {order.paymentMethod} · {formatCurrency(order.total)}
                            {cashToCollect > 0 ? ` · cobrar ${formatCurrency(cashToCollect)}` : ''}
                          </Text>
                        </View>
                        <View style={[styles.orderPriorityPill, priorityStyle.pill]}>
                          <Text style={[styles.orderPriorityText, priorityStyle.text]}>{priority.label}</Text>
                        </View>
                      </View>
                      <View style={styles.orderInfoLine}>
                        <MapPin color="#64748b" size={14} />
                        <Text numberOfLines={1} style={styles.orderInfoText}>{getDispatchAddress(order)}</Text>
                      </View>
                      <Text style={styles.courierSummaryText}>
                        {priority.detail}
                        {order.courierEmail ? ` · ${order.courierEmail.split('@')[0]}` : ' · sin repartidor'}
                      </Text>
                      <Text style={styles.courierSummaryText}>
                        ETA sugerido {etaMinutes} min · {assignmentReason}
                      </Text>
                    </View>
                    <View style={styles.courierActionRow}>
                      {!order.courierEmail && suggestedCourierEmail ? (
                        <Pressable
                          style={styles.courierActionButton}
                          onPress={() => onAssignCourier(order.id, suggestedCourierEmail)}
                        >
                          <Truck color="#0f172a" size={14} strokeWidth={2.5} />
                          <Text style={styles.courierActionText}>Asignar</Text>
                        </Pressable>
                      ) : null}
                      <Pressable style={styles.courierActionButton} onPress={() => callOrderCustomer(order)}>
                        <Phone color="#0f172a" size={14} strokeWidth={2.5} />
                        <Text style={styles.courierActionText}>Llamar</Text>
                      </Pressable>
                      <Pressable style={styles.courierActionButton} onPress={() => onContactCustomer(order)}>
                        <MessageCircle color="#0f172a" size={14} strokeWidth={2.5} />
                        <Text style={styles.courierActionText}>WhatsApp</Text>
                      </Pressable>
                      <Pressable style={styles.courierActionButton} onPress={() => onMarkOnTheWay(order.id)}>
                        <Truck color="#0f172a" size={14} strokeWidth={2.5} />
                        <Text style={styles.courierActionText}>En camino</Text>
                      </Pressable>
                      <Pressable
                        disabled={!canDeliver}
                        style={[
                          styles.courierActionButton,
                          styles.courierActionButtonPrimary,
                          !canDeliver && { opacity: 0.45 },
                        ]}
                        onPress={() => onChangeStatus(order.id, 'delivered')}
                      >
                        <CheckCircle2 color="#ffffff" size={14} strokeWidth={2.5} />
                        <Text style={styles.courierActionTextPrimary}>Entregar</Text>
                      </Pressable>
                      <Pressable
                        style={[styles.courierActionButton, styles.courierActionButtonWarning]}
                        onPress={() => {
                          setDeliveryIssueOrder(order);
                          setDeliveryIssueReason('');
                        }}
                      >
                        <AlertTriangle color="#b42318" size={14} strokeWidth={2.5} />
                        <Text style={styles.courierActionTextWarning}>No entregado</Text>
                      </Pressable>
                    </View>
                  </View>
                );
              })}
            </View>
          ))}
          <Pressable style={styles.kanbanMoreButton} onPress={onShowReady}>
            <Text style={styles.kanbanMoreText}>Ver en lista detallada</Text>
          </Pressable>
        </View>
      ) : (
        <Text style={styles.backupPanelText}>No hay pedidos delivery listos para entregar.</Text>
      )}

      <Modal visible={deliveryIssueOrder !== null} transparent animationType="fade">
        <View style={styles.modalOverlay}>
          <View style={styles.confirmationCard}>
            <View style={styles.confirmationIcon}>
              <AlertTriangle color="#ffffff" size={22} strokeWidth={2.5} />
            </View>
            <Text style={styles.confirmationTitle}>No se pudo entregar</Text>
            <Text style={styles.confirmationText}>
              {deliveryIssueOrder ? `${deliveryIssueOrder.id} - ${deliveryIssueOrder.customerName}` : ''}
            </Text>
            <View style={styles.adminField}>
              <Text style={styles.fieldLabel}>Motivo</Text>
              <TextInput
                multiline
                placeholder="Ej. cliente no contesta, direccion incompleta, no habia efectivo"
                placeholderTextColor="#94a3b8"
                style={[styles.adminInput, styles.adminInputTall]}
                value={deliveryIssueReason}
                onChangeText={setDeliveryIssueReason}
              />
            </View>
            <View style={styles.confirmationActions}>
              <Pressable style={styles.secondaryAction} onPress={closeDeliveryIssueModal}>
                <Text style={styles.secondaryActionText}>Cancelar</Text>
              </Pressable>
              <Pressable style={styles.primaryButton} onPress={saveDeliveryIssue}>
                <AlertTriangle color="#ffffff" size={15} strokeWidth={2.5} />
                <Text style={styles.primaryButtonText}>Guardar motivo</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}

function PaymentReviewQueuePanel({
  orders,
  report,
  setOrderFilter,
  setOrderDateFilter,
  setOrderSearchTerm,
  setPaymentFilter,
}: {
  orders: AdminOrder[];
  report: PaymentReconciliationReport;
  setOrderFilter: Dispatch<SetStateAction<OrderFilter>>;
  setOrderDateFilter: Dispatch<SetStateAction<OrderDateFilter>>;
  setOrderSearchTerm: Dispatch<SetStateAction<string>>;
  setPaymentFilter: Dispatch<SetStateAction<PaymentFilter>>;
}) {
  const activeDigitalOrders = orders.filter((order) =>
    digitalPaymentMethods.includes(order.paymentMethod) &&
    !['cancelled', 'delivered'].includes(order.status) &&
    ['pending', 'review_required'].includes(order.paymentStatus),
  );
  const duplicateIssues = report.issues.filter((issue) => duplicatePaymentIssueTypes.has(issue.type)).slice(0, 3);
  const pendingProofIssues = report.issues.filter((issue) => pendingProofIssueTypes.has(issue.type)).slice(0, 3);
  const openPaymentQueue = (method: PaymentMethod, searchTerm = '') => {
    setOrderFilter('active');
    setOrderDateFilter('all');
    setPaymentFilter(method);
    setOrderSearchTerm(searchTerm);
  };

  return (
    <View style={styles.paymentFilterPanel}>
      <View style={styles.productSortHeader}>
        <CreditCard color="#0f172a" size={18} strokeWidth={2.5} />
        <Text style={styles.productSortTitle}>Cola de pagos por revisar</Text>
      </View>
      <View style={styles.controlGrid}>
        {digitalPaymentMethods.map((method) => {
          const methodOrders = activeDigitalOrders.filter((order) => order.paymentMethod === method);
          const total = methodOrders.reduce((sum, order) => sum + order.total, 0);

          return (
            <Pressable key={method} style={styles.controlItem} onPress={() => openPaymentQueue(method)}>
              <Text style={styles.controlLabel}>{method}</Text>
              <Text style={styles.controlValue}>{methodOrders.length}</Text>
              <Text style={styles.diagnosticsError}>{formatCurrency(total)} en cola</Text>
            </Pressable>
          );
        })}
      </View>

      {duplicateIssues.length > 0 ? (
        <View style={styles.diagnosticsList}>
          <Text style={styles.orderOpsLabel}>Duplicados sospechosos</Text>
          {duplicateIssues.map((issue) => (
            <View key={`duplicate-${issue.id}`} style={styles.diagnosticsLine}>
              <View style={styles.diagnosticsCopy}>
                <Text style={styles.diagnosticsEntity}>{issue.orderId} - {issue.title}</Text>
                <Text style={styles.diagnosticsError}>{issue.detail}</Text>
              </View>
              <Pressable style={styles.backupRecordButton} onPress={() => openPaymentQueue(issue.method, issue.orderId)}>
                <Text style={styles.backupRecordButtonText}>Ver</Text>
              </Pressable>
            </View>
          ))}
        </View>
      ) : null}

      {pendingProofIssues.length > 0 ? (
        <View style={styles.diagnosticsList}>
          <Text style={styles.orderOpsLabel}>Comprobantes pendientes</Text>
          {pendingProofIssues.map((issue) => (
            <View key={`proof-${issue.id}`} style={styles.diagnosticsLine}>
              <View style={styles.diagnosticsCopy}>
                <Text style={styles.diagnosticsEntity}>{issue.orderId} - {issue.title}</Text>
                <Text style={styles.diagnosticsError}>{issue.detail}</Text>
              </View>
              <Pressable style={styles.backupRecordButton} onPress={() => openPaymentQueue(issue.method, issue.orderId)}>
                <Text style={styles.backupRecordButtonText}>Ver</Text>
              </Pressable>
            </View>
          ))}
        </View>
      ) : null}

      {duplicateIssues.length === 0 && pendingProofIssues.length === 0 ? (
        <Text style={styles.backupPanelText}>Sin duplicados ni comprobantes pendientes detectados.</Text>
      ) : null}
    </View>
  );
}

function OrderClaimsQueuePanel({
  claims,
  orders,
  summary,
  setOrderDateFilter,
  setOrderFilter,
  setOrderSearchTerm,
  setPaymentFilter,
}: {
  claims: OrderClaim[];
  orders: AdminOrder[];
  summary: OrderClaimSummary;
  setOrderDateFilter: Dispatch<SetStateAction<OrderDateFilter>>;
  setOrderFilter: Dispatch<SetStateAction<OrderFilter>>;
  setOrderSearchTerm: Dispatch<SetStateAction<string>>;
  setPaymentFilter: Dispatch<SetStateAction<PaymentFilter>>;
}) {
  const orderById = new Map(orders.map((order) => [order.id, order]));
  const activeClaims = claims
    .filter((claim) => claim.status === 'open' || claim.status === 'in_review')
    .slice(0, 3);
  const openClaimOrder = (orderId: string) => {
    setOrderFilter('all');
    setOrderDateFilter('all');
    setPaymentFilter('all');
    setOrderSearchTerm(orderId);
  };

  return (
    <View style={styles.paymentFilterPanel}>
      <View style={styles.productSortHeader}>
        <AlertTriangle color={summary.openCount > 0 ? '#b42318' : '#0f766e'} size={18} strokeWidth={2.5} />
        <Text style={styles.productSortTitle}>Devoluciones y reclamos</Text>
      </View>
      <View style={styles.controlGrid}>
        <View style={styles.controlItem}>
          <Text style={styles.controlLabel}>Abiertos</Text>
          <Text style={styles.controlValue}>{summary.byStatus.open}</Text>
        </View>
        <View style={styles.controlItem}>
          <Text style={styles.controlLabel}>En revision</Text>
          <Text style={styles.controlValue}>{summary.byStatus.in_review}</Text>
        </View>
        <View style={styles.controlItem}>
          <Text style={styles.controlLabel}>Impacto caja</Text>
          <Text style={styles.controlValue}>{summary.cashImpactCount}</Text>
        </View>
        <View style={styles.controlItem}>
          <Text style={styles.controlLabel}>Impacto stock</Text>
          <Text style={styles.controlValue}>{summary.stockImpactCount}</Text>
        </View>
      </View>

      {activeClaims.length > 0 ? (
        <View style={styles.diagnosticsList}>
          {activeClaims.map((claim) => {
            const order = orderById.get(claim.orderId);

            return (
              <View key={claim.id} style={styles.diagnosticsLine}>
                <View style={styles.diagnosticsCopy}>
                  <Text style={styles.diagnosticsEntity}>
                    {claim.orderId} - {getOrderClaimReasonLabel(claim.reason)}
                  </Text>
                  <Text style={styles.diagnosticsError}>
                    {getOrderClaimStatusLabel(claim.status)} · {order?.customerName ?? claim.customerName} · {claim.impact.summary}
                  </Text>
                </View>
                <Pressable style={styles.backupRecordButton} onPress={() => openClaimOrder(claim.orderId)}>
                  <Text style={styles.backupRecordButtonText}>Ver</Text>
                </Pressable>
              </View>
            );
          })}
        </View>
      ) : (
        <Text style={styles.backupPanelText}>Sin reclamos abiertos ni devoluciones en revision.</Text>
      )}
    </View>
  );
}

function ReturnsRefundsPanel({
  onAdvanceWorkflow,
  report,
  setOrderDateFilter,
  setOrderFilter,
  setOrderSearchTerm,
  setPaymentFilter,
}: {
  onAdvanceWorkflow: (claimId: string, action: ReturnRefundWorkflowAction) => Promise<void>;
  report: ReturnsRefundsReport;
  setOrderDateFilter: Dispatch<SetStateAction<OrderDateFilter>>;
  setOrderFilter: Dispatch<SetStateAction<OrderFilter>>;
  setOrderSearchTerm: Dispatch<SetStateAction<string>>;
  setPaymentFilter: Dispatch<SetStateAction<PaymentFilter>>;
}) {
  const openReturnOrder = (orderId: string) => {
    setOrderFilter('all');
    setOrderDateFilter('all');
    setPaymentFilter('all');
    setOrderSearchTerm(orderId);
  };
  const getWorkflowActions = (line: ReturnsRefundsReport['lines'][number]) => {
    const workflowStatus = line.workflowStatus ?? 'requested';
    const actions: Array<{ action: ReturnRefundWorkflowAction; label: string }> = [];

    if (line.approvalRequired && workflowStatus !== 'rejected') {
      actions.push({ action: 'approve', label: 'Aprobar' });
      actions.push({ action: 'reject', label: 'Rechazar' });
      return actions;
    }

    if (
      workflowStatus === 'approved' &&
      line.resolutionType === 'replacement' &&
      !line.stockAction.startsWith('Sin movimiento')
    ) {
      actions.push({ action: 'mark_stock_adjusted', label: 'Stock OK' });
    }

    if (
      line.resolutionType === 'refund' &&
      (workflowStatus === 'approved' || workflowStatus === 'stock_adjusted')
    ) {
      actions.push({ action: 'mark_refunded', label: 'Reembolsar' });
    }

    if (!['closed', 'refunded', 'rejected'].includes(workflowStatus)) {
      actions.push({ action: 'close', label: 'Cerrar' });
    }

    return actions;
  };

  return (
    <View style={styles.paymentFilterPanel} testID="admin-returns-refunds-center">
      <View style={styles.productSortHeader}>
        <RefreshCw color={report.summary.approvalRequiredCount > 0 ? '#b42318' : '#0f172a'} size={18} strokeWidth={2.5} />
        <Text style={styles.productSortTitle}>Devoluciones y reembolsos</Text>
      </View>

      <View style={styles.controlGrid}>
        <View style={styles.controlItem}>
          <Text style={styles.controlLabel}>Abiertos</Text>
          <Text style={styles.controlValue}>{report.summary.openCount}</Text>
        </View>
        <View style={styles.controlItem}>
          <Text style={styles.controlLabel}>Aprob.</Text>
          <Text style={styles.controlValue}>{report.summary.approvalRequiredCount}</Text>
        </View>
        <View style={styles.controlItem}>
          <Text style={styles.controlLabel}>Reembolso</Text>
          <Text style={styles.controlValue}>{formatCurrency(report.summary.refundExposure)}</Text>
        </View>
        <View style={styles.controlItem}>
          <Text style={styles.controlLabel}>Cambios</Text>
          <Text style={styles.controlValue}>{report.summary.replacementCount}</Text>
        </View>
        <View style={styles.controlItem}>
          <Text style={styles.controlLabel}>Cupones</Text>
          <Text style={styles.controlValue}>{report.summary.couponCount}</Text>
        </View>
        <View style={styles.controlItem}>
          <Text style={styles.controlLabel}>Evidencia</Text>
          <Text style={styles.controlValue}>{report.summary.missingEvidenceCount}</Text>
        </View>
      </View>

      {report.lines.length > 0 ? (
        <View style={styles.diagnosticsList}>
          {report.lines.slice(0, 6).map((line) => (
            <View key={line.claimId} style={styles.reportLine}>
              <View style={styles.reportCopy}>
                <Text numberOfLines={1} style={styles.reportName}>{line.orderId} · {line.reasonLabel}</Text>
                <Text style={styles.reportMeta}>
                  {line.statusLabel} · {line.workflowStatusLabel ?? 'Flujo pendiente'} · {line.resolutionType} · evidencia {line.evidenceStatus} · pago {line.paymentProofStatus}
                </Text>
                <Text style={styles.reportMeta}>
                  {line.paymentAction} · {line.stockAction}
                </Text>
                <Text style={styles.reportMeta}>{line.nextAction}</Text>
              </View>
              <View style={styles.reportAmounts}>
                <Text style={line.risk === 'high' ? styles.reportWarning : styles.reportProfit}>
                  {line.approvalRequired ? 'aprobar' : line.risk}
                </Text>
                <Pressable style={styles.backupRecordButton} onPress={() => openReturnOrder(line.orderId)}>
                  <Text style={styles.backupRecordButtonText}>Ver</Text>
                </Pressable>
                {getWorkflowActions(line).map((workflowAction) => (
                  <Pressable
                    key={workflowAction.action}
                    style={styles.backupRecordButton}
                    onPress={() => onAdvanceWorkflow(line.claimId, workflowAction.action)}
                  >
                    <Text style={styles.backupRecordButtonText}>{workflowAction.label}</Text>
                  </Pressable>
                ))}
              </View>
            </View>
          ))}
        </View>
      ) : (
        <Text style={styles.backupPanelText}>Sin devoluciones ni reembolsos pendientes.</Text>
      )}
    </View>
  );
}

function SupportCenterPanel({
  report,
  setOrderDateFilter,
  setOrderFilter,
  setOrderSearchTerm,
  setPaymentFilter,
}: {
  report: SupportCenterReport;
  setOrderDateFilter: Dispatch<SetStateAction<OrderDateFilter>>;
  setOrderFilter: Dispatch<SetStateAction<OrderFilter>>;
  setOrderSearchTerm: Dispatch<SetStateAction<string>>;
  setPaymentFilter: Dispatch<SetStateAction<PaymentFilter>>;
}) {
  const openSupportOrder = (orderId: string) => {
    setOrderFilter('all');
    setOrderDateFilter('all');
    setPaymentFilter('all');
    setOrderSearchTerm(orderId);
  };

  return (
    <View style={styles.paymentFilterPanel}>
      <View style={styles.productSortHeader}>
        <MessageCircle color={report.summary.overdueCount > 0 ? '#b42318' : '#0f766e'} size={18} strokeWidth={2.5} />
        <Text style={styles.productSortTitle}>Centro de soporte</Text>
      </View>
      <View style={styles.controlGrid}>
        <View style={styles.controlItem}>
          <Text style={styles.controlLabel}>Casos abiertos</Text>
          <Text style={styles.controlValue}>{report.summary.openCount}</Text>
        </View>
        <View style={styles.controlItem}>
          <Text style={styles.controlLabel}>Vencidos</Text>
          <Text style={styles.controlValue}>{report.summary.overdueCount}</Text>
        </View>
        <View style={styles.controlItem}>
          <Text style={styles.controlLabel}>Por vencer</Text>
          <Text style={styles.controlValue}>{report.summary.dueSoonCount}</Text>
        </View>
        <View style={styles.controlItem}>
          <Text style={styles.controlLabel}>Compensacion</Text>
          <Text style={styles.controlValue}>{formatCurrency(report.summary.compensationExposure)}</Text>
        </View>
      </View>

      {report.cases.length > 0 ? (
        <View style={styles.diagnosticsList}>
          {report.cases.slice(0, 5).map((supportCase) => (
            <View key={`support-${supportCase.id}`} style={styles.reportLine}>
              <View style={styles.reportCopy}>
                <Text numberOfLines={1} style={styles.reportName}>
                  {supportCase.orderId} · {supportCase.reasonLabel}
                </Text>
                <Text style={styles.reportMeta}>
                  {supportCase.responsibleArea.replace(/_/g, ' ')} · {supportCase.assignedTo ?? 'sin responsable'} · {supportCase.statusLabel}
                </Text>
                <Text style={styles.reportMeta}>
                  SLA {supportCase.hoursToDue <= 0 ? 'vencido' : `${supportCase.hoursToDue}h`} · {supportCase.compensationType} {formatCurrency(supportCase.compensationAmount)}
                </Text>
              </View>
              <Pressable style={styles.backupRecordButton} onPress={() => openSupportOrder(supportCase.orderId)}>
                <Text style={styles.backupRecordButtonText}>Abrir</Text>
              </Pressable>
            </View>
          ))}
        </View>
      ) : (
        <Text style={styles.backupPanelText}>Sin casos de soporte registrados.</Text>
      )}

      {report.customerHistory.length > 0 ? (
        <View style={styles.alertRunbook}>
          {report.customerHistory.slice(0, 3).map((customer) => (
            <Text key={`support-history-${customer.customerPhone}`} style={styles.alertRunbookStep}>
              {customer.customerName}: {customer.totalClaims} reclamo(s), {customer.openCount} abierto(s).
            </Text>
          ))}
        </View>
      ) : null}
    </View>
  );
}

function Support360Panel({
  report,
  searchTerm,
  setOrderDateFilter,
  setOrderFilter,
  setOrderSearchTerm,
  setPaymentFilter,
}: {
  report: Support360Report;
  searchTerm: string;
  setOrderDateFilter: Dispatch<SetStateAction<OrderDateFilter>>;
  setOrderFilter: Dispatch<SetStateAction<OrderFilter>>;
  setOrderSearchTerm: Dispatch<SetStateAction<string>>;
  setPaymentFilter: Dispatch<SetStateAction<PaymentFilter>>;
}) {
  const openOrder = () => {
    if (!report.order) {
      return;
    }

    setOrderFilter('all');
    setOrderDateFilter('all');
    setPaymentFilter('all');
    setOrderSearchTerm(report.order.id);
  };

  return (
    <View testID="admin-order-support-360" style={styles.paymentFilterPanel}>
      <View style={styles.productSortHeader}>
        <MessageCircle color={report.order ? '#2563eb' : '#64748b'} size={18} strokeWidth={2.5} />
        <Text style={styles.productSortTitle}>Soporte 360 por pedido</Text>
      </View>

      {!searchTerm.trim() ? (
        <Text style={styles.backupPanelText}>Busca por ID o telefono para ver pedido, cliente, pago, caja, stock, auditoria, sync y errores.</Text>
      ) : !report.order ? (
        <Text style={styles.backupPanelText}>No encontramos pedido para "{searchTerm}".</Text>
      ) : (
        <>
          <View style={styles.controlGrid}>
            <View style={styles.controlItem}>
              <Text style={styles.controlLabel}>Pedido</Text>
              <Text style={styles.controlValue}>{report.order.id}</Text>
            </View>
            <View style={styles.controlItem}>
              <Text style={styles.controlLabel}>Cliente</Text>
              <Text style={styles.controlValue}>{report.order.customerPhone}</Text>
            </View>
            <View style={styles.controlItem}>
              <Text style={styles.controlLabel}>Pago</Text>
              <Text style={styles.controlValue}>{report.paymentProof.status}</Text>
            </View>
            <View style={styles.controlItem}>
              <Text style={styles.controlLabel}>Acciones</Text>
              <Text style={styles.controlValue}>{report.summary.actionCount}</Text>
            </View>
          </View>

          <View style={styles.diagnosticsList}>
            {report.actions.slice(0, 4).map((action) => (
              <View key={action.id} style={styles.reportLine}>
                <View style={styles.reportCopy}>
                  <Text numberOfLines={1} style={styles.reportName}>{action.label}</Text>
                  <Text style={styles.reportMeta}>{action.detail}</Text>
                </View>
                <Text style={action.tone === 'red' ? styles.reportWarning : styles.reportProfit}>{action.tone}</Text>
              </View>
            ))}
          </View>

          <View style={styles.controlGrid}>
            <View style={styles.controlItem}>
              <Text style={styles.controlLabel}>Comprobante</Text>
              <Text style={styles.controlValue}>{report.paymentProof.hasProof ? 'Si' : 'No'}</Text>
            </View>
            <View style={styles.controlItem}>
              <Text style={styles.controlLabel}>Caja</Text>
              <Text style={styles.controlValue}>{report.cashClosure ? report.cashClosure.businessDate : 'N/D'}</Text>
            </View>
            <View style={styles.controlItem}>
              <Text style={styles.controlLabel}>Sync</Text>
              <Text style={styles.controlValue}>{report.summary.syncEventCount + report.summary.outboxCount}</Text>
            </View>
            <View style={styles.controlItem}>
              <Text style={styles.controlLabel}>WhatsApp</Text>
              <Text style={styles.controlValue}>{report.summary.whatsappCount}</Text>
            </View>
          </View>

          {report.timeline.length > 0 ? (
            <View style={styles.alertRunbook}>
              {report.timeline.slice(0, 5).map((line) => (
                <Text key={line.id} style={styles.alertRunbookStep}>
                  {line.title}: {line.detail}
                </Text>
              ))}
            </View>
          ) : null}

          <Pressable style={styles.backupRecordButton} onPress={openOrder}>
            <Text style={styles.backupRecordButtonText}>Abrir pedido</Text>
          </Pressable>
        </>
      )}
    </View>
  );
}

function PreparationQualityPanel({ report }: { report: PreparationQualityReport }) {
  const topPreparer = report.byPreparer[0];
  const topProduct = report.byProduct[0];
  const errorRate = report.preparedCount > 0 ? Math.round((report.errorCount / report.preparedCount) * 100) : 0;

  return (
    <View style={styles.paymentFilterPanel}>
      <View style={styles.productSortHeader}>
        <CheckCircle2 color={report.errorCount > 0 ? '#b45309' : '#0f766e'} size={18} strokeWidth={2.5} />
        <Text style={styles.productSortTitle}>Calidad de preparacion</Text>
      </View>
        <View style={styles.controlGrid}>
        <View style={styles.controlItem}>
          <Text style={styles.controlLabel}>Preparados</Text>
          <Text style={styles.controlValue}>{report.preparedCount}</Text>
        </View>
        <View style={styles.controlItem}>
          <Text style={styles.controlLabel}>Por preparar</Text>
          <Text style={styles.controlValue}>{report.readyToPrepareCount}</Text>
        </View>
        <View style={styles.controlItem}>
          <Text style={styles.controlLabel}>Errores</Text>
          <Text style={styles.controlValue}>{report.errorCount}</Text>
        </View>
        <View style={styles.controlItem}>
          <Text style={styles.controlLabel}>Tasa error</Text>
          <Text style={styles.controlValue}>{errorRate}%</Text>
        </View>
        <View style={styles.controlItem}>
          <Text style={styles.controlLabel}>Faltantes</Text>
          <Text style={styles.controlValue}>{report.missingProductCount}</Text>
        </View>
        <View style={styles.controlItem}>
          <Text style={styles.controlLabel}>Fotos</Text>
          <Text style={styles.controlValue}>{Math.round(report.photoCoverageRate * 100)}%</Text>
        </View>
      </View>

      {topPreparer || topProduct ? (
        <View style={styles.diagnosticsList}>
          {topPreparer ? (
            <View style={styles.diagnosticsLine}>
              <View style={styles.diagnosticsCopy}>
                <Text style={styles.diagnosticsEntity}>Preparador con errores</Text>
                <Text style={styles.diagnosticsError}>
                  {topPreparer.label}: {topPreparer.errorCount} error(es) / {topPreparer.preparedCount} preparado(s)
                </Text>
              </View>
            </View>
          ) : null}
          {topProduct ? (
            <View style={styles.diagnosticsLine}>
              <View style={styles.diagnosticsCopy}>
                <Text style={styles.diagnosticsEntity}>Producto con mas errores</Text>
                <Text style={styles.diagnosticsError}>
                  {topProduct.label}: {topProduct.errorCount} error(es)
                </Text>
              </View>
            </View>
          ) : null}
        </View>
      ) : (
        <Text style={styles.backupPanelText}>Aun no hay checklists ni errores de preparacion medidos.</Text>
      )}
    </View>
  );
}

function AdvancedOrderQualityPanel({ report }: { report: AdvancedOrderQualityReport }) {
  const topCause = report.causeRanking[0];
  const topResponsible = report.responsibleRanking[0];

  return (
    <View style={styles.paymentFilterPanel} testID="admin-order-quality-control">
      <View style={styles.productSortHeader}>
        <AlertTriangle color={report.summary.highSeverityCount > 0 ? '#b42318' : '#0f766e'} size={18} strokeWidth={2.5} />
        <Text style={styles.productSortTitle}>Control avanzado de calidad</Text>
      </View>

      <View style={styles.controlGrid}>
        <View style={styles.controlItem}>
          <Text style={styles.controlLabel}>Incidencias</Text>
          <Text style={styles.controlValue}>{report.summary.issueCount}</Text>
        </View>
        <View style={styles.controlItem}>
          <Text style={styles.controlLabel}>Pre-despacho</Text>
          <Text style={styles.controlValue}>{report.summary.preDispatchIssueCount}</Text>
        </View>
        <View style={styles.controlItem}>
          <Text style={styles.controlLabel}>Post-despacho</Text>
          <Text style={styles.controlValue}>{report.summary.postDispatchIssueCount}</Text>
        </View>
        <View style={styles.controlItem}>
          <Text style={styles.controlLabel}>Pagos</Text>
          <Text style={styles.controlValue}>{report.summary.paymentProofIssueCount}</Text>
        </View>
        <View style={styles.controlItem}>
          <Text style={styles.controlLabel}>Costo error</Text>
          <Text style={styles.controlValue}>{formatCurrency(report.summary.estimatedCostImpact)}</Text>
        </View>
        <View style={styles.controlItem}>
          <Text style={styles.controlLabel}>Altas</Text>
          <Text style={styles.controlValue}>{report.summary.highSeverityCount}</Text>
        </View>
      </View>

      {report.issues.length > 0 ? (
        <View style={styles.diagnosticsList}>
          {report.issues.slice(0, 6).map((issue) => (
            <View key={issue.id} style={styles.reportLine}>
              <View style={styles.reportCopy}>
                <Text numberOfLines={1} style={styles.reportName}>{issue.orderId} · {issue.customerName}</Text>
                <Text style={styles.reportMeta}>
                  {issue.stage.replace(/_/g, ' ')} · {issue.issueType.replace(/_/g, ' ')} · {issue.responsible}
                </Text>
                <Text style={styles.reportMeta}>{issue.detail}</Text>
                <Text style={styles.reportMeta}>{issue.preventiveAction}</Text>
              </View>
              <Text style={issue.severity === 'high' ? styles.reportWarning : styles.reportRevenue}>
                {formatCurrency(issue.costImpact)}
              </Text>
            </View>
          ))}
        </View>
      ) : (
        <Text style={styles.backupPanelText}>No hay incidencias de calidad detectadas.</Text>
      )}

      {topCause || topResponsible ? (
        <View style={styles.alertRunbook}>
          {topCause ? (
            <Text style={styles.alertRunbookStep}>
              Causa principal: {topCause.label} con {topCause.count} incidencia(s). {topCause.preventiveAction}
            </Text>
          ) : null}
          {topResponsible ? (
            <Text style={styles.alertRunbookStep}>
              Responsable con mas incidencias: {topResponsible.label} ({topResponsible.count}).
            </Text>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

function PreparationWorkflowPanel({
  report,
  setOrderFilter,
  setOrderSearchTerm,
}: {
  report: PickPackDispatchReport;
  setOrderFilter: Dispatch<SetStateAction<OrderFilter>>;
  setOrderSearchTerm: Dispatch<SetStateAction<string>>;
}) {
  const actionQueue = [
    ...report.queues.blocked,
    ...report.queues.pick,
    ...report.queues.pack,
    ...report.queues.dispatch,
  ].slice(0, 6);
  const openOrder = (orderId: string) => {
    setOrderFilter('all');
    setOrderSearchTerm(orderId);
  };

  return (
    <View style={styles.paymentFilterPanel}>
      <View style={styles.productSortHeader}>
        <PackageCheck color="#0f172a" size={18} strokeWidth={2.5} />
        <Text style={styles.productSortTitle}>Pick, pack y despacho</Text>
      </View>
      <View style={styles.controlGrid}>
        <View style={styles.controlItem}>
          <Text style={styles.controlLabel}>Pick</Text>
          <Text style={styles.controlValue}>{report.summary.pickCount}</Text>
        </View>
        <View style={styles.controlItem}>
          <Text style={styles.controlLabel}>Pack</Text>
          <Text style={styles.controlValue}>{report.summary.packCount}</Text>
        </View>
        <View style={styles.controlItem}>
          <Text style={styles.controlLabel}>Despacho</Text>
          <Text style={styles.controlValue}>{report.summary.dispatchCount}</Text>
        </View>
        <View style={styles.controlItem}>
          <Text style={styles.controlLabel}>Bloqueados</Text>
          <Text style={styles.controlValue}>{report.summary.blockedCount}</Text>
        </View>
        <View style={styles.controlItem}>
          <Text style={styles.controlLabel}>Vencidos</Text>
          <Text style={styles.controlValue}>{report.summary.overdueCount}</Text>
        </View>
        <View style={styles.controlItem}>
          <Text style={styles.controlLabel}>Entrega foto</Text>
          <Text style={styles.controlValue}>{report.summary.deliveryEvidenceCount}</Text>
        </View>
      </View>

      {actionQueue.length > 0 ? (
        <View style={styles.diagnosticsList}>
          {actionQueue.map((line) => (
            <View key={`prep-queue-${line.orderId}`} style={styles.reportLine}>
              <View style={styles.reportCopy}>
                <Text numberOfLines={1} style={styles.reportName}>{line.orderId} - {line.customerName}</Text>
                <Text style={styles.reportMeta}>
                  {line.stageLabel} · {line.responsible} · {line.itemCount} item(s) / {line.unitCount} und.
                </Text>
                <Text style={styles.reportMeta}>
                  vence {line.minutesToDue < 0 ? `hace ${Math.abs(line.minutesToDue)} min` : `en ${line.minutesToDue} min`} · faltan {line.missingQuantity} · sustituciones {line.substitutionCount}
                </Text>
                <Text style={styles.reportMeta}>
                  prep {line.hasPreparationEvidence ? 'con foto' : 'sin foto'} · entrega {line.hasDeliveryEvidence ? 'con evidencia' : 'sin evidencia'}
                </Text>
                {line.blocker ? <Text style={styles.reportMeta}>{line.blocker}</Text> : null}
              </View>
              <Pressable style={styles.backupRecordButton} onPress={() => openOrder(line.orderId)}>
                <Text style={styles.backupRecordButtonText}>{line.actionLabel}</Text>
              </Pressable>
            </View>
          ))}
        </View>
      ) : (
        <Text style={styles.backupPanelText}>No hay pedidos pendientes de pick, pack o despacho.</Text>
      )}

      {report.summary.missingQuantity > 0 || report.summary.substitutionCount > 0 ? (
        <View style={styles.alertRunbook}>
          <Text style={styles.alertRunbookStep}>
            Control de excepciones: {report.summary.missingQuantity} faltante(s) y {report.summary.substitutionCount} sustitucion(es) requieren revision del responsable.
          </Text>
        </View>
      ) : null}
    </View>
  );
}

export type OrdersModuleProps = {
  adminRole: AdminRole;
  advanceReturnRefundWorkflow: (claimId: string, action: ReturnRefundWorkflowAction) => Promise<void>;
  assignOrderCourier: (orderId: string, courierEmail?: string) => void;
  cashCloseStats: CashCloseStats;
  changeOrderClaimStatus: (claimId: string, status: OrderClaimStatus) => Promise<void>;
  contactOrderCustomer: (order: AdminOrder) => void;
  courierFilter: string;
  courierMembers: AdminTeamMember[];
  dashboardStats: DashboardStats;
  delayedOrders: AdminOrder[];
  filteredOrders: AdminOrder[];
  loadAdminOrderCourierHistory: () => Promise<AdminOrderCourierHistoryEvent[]>;
  loadOrderClaims: () => Promise<OrderClaim[]>;
  loadAdminOrderPaymentHistory: () => Promise<AdminOrderPaymentHistoryEvent[]>;
  loadAdminOrders: () => Promise<AdminOrder[]>;
  loadAdminOrderStatusHistory: () => Promise<AdminOrderStatusHistoryEvent[]>;
  markOrderOnTheWay: (orderId: string) => Promise<void>;
  loadOrderPreparations: () => Promise<OrderPreparationRecord[]>;
  orderAuditEventsByOrderId: Record<string, AuditEvent[]>;
  orderCourierHistoryByOrderId: Record<string, AdminOrderCourierHistoryEvent[]>;
  orderDateFilter: OrderDateFilter;
  orderFilter: OrderFilter;
  orderLifecycle: OrderLifecycle;
  orderPaymentHistoryByOrderId: Record<string, AdminOrderPaymentHistoryEvent[]>;
  orderClaimSummary: OrderClaimSummary;
  orderClaims: OrderClaim[];
  orderClaimsByOrderId: Record<string, OrderClaim[]>;
  orderPreparationByOrderId: Record<string, OrderPreparationRecord>;
  orders: AdminOrder[];
  orderSearchTerm: string;
  orderStatusFilterItems: Array<FilterChipRowItem<OrderFilter>>;
  orderStatusHistoryByOrderId: Record<string, AdminOrderStatusHistoryEvent[]>;
  orderStockMovementsByOrderId: Record<string, StockMovement[]>;
  paginatedOrders: PaginationResult<AdminOrder>;
  paymentFilter: PaymentFilter;
  paymentMethods: PaymentMethod[];
  paymentReconciliationReport: PaymentReconciliationReport;
  pickPackDispatchReport: PickPackDispatchReport;
  advancedOrderQualityReport: AdvancedOrderQualityReport;
  preparationQualityReport: PreparationQualityReport;
  returnsRefundsReport: ReturnsRefundsReport;
  recordDeliveryIssue: (orderId: string, reason: string) => Promise<void>;
  registerOrderClaim: (orderId: string, input: Omit<CreateOrderClaimInput, 'createdBy' | 'orderId'>) => Promise<void>;
  saveOrderPreparationChecklist: (request: {
    checklist: OrderPreparationChecklist;
    deliveryEvidenceUri?: string;
    orderId: string;
    photoUri?: string;
  }) => Promise<void>;
  setCourierFilter: Dispatch<SetStateAction<string>>;
  setIsLoading: Dispatch<SetStateAction<boolean>>;
  setOrderClaims: Dispatch<SetStateAction<OrderClaim[]>>;
  setOrderPreparations: Dispatch<SetStateAction<OrderPreparationRecord[]>>;
  setOrderCourierHistory: Dispatch<SetStateAction<AdminOrderCourierHistoryEvent[]>>;
  setOrderDateFilter: Dispatch<SetStateAction<OrderDateFilter>>;
  setOrderEta: (orderId: string, minutes: number | null) => void;
  setOrderFilter: Dispatch<SetStateAction<OrderFilter>>;
  setOrderPage: Dispatch<SetStateAction<number>>;
  setOrderPaymentHistory: Dispatch<SetStateAction<AdminOrderPaymentHistoryEvent[]>>;
  setOrders: Dispatch<SetStateAction<AdminOrder[]>>;
  setOrderSearchTerm: Dispatch<SetStateAction<string>>;
  setOrderStatusHistory: Dispatch<SetStateAction<AdminOrderStatusHistoryEvent[]>>;
  setPaymentFilter: Dispatch<SetStateAction<PaymentFilter>>;
  statusCounts: StatusCounts;
  support360Report: Support360Report;
  supportCenterReport: SupportCenterReport;
  updateOrderInternalNote: (orderId: string, note: string) => void;
  updateOrderPaymentStatus: (orderId: string, status: PaymentStatus, note?: string) => void;
  updateOrderStatus: OrderStatusChange;
};

export function OrdersModule(props: OrdersModuleProps) {
  const {
    adminRole,
    advanceReturnRefundWorkflow,
    assignOrderCourier,
    cashCloseStats,
    changeOrderClaimStatus,
    contactOrderCustomer,
    courierFilter,
    courierMembers,
    dashboardStats,
    delayedOrders,
    filteredOrders,
    loadAdminOrderCourierHistory,
    loadOrderClaims,
    loadAdminOrderPaymentHistory,
    loadAdminOrders,
    loadAdminOrderStatusHistory,
    loadOrderPreparations,
    markOrderOnTheWay,
    orderAuditEventsByOrderId,
    orderCourierHistoryByOrderId,
    orderDateFilter,
    orderFilter,
    orderLifecycle,
    orderPaymentHistoryByOrderId,
    orderClaimSummary,
    orderClaims,
    orderClaimsByOrderId,
    orderPreparationByOrderId,
    orders,
    orderSearchTerm,
    orderStatusFilterItems,
    orderStatusHistoryByOrderId,
    orderStockMovementsByOrderId,
    paginatedOrders,
    paymentFilter,
    paymentMethods,
    paymentReconciliationReport,
    pickPackDispatchReport,
    advancedOrderQualityReport,
    preparationQualityReport,
    returnsRefundsReport,
    recordDeliveryIssue,
    registerOrderClaim,
    saveOrderPreparationChecklist,
    setCourierFilter,
    setIsLoading,
    setOrderClaims,
    setOrderPreparations,
    setOrderCourierHistory,
    setOrderDateFilter,
    setOrderEta,
    setOrderFilter,
    setOrderPage,
    setOrderPaymentHistory,
    setOrders,
    setOrderSearchTerm,
    setOrderStatusHistory,
    setPaymentFilter,
    statusCounts,
    support360Report,
    supportCenterReport,
    updateOrderInternalNote,
    updateOrderPaymentStatus,
    updateOrderStatus,
  } = props;
  const latestPaymentDay = paymentReconciliationReport.dailySummaries[0];
  const topPaymentIssues = paymentReconciliationReport.issues.slice(0, 3);
  const returnRefundLinesByOrderId = useMemo(
    () =>
      returnsRefundsReport.lines.reduce<Record<string, ReturnsRefundsReport['lines']>>((groups, line) => {
        groups[line.orderId] = [...(groups[line.orderId] ?? []), line];
        return groups;
      }, {}),
    [returnsRefundsReport.lines],
  );

  return (
    <FlatList
      contentContainerStyle={styles.scrollContent}
      data={filteredOrders.length > 0 ? paginatedOrders.items : []}
      initialNumToRender={6}
      ItemSeparatorComponent={AdminListSeparator}
      keyExtractor={(order) => order.id}
      ListEmptyComponent={(
        <EmptyAdminState title="Sin pedidos" text="No hay pedidos dentro del estado o busqueda seleccionada." />
      )}
      ListFooterComponent={(
        <PaginationControls
          label="pedidos"
          page={paginatedOrders.currentPage}
          pageCount={paginatedOrders.pageCount}
          rangeEnd={paginatedOrders.endIndex}
          rangeStart={paginatedOrders.startIndex}
          totalCount={paginatedOrders.totalCount}
          onNext={() => setOrderPage((current) => current + 1)}
          onPrevious={() => setOrderPage((current) => current - 1)}
        />
      )}
      ListHeaderComponent={(
        <>
          <SectionHeader
            title="Pedidos"
            caption="Gestiona estados y entregas"
            containerStyle={styles.sectionHeader}
            titleStyle={styles.sectionTitle}
            captionStyle={styles.sectionCaption}
            action={(
              <Pressable
                style={styles.refreshButton}
                onPress={async () => {
                  setIsLoading(true);
                  const [
                    nextOrders,
                    nextOrderStatusHistory,
                    nextOrderCourierHistory,
                    nextOrderPaymentHistory,
                    nextOrderClaims,
                    nextOrderPreparations,
                  ] = await Promise.all([
                    loadAdminOrders(),
                    loadAdminOrderStatusHistory(),
                    loadAdminOrderCourierHistory(),
                    loadAdminOrderPaymentHistory(),
                    loadOrderClaims(),
                    loadOrderPreparations(),
                  ]);
                  setOrders(nextOrders);
                  setOrderStatusHistory(nextOrderStatusHistory);
                  setOrderCourierHistory(nextOrderCourierHistory);
                  setOrderPaymentHistory(nextOrderPaymentHistory);
                  setOrderClaims(nextOrderClaims);
                  setOrderPreparations(nextOrderPreparations);
                  setIsLoading(false);
                }}
              >
                <RefreshCw color="#0f172a" size={18} />
              </Pressable>
            )}
          />

          <SearchBar
            placeholder="Buscar pedido, cliente o telefono"
            value={orderSearchTerm}
            containerStyle={styles.searchBox}
            inputStyle={styles.searchInput}
            onChangeText={setOrderSearchTerm}
          />

          <OrderCommandPanel
            activeCount={dashboardStats.activeOrders}
            delayedCount={delayedOrders.length}
            filteredCount={filteredOrders.length}
            pendingCashTotal={cashCloseStats.pendingCashTotal}
            readyCount={statusCounts.ready}
            onShowActive={() => setOrderFilter('active')}
            onShowDelayed={() => setOrderFilter('delayed')}
            onShowReady={() => setOrderFilter('ready')}
          />

          <CourierDispatchPanel
            adminRole={adminRole}
            allOrders={orders}
            courierMembers={courierMembers}
            orderStatusHistoryByOrderId={orderStatusHistoryByOrderId}
            onAssignCourier={assignOrderCourier}
            onChangeStatus={updateOrderStatus}
            onContactCustomer={contactOrderCustomer}
            onMarkOnTheWay={markOrderOnTheWay}
            onRecordDeliveryIssue={recordDeliveryIssue}
            onShowReady={() => {
              setCourierFilter('all');
              setOrderDateFilter('all');
              setOrderFilter('ready');
              setPaymentFilter('all');
            }}
          />

          <PaymentReviewQueuePanel
            orders={orders}
            report={paymentReconciliationReport}
            setOrderDateFilter={setOrderDateFilter}
            setOrderFilter={setOrderFilter}
            setOrderSearchTerm={setOrderSearchTerm}
            setPaymentFilter={setPaymentFilter}
          />

          <PreparationQualityPanel report={preparationQualityReport} />

          <AdvancedOrderQualityPanel report={advancedOrderQualityReport} />

          <PreparationWorkflowPanel
            report={pickPackDispatchReport}
            setOrderFilter={setOrderFilter}
            setOrderSearchTerm={setOrderSearchTerm}
          />

          <ReturnsRefundsPanel
            onAdvanceWorkflow={advanceReturnRefundWorkflow}
            report={returnsRefundsReport}
            setOrderDateFilter={setOrderDateFilter}
            setOrderFilter={setOrderFilter}
            setOrderSearchTerm={setOrderSearchTerm}
            setPaymentFilter={setPaymentFilter}
          />

          <OrderClaimsQueuePanel
            claims={orderClaims}
            orders={orders}
            summary={orderClaimSummary}
            setOrderDateFilter={setOrderDateFilter}
            setOrderFilter={setOrderFilter}
            setOrderSearchTerm={setOrderSearchTerm}
            setPaymentFilter={setPaymentFilter}
          />

          <Support360Panel
            report={support360Report}
            searchTerm={orderSearchTerm}
            setOrderDateFilter={setOrderDateFilter}
            setOrderFilter={setOrderFilter}
            setOrderSearchTerm={setOrderSearchTerm}
            setPaymentFilter={setPaymentFilter}
          />

          <SupportCenterPanel
            report={supportCenterReport}
            setOrderDateFilter={setOrderDateFilter}
            setOrderFilter={setOrderFilter}
            setOrderSearchTerm={setOrderSearchTerm}
            setPaymentFilter={setPaymentFilter}
          />

          <View style={styles.paymentFilterPanel}>
            <View style={styles.productSortHeader}>
              <AlertTriangle color={paymentReconciliationReport.issueCount > 0 ? '#b42318' : '#0f766e'} size={18} strokeWidth={2.5} />
              <Text style={styles.productSortTitle}>Conciliacion Yape/Plin</Text>
            </View>
            <View style={styles.controlGrid}>
              <View style={styles.controlItem}>
                <Text style={styles.controlLabel}>Alertas</Text>
                <Text style={styles.controlValue}>{paymentReconciliationReport.issueCount}</Text>
              </View>
              <View style={styles.controlItem}>
                <Text style={styles.controlLabel}>En revision</Text>
                <Text style={styles.controlValue}>{paymentReconciliationReport.needsReviewCount}</Text>
              </View>
              <View style={styles.controlItem}>
                <Text style={styles.controlLabel}>Pendiente digital</Text>
                <Text style={styles.controlValue}>{formatCurrency(paymentReconciliationReport.pendingDigitalAmount)}</Text>
              </View>
              <View style={styles.controlItem}>
                <Text style={styles.controlLabel}>Duplicados</Text>
                <Text style={styles.controlValue}>
                  {paymentReconciliationReport.duplicateOperationCount + paymentReconciliationReport.duplicateProofCount}
                </Text>
              </View>
            </View>
            {latestPaymentDay ? (
              <Text style={styles.backupPanelText}>
                {latestPaymentDay.day}: Yape {latestPaymentDay.methods.Yape.unconciledCount} sin conciliar, Plin {latestPaymentDay.methods.Plin.unconciledCount} sin conciliar.
              </Text>
            ) : null}
            {topPaymentIssues.length > 0 ? (
              <View style={styles.diagnosticsList}>
                {topPaymentIssues.map((issue) => (
                  <View key={issue.id} style={styles.diagnosticsLine}>
                    <View style={styles.diagnosticsCopy}>
                      <Text style={styles.diagnosticsEntity}>{issue.orderId} - {issue.title}</Text>
                      <Text style={styles.diagnosticsError}>{issue.detail}</Text>
                    </View>
                    <Pressable
                      style={styles.backupRecordButton}
                      onPress={() => {
                        setOrderFilter('all');
                        setPaymentFilter(issue.method);
                        setOrderSearchTerm(issue.orderId);
                      }}
                    >
                      <Text style={styles.backupRecordButtonText}>Ver</Text>
                    </Pressable>
                  </View>
                ))}
              </View>
            ) : (
              <Text style={styles.backupPanelText}>Sin duplicados ni pagos digitales atrasados en la cola actual.</Text>
            )}
          </View>

          <OrderStatusFilters
            items={orderStatusFilterItems}
            selectedFilter={orderFilter}
            contentContainerStyle={styles.filterRow}
            onSelect={setOrderFilter}
          />

          <View style={styles.paymentFilterPanel}>
            <View style={styles.productSortHeader}>
              <CreditCard color="#0f172a" size={18} strokeWidth={2.5} />
              <Text style={styles.productSortTitle}>Metodo de pago</Text>
            </View>
            <FilterChipRow<PaymentFilter>
              contentContainerStyle={styles.productSortRow}
              items={[
                { label: 'Todos', value: 'all' },
                ...paymentMethods.map((method) => ({ label: method, value: method })),
              ]}
              selectedValue={paymentFilter}
              onSelect={setPaymentFilter}
            />
          </View>

          <OrderExtraFiltersPanel
            courierFilter={courierFilter}
            couriers={courierMembers}
            dateFilter={orderDateFilter}
            onSelectCourier={setCourierFilter}
            onSelectDate={setOrderDateFilter}
          />

          <OrderKanbanPanel
            onChangeStatus={updateOrderStatus}
            canChangeStatus={(currentStatus, nextStatus) =>
              canRoleChangeOrderStatus(adminRole, currentStatus, nextStatus)
            }
            onContactCustomer={contactOrderCustomer}
            orders={orderLifecycle.activeOrders}
            onSelectStatus={(status) => {
              setPaymentFilter('all');
              setOrderFilter(status);
            }}
          />

          <SectionHeader
            title="Lista detallada"
            caption={`${filteredOrders.length} pedidos segun filtros`}
            containerStyle={styles.sectionHeader}
            titleStyle={styles.sectionTitle}
            captionStyle={styles.sectionCaption}
          />
        </>
      )}
      maxToRenderPerBatch={6}
      renderItem={({ item: order }) => (
        <OrderCard
          auditEvents={orderAuditEventsByOrderId[order.id] ?? []}
          couriers={courierMembers}
          courierHistory={orderCourierHistoryByOrderId[order.id] ?? []}
          order={order}
          claims={orderClaimsByOrderId[order.id] ?? []}
          preparation={orderPreparationByOrderId[order.id]}
          paymentReconciliationIssues={paymentReconciliationReport.issuesByOrderId[order.id] ?? []}
          paymentHistory={orderPaymentHistoryByOrderId[order.id] ?? []}
          returnsRefundLines={returnRefundLinesByOrderId[order.id] ?? []}
          statusHistory={orderStatusHistoryByOrderId[order.id] ?? []}
          stockMovements={orderStockMovementsByOrderId[order.id] ?? []}
          onAssignCourier={assignOrderCourier}
          onChangeClaimStatus={changeOrderClaimStatus}
          onChangeStatus={updateOrderStatus}
          canChangeStatus={(currentStatus, nextStatus) =>
            canRoleChangeOrderStatus(adminRole, currentStatus, nextStatus)
          }
          onChangeNote={updateOrderInternalNote}
          onChangePaymentStatus={canRolePerform(adminRole, 'orders.payment.write') ? updateOrderPaymentStatus : undefined}
          onContactCustomer={contactOrderCustomer}
          onCreateClaim={registerOrderClaim}
          onSavePreparation={saveOrderPreparationChecklist}
          onSetEta={setOrderEta}
        />
      )}
      showsVerticalScrollIndicator={false}
      updateCellsBatchingPeriod={50}
      windowSize={5}
    />
  );
}
