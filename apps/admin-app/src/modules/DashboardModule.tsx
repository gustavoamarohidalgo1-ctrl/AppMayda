import { useState, type Dispatch, type SetStateAction } from 'react';
import { Alert, Linking, Pressable, ScrollView, Text, View } from 'react-native';
import {
  AlertTriangle,
  BadgeCheck,
  BarChart3,
  Clock3,
  CreditCard,
  DollarSign,
  LayoutDashboard,
  Package,
  Search,
  TrendingUp,
  Truck,
} from 'lucide-react-native';

import {
  AdminMetricGrid,
  BUSINESS_NAME,
  canRoleChangeOrderStatus,
  formatCurrency,
  getLatestOperationalAlertAcknowledgement,
  isOperationalAlertClosed,
  normalizeAdminSearchText,
  SearchBar,
} from '@appmayda/shared/admin';
import { SectionHeader } from '@appmayda/shared/components/ui';
import { OutboxConflictPanel, SyncCenterPanel } from '@appmayda/shared/sync';
import { AuditTrailPanel } from '../components/AuditTrailPanel';
import { ControlItem } from '../components/common/AdminCommon';
import {
  BusinessPulsePanel,
  OperationalAlertActionModal,
  type OperationalAlertActionRequest,
  OperationalAlertHistoryPanel,
  OperationalAlertsPanel,
  OperationalHealthPanel,
  OperationalHealthRunsPanel,
  OperationalIncidentCenterPanel,
  OperationalNotificationsPanel,
  OperationalQueuePanel,
  PaymentSummaryPanel,
  PrivacyRetentionPanel,
  PriorityFocusPanel,
  QuickActionsPanel,
  TopProductsPanel,
} from '../components/dashboard';
import { LowStockPanel, RestockPurchaseListPanel, StockMovementsPanel } from '../components/inventory';
import { OrderCard, OrderStatusPanel } from '../components/orders';
import { RealtimeStatusPanel, SyncDiagnosticsPanel } from '../components/sync/SyncPanels';
import { CashClosePanel } from './CashModule';
import type {
  DashboardStats,
  OrderDateFilter,
  OperationalAlert,
  OrderFilter,
  PaymentFilter,
  PaymentSummary,
  ProductFilter,
  RealtimeStatus,
} from '../types/admin';
import type { AdminOrder } from '@appmayda/shared/admin';
import type { AdminRole } from '@appmayda/shared/admin';
import type { AuditEvent } from '@appmayda/shared/admin';
import type { CashClosure, CashShift } from '@appmayda/shared/admin';
import type { StockMovement } from '@appmayda/shared/admin';
import type {
  OperationalAlertAcknowledgement,
  OperationalAlertAcknowledgementStatus,
  OperationalAlertHistoryItem,
  OperationalIncident,
  OperationalIncidentCenter,
  OperationalHealthRun,
  OperationalHealthSummary,
  OperationalNotification,
  PrivacyRetentionCleanupSummary,
  PrivacyRetentionPolicy,
  Product,
  OrderStatus,
  PaymentMethod,
  PaymentReconciliationIssue,
  PaymentReconciliationReport,
  OperatingExpense,
  OperatingExpenseDraft,
  AccountingMonthlyReport,
  SaveOperationalAlertAcknowledgementInput,
} from '@appmayda/shared/admin';
import {
  BUSINESS_SUPPORT_EMAIL,
  BUSINESS_WHATSAPP,
  createOperationalNotificationEmailUrl,
  createOperationalNotificationWhatsappUrl,
} from '@appmayda/shared/admin';
import type { AdminTab } from '@appmayda/shared/admin';
import type { OutboxConflictResolution, OutboxEntry } from '@appmayda/shared/sync';
import type { SyncDiagnostics } from '@appmayda/shared/sync';
import type { SyncEvent } from '@appmayda/shared/sync';
import { styles } from '../styles/adminStyles';

type StatusCounts = Record<OrderStatus, number>;
type CashCloseStats = {
  byPayment: Array<{ method: PaymentMethod; total: number }>;
  cancelledCount: number;
  expenseTotal: number;
  netExpectedTotal: number;
  paidTotal: number;
  pendingCashCount: number;
  pendingCashTotal: number;
  totalOrders: number;
  totalSales: number;
};
type OrderStatusChange = (orderId: string, status: OrderStatus) => Promise<void>;

const createDashboardAlertKey = (alert: OperationalAlert) =>
  `${alert.id}:${alert.tone}:${alert.meta}`;
const dashboardDigitalPaymentMethods: PaymentMethod[] = ['Yape', 'Plin'];
const dashboardDuplicatePaymentIssueTypes = new Set<PaymentReconciliationIssue['type']>([
  'duplicate_operation_number',
  'duplicate_payment_proof',
]);
const dashboardPendingProofIssueTypes = new Set<PaymentReconciliationIssue['type']>([
  'missing_payment_evidence',
  'pending_submitted_payment',
]);

const isReviewableDigitalOrder = (order: AdminOrder) =>
  dashboardDigitalPaymentMethods.includes(order.paymentMethod) &&
  !['cancelled', 'delivered'].includes(order.status) &&
  ['pending', 'review_required'].includes(order.paymentStatus);

const buildDashboardOrderSearchText = (order: AdminOrder) =>
  normalizeAdminSearchText([
    order.id,
    order.customerName,
    order.customerPhone,
    order.customerPhone.replace(/\D/g, ''),
    order.customerAddress,
    order.paymentMethod,
    order.paymentOperationNumber ?? '',
    order.paymentProofImageUrl ?? '',
    order.status,
    order.paymentStatus,
    order.items.map((item) => item.productName).join(' '),
  ].join(' '));

const buildDashboardProductSearchText = (product: Product) =>
  normalizeAdminSearchText([
    product.id,
    product.name,
    product.description,
    product.categoryId,
    product.tag ?? '',
    product.unit,
  ].join(' '));

const buildPaymentIssueSearchText = (issue: PaymentReconciliationIssue) =>
  normalizeAdminSearchText([
    issue.orderId,
    issue.method,
    issue.title,
    issue.detail,
    issue.type,
    issue.relatedOrderIds.join(' '),
  ].join(' '));

export type DashboardModuleProps = {
  adminRole: AdminRole;
  auditEvents: AuditEvent[];
  activeCashShift?: CashShift;
  accountingMonthlyReport: AccountingMonthlyReport;
  canManageCash: boolean;
  cashCloseNote: string;
  cashCloseStats: CashCloseStats;
  cashClosurePreview: CashClosure;
  cashClosures: CashClosure[];
  cashCountDraft: Record<PaymentMethod, string>;
  cashDifferenceReason: string;
  expenseDraft: OperatingExpenseDraft;
  expensesToday: OperatingExpense[];
  cashShiftOpeningNote: string;
  cashShifts: CashShift[];
  closeCashDay: () => void;
  contactOrderCustomer: (order: AdminOrder) => void;
  dashboardStats: DashboardStats;
  delayedOrders: AdminOrder[];
  exportCashClosuresCsv: () => void;
  exportAccountingCsv: () => void;
  exportSyncDiagnostics: () => void;
  handleOutboxConflictResolution: (entry: OutboxEntry, resolution: OutboxConflictResolution) => void;
  isClosingCash: boolean;
  isSavingExpense: boolean;
  isOpeningCashShift: boolean;
  isRefreshingOperationalHealth: boolean;
  isRunningPrivacyRetention: boolean;
  isRetryingSync: boolean;
  criticalStockProducts: Product[];
  lowStockProducts: Product[];
  stockRiskProducts: Product[];
  openOperationalAlert: (alert: OperationalAlert) => void;
  openProductModal: (product?: Product) => void;
  operationalAlerts: OperationalAlert[];
  operationalHealthSummary: OperationalHealthSummary;
  operationalIncidentCenter: OperationalIncidentCenter;
  operationalNotifications: OperationalNotification[];
  operationalAlertAcknowledgements: OperationalAlertAcknowledgement[];
  operationalAlertHistory: OperationalAlertHistoryItem[];
  operationalHealthRuns: OperationalHealthRun[];
  operationalQueue: AdminOrder[];
  orders: AdminOrder[];
  outboxEntries: OutboxEntry[];
  paymentReconciliationReport: PaymentReconciliationReport;
  paymentSummary: PaymentSummary[];
  products: Product[];
  realtimeStatus: RealtimeStatus;
  resolvingOutboxId: string | null;
  privacyRetentionPolicy: PrivacyRetentionPolicy;
  privacyRetentionSummary: PrivacyRetentionCleanupSummary | null;
  openCashShift: () => void;
  onRefreshOperationalHealth: () => void;
  onSaveOperationalAlertStatus: (input: SaveOperationalAlertAcknowledgementInput) => Promise<boolean>;
  onSendExternalNotification: (notification: OperationalNotification) => void;
  retryQueuedOrdersNow: () => void;
  runPrivacyRetentionCleanupNow: () => void;
  setActiveTab: Dispatch<SetStateAction<AdminTab>>;
  setCashCloseNote: Dispatch<SetStateAction<string>>;
  setCashCountDraft: Dispatch<SetStateAction<Record<PaymentMethod, string>>>;
  setCashDifferenceReason: Dispatch<SetStateAction<string>>;
  setExpenseDraft: <Field extends keyof OperatingExpenseDraft>(field: Field, value: OperatingExpenseDraft[Field]) => void;
  setCashShiftOpeningNote: Dispatch<SetStateAction<string>>;
  saveExpenseDraft: () => void;
  setCourierFilter: Dispatch<SetStateAction<string>>;
  setOrderDateFilter: Dispatch<SetStateAction<OrderDateFilter>>;
  setOrderFilter: Dispatch<SetStateAction<OrderFilter>>;
  setOrderSearchTerm: Dispatch<SetStateAction<string>>;
  setPaymentFilter: Dispatch<SetStateAction<PaymentFilter>>;
  setProductFilter: Dispatch<SetStateAction<ProductFilter>>;
  setProductSearchTerm: Dispatch<SetStateAction<string>>;
  setSelectedCategoryId: Dispatch<SetStateAction<string>>;
  sendingExternalAlertId: string | null;
  sortedOrders: AdminOrder[];
  statusCounts: StatusCounts;
  stockMovements: StockMovement[];
  syncDiagnostics: SyncDiagnostics;
  syncEvents: SyncEvent[];
  topProducts: Product[];
  updateOrderStatus: OrderStatusChange;
};

export function DashboardModule(props: DashboardModuleProps) {
  const {
    adminRole,
    auditEvents,
    activeCashShift,
    accountingMonthlyReport,
    canManageCash,
    cashCloseNote,
    cashCloseStats,
    cashClosurePreview,
    cashClosures,
    cashCountDraft,
    cashDifferenceReason,
    expenseDraft,
    expensesToday,
    cashShiftOpeningNote,
    cashShifts,
    closeCashDay,
    contactOrderCustomer,
    dashboardStats,
    delayedOrders,
    exportAccountingCsv,
    exportCashClosuresCsv,
    exportSyncDiagnostics,
    handleOutboxConflictResolution,
    isClosingCash,
    isSavingExpense,
    isOpeningCashShift,
    isRefreshingOperationalHealth,
    isRunningPrivacyRetention,
    isRetryingSync,
    criticalStockProducts,
    stockRiskProducts,
    openOperationalAlert,
    openProductModal,
    operationalAlerts,
    operationalAlertAcknowledgements,
    operationalAlertHistory,
    operationalHealthSummary,
    operationalHealthRuns,
    operationalIncidentCenter,
    operationalNotifications,
    operationalQueue,
    orders,
    outboxEntries,
    paymentReconciliationReport,
    paymentSummary,
    products,
    realtimeStatus,
    resolvingOutboxId,
    sendingExternalAlertId,
    openCashShift,
    onRefreshOperationalHealth,
    onSaveOperationalAlertStatus,
    onSendExternalNotification,
    privacyRetentionPolicy,
    privacyRetentionSummary,
    retryQueuedOrdersNow,
    runPrivacyRetentionCleanupNow,
    setActiveTab,
    setCashCloseNote,
    setCashCountDraft,
    setCashDifferenceReason,
    setExpenseDraft,
    setCashShiftOpeningNote,
    saveExpenseDraft,
    setCourierFilter,
    setOrderDateFilter,
    setOrderFilter,
    setOrderSearchTerm,
    setPaymentFilter,
    setProductFilter,
    setProductSearchTerm,
    setSelectedCategoryId,
    sortedOrders,
    statusCounts,
    stockMovements,
    syncDiagnostics,
    syncEvents,
    topProducts,
    updateOrderStatus,
  } = props;
  const [alertActionRequest, setAlertActionRequest] = useState<OperationalAlertActionRequest | null>(null);
  const [alertActionNote, setAlertActionNote] = useState('');
  const [isSavingAlertAction, setIsSavingAlertAction] = useState(false);
  const [adminGlobalSearchTerm, setAdminGlobalSearchTerm] = useState('');
  const reviewableDigitalOrders = sortedOrders.filter(isReviewableDigitalOrder);
  const duplicatePaymentIssues = paymentReconciliationReport.issues.filter((issue) =>
    dashboardDuplicatePaymentIssueTypes.has(issue.type),
  );
  const pendingProofIssues = paymentReconciliationReport.issues.filter((issue) =>
    dashboardPendingProofIssueTypes.has(issue.type),
  );
  const normalizedAdminGlobalSearch = normalizeAdminSearchText(adminGlobalSearchTerm);
  const globalOrderResults = normalizedAdminGlobalSearch
    ? sortedOrders
        .filter((order) => buildDashboardOrderSearchText(order).includes(normalizedAdminGlobalSearch))
        .slice(0, 3)
    : [];
  const globalProductResults = normalizedAdminGlobalSearch
    ? products
        .filter((product) => buildDashboardProductSearchText(product).includes(normalizedAdminGlobalSearch))
        .slice(0, 3)
    : [];
  const globalPaymentIssueResults = normalizedAdminGlobalSearch
    ? paymentReconciliationReport.issues
        .filter((issue) => buildPaymentIssueSearchText(issue).includes(normalizedAdminGlobalSearch))
        .slice(0, 3)
    : [];

  const openAlertActionRequest = (request: OperationalAlertActionRequest) => {
    setAlertActionRequest(request);
    setAlertActionNote('');
  };

  const closeAlertActionRequest = () => {
    if (isSavingAlertAction) {
      return;
    }

    setAlertActionRequest(null);
    setAlertActionNote('');
  };

  const saveAlertActionRequest = async () => {
    if (!alertActionRequest || isSavingAlertAction) {
      return;
    }

    setIsSavingAlertAction(true);

    try {
      const saved = await onSaveOperationalAlertStatus({
        alertId: alertActionRequest.alertId,
        alertKey: alertActionRequest.alertKey,
        alertSource: alertActionRequest.alertSource,
        note: alertActionNote,
        status: alertActionRequest.status,
      });

      if (saved) {
        setAlertActionRequest(null);
        setAlertActionNote('');
      }
    } finally {
      setIsSavingAlertAction(false);
    }
  };

  const requestAlertStatus = ({
    alertId,
    alertKey,
    alertSource,
    status,
    title,
  }: {
    alertId: string;
    alertKey: string;
    alertSource: OperationalAlertActionRequest['alertSource'];
    status: OperationalAlertAcknowledgementStatus;
    title: string;
  }) => openAlertActionRequest({ alertId, alertKey, alertSource, status, title });
  const getDashboardAlertAcknowledgement = (alert: OperationalAlert) =>
    getLatestOperationalAlertAcknowledgement({
      acknowledgements: operationalAlertAcknowledgements,
      alertKey: createDashboardAlertKey(alert),
      alertSource: 'dashboard',
    });
  const visibleOperationalAlerts = operationalAlerts.filter((alert) =>
    !isOperationalAlertClosed(getDashboardAlertAcknowledgement(alert)),
  );
  const openIncident = (incident: OperationalIncident) => {
    if (incident.target === 'orders') {
      setOrderFilter(incident.kind === 'delayed_order' ? 'delayed' : 'all');
      setActiveTab('orders');
      return;
    }

    if (incident.target === 'products') {
      setProductFilter('low');
      setSelectedCategoryId('all');
      setActiveTab('products');
      return;
    }

    if (incident.target === 'reports') {
      setActiveTab('reports');
    }
  };

  const openNotification = (notification: OperationalNotification) => {
    if (notification.target === 'orders') {
      setCourierFilter('all');
      setOrderDateFilter('all');
      setOrderSearchTerm('');
      setPaymentFilter('all');
      setOrderFilter(
        notification.kind === 'delayed_order'
          ? 'delayed'
          : notification.kind === 'new_order'
            ? 'pending'
            : 'all',
      );
      setActiveTab('orders');
      return;
    }

    if (notification.target === 'products') {
      setProductFilter('low');
      setSelectedCategoryId('all');
      setActiveTab('products');
      return;
    }

    if (notification.target === 'backup') {
      setActiveTab('backup');
      return;
    }

    if (notification.target === 'reports') {
      setActiveTab('reports');
      return;
    }

    setActiveTab('dashboard');
  };
  const openOrdersFromDashboard = ({
    filter = 'active',
    paymentFilter = 'all',
    searchTerm = '',
  }: {
    filter?: OrderFilter;
    paymentFilter?: PaymentFilter;
    searchTerm?: string;
  } = {}) => {
    setCourierFilter('all');
    setOrderDateFilter('all');
    setPaymentFilter(paymentFilter);
    setOrderSearchTerm(searchTerm);
    setOrderFilter(filter);
    setActiveTab('orders');
  };
  const openProductsFromDashboard = ({
    filter = 'all',
    searchTerm = '',
  }: {
    filter?: ProductFilter;
    searchTerm?: string;
  } = {}) => {
    setProductFilter(filter);
    setProductSearchTerm(searchTerm);
    setSelectedCategoryId('all');
    setActiveTab('products');
  };

  const sendNotificationWhatsApp = async (notification: OperationalNotification) => {
    try {
      await Linking.openURL(createOperationalNotificationWhatsappUrl(notification, BUSINESS_WHATSAPP));
    } catch {
      Alert.alert('No se pudo abrir WhatsApp', 'Revisa la aplicacion o el numero configurado.');
    }
  };

  const sendNotificationEmail = async (notification: OperationalNotification) => {
    try {
      await Linking.openURL(createOperationalNotificationEmailUrl(notification, BUSINESS_SUPPORT_EMAIL));
    } catch {
      Alert.alert('No se pudo abrir correo', 'Revisa la aplicacion de correo configurada.');
    }
  };

  return (
    <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
      <View style={styles.heroPanel}>
        <View style={styles.heroCopy}>
          <Text style={styles.heroKicker}>Administrador</Text>
          <Text style={styles.heroTitle}>{BUSINESS_NAME}</Text>
          <Text style={styles.heroSubtitle}>Control de ventas, stock y pedidos.</Text>
          <View style={styles.heroMetricRow}>
            <View style={styles.heroMetricPill}>
              <Text style={styles.heroMetricLabel}>Hoy</Text>
              <Text style={styles.heroMetricValue}>{formatCurrency(dashboardStats.salesToday)}</Text>
            </View>
            <View style={styles.heroMetricPill}>
              <Text style={styles.heroMetricLabel}>Activos</Text>
              <Text style={styles.heroMetricValue}>{dashboardStats.activeOrders}</Text>
            </View>
            <View style={styles.heroMetricPill}>
              <Text style={styles.heroMetricLabel}>Stock bajo</Text>
              <Text style={styles.heroMetricValue}>{stockRiskProducts.length}</Text>
            </View>
          </View>
        </View>
        <View style={styles.heroIcon}>
          <LayoutDashboard color="#ffffff" size={28} strokeWidth={2.5} />
        </View>
      </View>

      <View style={styles.controlPanel}>
        <View style={styles.controlHeader}>
          <View>
            <Text style={styles.controlKicker}>Hoy</Text>
            <Text style={styles.controlTitle}>Solo lo urgente</Text>
          </View>
          <AlertTriangle color="#b42318" size={22} strokeWidth={2.4} />
        </View>

        <View style={styles.controlGrid}>
          <Pressable style={styles.controlItem} onPress={() => openOrdersFromDashboard({ filter: 'pending' })}>
            <Clock3 color="#b45309" size={18} strokeWidth={2.5} />
            <Text style={styles.controlLabel}>Pedidos nuevos</Text>
            <Text style={styles.controlValue}>{statusCounts.pending}</Text>
          </Pressable>
          <Pressable
            style={styles.controlItem}
            onPress={() => openOrdersFromDashboard({ filter: 'active' })}
          >
            <CreditCard color="#2563eb" size={18} strokeWidth={2.5} />
            <Text style={styles.controlLabel}>Pagos por revisar</Text>
            <Text style={styles.controlValue}>{reviewableDigitalOrders.length}</Text>
          </Pressable>
          <Pressable style={styles.controlItem} onPress={() => openOrdersFromDashboard({ filter: 'ready' })}>
            <Truck color="#0f766e" size={18} strokeWidth={2.5} />
            <Text style={styles.controlLabel}>Listos despacho</Text>
            <Text style={styles.controlValue}>{statusCounts.ready}</Text>
          </Pressable>
          <Pressable style={styles.controlItem} onPress={() => openProductsFromDashboard({ filter: 'low' })}>
            <Package color="#b42318" size={18} strokeWidth={2.5} />
            <Text style={styles.controlLabel}>Stock critico</Text>
            <Text style={styles.controlValue}>{criticalStockProducts.length}</Text>
          </Pressable>
          <Pressable style={styles.controlItem} onPress={() => (activeCashShift ? undefined : openCashShift())}>
            <BadgeCheck color={activeCashShift ? '#0f766e' : '#b45309'} size={18} strokeWidth={2.5} />
            <Text style={styles.controlLabel}>Caja abierta</Text>
            <Text style={styles.controlValue}>{activeCashShift ? 'Abierta' : 'Cerrada'}</Text>
          </Pressable>
        </View>
      </View>

      <View style={styles.controlPanel}>
        <View style={styles.controlHeader}>
          <View>
            <Text style={styles.controlKicker}>Busqueda global</Text>
            <Text style={styles.controlTitle}>Pedido, cliente, producto o comprobante</Text>
          </View>
          <Search color="#0f172a" size={22} strokeWidth={2.4} />
        </View>
        <SearchBar
          placeholder="Buscar pedido, cliente, telefono, producto o comprobante"
          value={adminGlobalSearchTerm}
          containerStyle={styles.searchBox}
          inputStyle={styles.searchInput}
          onChangeText={setAdminGlobalSearchTerm}
        />
        {normalizedAdminGlobalSearch ? (
          <View style={styles.diagnosticsList}>
            {globalOrderResults.map((order) => (
              <View key={`global-order-${order.id}`} style={styles.diagnosticsLine}>
                <View style={styles.diagnosticsCopy}>
                  <Text style={styles.diagnosticsEntity}>{order.id} - {order.customerName}</Text>
                  <Text style={styles.diagnosticsError}>
                    {order.customerPhone} · {order.paymentMethod} · {order.items.map((item) => item.productName).join(', ')}
                  </Text>
                </View>
                <Pressable
                  style={styles.backupRecordButton}
                  onPress={() => openOrdersFromDashboard({ filter: 'all', searchTerm: order.id })}
                >
                  <Text style={styles.backupRecordButtonText}>Abrir</Text>
                </Pressable>
              </View>
            ))}
            {globalProductResults.map((product) => (
              <View key={`global-product-${product.id}`} style={styles.diagnosticsLine}>
                <View style={styles.diagnosticsCopy}>
                  <Text style={styles.diagnosticsEntity}>{product.name}</Text>
                  <Text style={styles.diagnosticsError}>
                    {product.id} · stock {product.stock} · {formatCurrency(product.price)}
                  </Text>
                </View>
                <Pressable
                  style={styles.backupRecordButton}
                  onPress={() => openProductsFromDashboard({ filter: 'all', searchTerm: product.name })}
                >
                  <Text style={styles.backupRecordButtonText}>Abrir</Text>
                </Pressable>
              </View>
            ))}
            {globalPaymentIssueResults.map((issue) => (
              <View key={`global-payment-${issue.id}`} style={styles.diagnosticsLine}>
                <View style={styles.diagnosticsCopy}>
                  <Text style={styles.diagnosticsEntity}>{issue.orderId} - {issue.title}</Text>
                  <Text style={styles.diagnosticsError}>{issue.detail}</Text>
                </View>
                <Pressable
                  style={styles.backupRecordButton}
                  onPress={() =>
                    openOrdersFromDashboard({
                      filter: 'all',
                      paymentFilter: issue.method,
                      searchTerm: issue.orderId,
                    })
                  }
                >
                  <Text style={styles.backupRecordButtonText}>Abrir</Text>
                </Pressable>
              </View>
            ))}
            {globalOrderResults.length === 0 &&
            globalProductResults.length === 0 &&
            globalPaymentIssueResults.length === 0 ? (
              <Text style={styles.backupPanelText}>Sin resultados para esta busqueda.</Text>
            ) : null}
          </View>
        ) : (
          <Text style={styles.backupPanelText}>Un solo campo para encontrar pedidos, clientes, telefonos, productos y comprobantes.</Text>
        )}
      </View>

      <View style={styles.paymentFilterPanel}>
        <View style={styles.controlHeader}>
          <View>
            <Text style={styles.controlKicker}>Pagos</Text>
            <Text style={styles.controlTitle}>Yape/Plin por revisar</Text>
          </View>
          <CreditCard color={paymentReconciliationReport.issueCount > 0 ? '#b42318' : '#0f766e'} size={22} strokeWidth={2.4} />
        </View>
        <View style={styles.controlGrid}>
          {dashboardDigitalPaymentMethods.map((method) => {
            const methodOrders = reviewableDigitalOrders.filter((order) => order.paymentMethod === method);
            const methodTotal = methodOrders.reduce((total, order) => total + order.total, 0);

            return (
              <Pressable
                key={`dashboard-payment-${method}`}
                style={styles.controlItem}
                onPress={() => openOrdersFromDashboard({ filter: 'active', paymentFilter: method })}
              >
                <Text style={styles.controlLabel}>{method}</Text>
                <Text style={styles.controlValue}>{methodOrders.length}</Text>
                <Text style={styles.diagnosticsError}>{formatCurrency(methodTotal)} en revision</Text>
              </Pressable>
            );
          })}
        </View>
        <View style={styles.diagnosticsList}>
          {duplicatePaymentIssues.slice(0, 2).map((issue) => (
            <View key={`dashboard-duplicate-${issue.id}`} style={styles.diagnosticsLine}>
              <View style={styles.diagnosticsCopy}>
                <Text style={styles.diagnosticsEntity}>{issue.orderId} - duplicado sospechoso</Text>
                <Text style={styles.diagnosticsError}>{issue.detail}</Text>
              </View>
              <Pressable
                style={styles.backupRecordButton}
                onPress={() =>
                  openOrdersFromDashboard({ filter: 'all', paymentFilter: issue.method, searchTerm: issue.orderId })
                }
              >
                <Text style={styles.backupRecordButtonText}>Ver</Text>
              </Pressable>
            </View>
          ))}
          {pendingProofIssues.slice(0, 2).map((issue) => (
            <View key={`dashboard-proof-${issue.id}`} style={styles.diagnosticsLine}>
              <View style={styles.diagnosticsCopy}>
                <Text style={styles.diagnosticsEntity}>{issue.orderId} - comprobante pendiente</Text>
                <Text style={styles.diagnosticsError}>{issue.detail}</Text>
              </View>
              <Pressable
                style={styles.backupRecordButton}
                onPress={() =>
                  openOrdersFromDashboard({ filter: 'all', paymentFilter: issue.method, searchTerm: issue.orderId })
                }
              >
                <Text style={styles.backupRecordButtonText}>Ver</Text>
              </Pressable>
            </View>
          ))}
          {duplicatePaymentIssues.length === 0 && pendingProofIssues.length === 0 ? (
            <Text style={styles.backupPanelText}>Sin duplicados ni comprobantes pendientes en la cola digital.</Text>
          ) : null}
        </View>
      </View>

      <PriorityFocusPanel alert={visibleOperationalAlerts[0]} onOpenAlert={openOperationalAlert} />

      <OperationalIncidentCenterPanel center={operationalIncidentCenter} onOpenIncident={openIncident} />

      <OperationalNotificationsPanel
        notifications={operationalNotifications}
        onOpenNotification={openNotification}
        onRequestAlertStatus={requestAlertStatus}
        onSendEmail={sendNotificationEmail}
        onSendExternal={onSendExternalNotification}
        onSendWhatsApp={sendNotificationWhatsApp}
        sendingExternalAlertId={sendingExternalAlertId}
      />

      <OperationalHealthPanel
        isRefreshing={isRefreshingOperationalHealth}
        summary={operationalHealthSummary}
        onRequestAlertStatus={requestAlertStatus}
        onRefresh={onRefreshOperationalHealth}
      />

      <OperationalAlertHistoryPanel history={operationalAlertHistory} />

      <OperationalHealthRunsPanel runs={operationalHealthRuns} />

      <QuickActionsPanel
        lowStockCount={stockRiskProducts.length}
        pendingCount={dashboardStats.pendingOrders}
        onAddProduct={() => {
          setActiveTab('products');
          openProductModal();
        }}
        onShowLowStock={() => {
          setProductFilter('risk');
          setSelectedCategoryId('all');
          setActiveTab('products');
        }}
        onShowPending={() => {
          setOrderFilter('pending');
          setActiveTab('orders');
        }}
      />

      <OperationalQueuePanel orders={operationalQueue} onOpenOrders={() => setActiveTab('orders')} />

      <SyncCenterPanel
        events={syncEvents}
        isRetrying={isRetryingSync}
        orders={orders}
        subtitle="Pedidos locales visibles para administracion"
        onRetry={retryQueuedOrdersNow}
      />

      <SyncDiagnosticsPanel diagnostics={syncDiagnostics} onExport={exportSyncDiagnostics} />

      <RealtimeStatusPanel status={realtimeStatus} />

      <OutboxConflictPanel
        entries={outboxEntries}
        isResolvingId={resolvingOutboxId}
        onResolve={handleOutboxConflictResolution}
      />

      <BusinessPulsePanel
        cashPendingTotal={cashCloseStats.pendingCashTotal}
        delayedCount={delayedOrders.length}
        lowStockCount={stockRiskProducts.length}
        payments={paymentSummary}
        stats={dashboardStats}
        statusCounts={statusCounts}
        topProductName={topProducts[0]?.name ?? 'Sin ventas registradas'}
      />

      <AdminMetricGrid
        items={[
          { icon: <DollarSign color="#0f766e" size={20} />, label: 'Hoy', value: formatCurrency(dashboardStats.salesToday) },
          { icon: <BarChart3 color="#2563eb" size={20} />, label: 'Semana', value: formatCurrency(dashboardStats.salesWeek) },
          { icon: <TrendingUp color="#0f766e" size={20} />, label: 'Mes', value: formatCurrency(dashboardStats.salesMonth) },
          { icon: <Clock3 color="#b45309" size={20} />, label: 'Pendientes', value: String(dashboardStats.pendingOrders) },
        ]}
      />

      <CashClosePanel
        activeShift={activeCashShift}
        accountingMonthlyReport={accountingMonthlyReport}
        canManageCash={canManageCash}
        closures={cashClosures}
        countDraft={cashCountDraft}
        ControlItem={ControlItem}
        closurePreview={cashClosurePreview}
        differenceReason={cashDifferenceReason}
        expenseDraft={expenseDraft}
        expenses={expensesToday}
        isClosing={isClosingCash}
        isSavingExpense={isSavingExpense}
        isOpeningShift={isOpeningCashShift}
        note={cashCloseNote}
        openingNote={cashShiftOpeningNote}
        shifts={cashShifts}
        styles={styles}
        stats={cashCloseStats}
        onChangeCounted={(method, value) => setCashCountDraft((current) => ({ ...current, [method]: value }))}
        onChangeDifferenceReason={setCashDifferenceReason}
        onChangeExpenseDraft={setExpenseDraft}
        onChangeNote={setCashCloseNote}
        onChangeOpeningNote={setCashShiftOpeningNote}
        onCloseDay={closeCashDay}
        onExportAccounting={exportAccountingCsv}
        onExportClosures={exportCashClosuresCsv}
        onOpenShift={openCashShift}
        onSaveExpense={saveExpenseDraft}
      />

      <OperationalAlertsPanel
        alerts={visibleOperationalAlerts}
        getAlertAcknowledgement={getDashboardAlertAcknowledgement}
        getAlertKey={createDashboardAlertKey}
        onOpenAlert={openOperationalAlert}
        onRequestAlertStatus={requestAlertStatus}
      />

      <PrivacyRetentionPanel
        isRunning={isRunningPrivacyRetention}
        policy={privacyRetentionPolicy}
        summary={privacyRetentionSummary}
        onRunCleanup={runPrivacyRetentionCleanupNow}
      />

      <OrderStatusPanel counts={statusCounts} />

      <View style={styles.controlPanel}>
        <View style={styles.controlHeader}>
          <View>
            <Text style={styles.controlKicker}>Centro de control</Text>
            <Text style={styles.controlTitle}>Operacion de hoy</Text>
          </View>
          <BarChart3 color="#0f172a" size={22} strokeWidth={2.4} />
        </View>

        <View style={styles.controlGrid}>
          <ControlItem label="Pedidos activos" value={String(dashboardStats.activeOrders)} tone="blue" />
          <ControlItem label="Pedidos hoy" value={String(dashboardStats.ordersToday)} tone="dark" />
          <ControlItem label="Cumplimiento" value={`${dashboardStats.fulfillmentRate}%`} tone="green" />
          <ControlItem label="Ticket promedio" value={formatCurrency(dashboardStats.averageTicket)} tone="green" />
          <ControlItem
            label="Mas vendido"
            value={topProducts[0]?.name ?? 'Sin ventas'}
            tone="dark"
          />
          <ControlItem label="Alertas de stock" value={String(stockRiskProducts.length)} tone="red" />
        </View>
      </View>

      <TopProductsPanel products={topProducts} />

      <PaymentSummaryPanel payments={paymentSummary} />

      <LowStockPanel
        products={stockRiskProducts}
        onGoProducts={() => {
          setProductFilter('risk');
          setActiveTab('products');
        }}
      />

      <RestockPurchaseListPanel orders={orders} products={stockRiskProducts} />

      <StockMovementsPanel movements={stockMovements.slice(0, 4)} />

      <AuditTrailPanel events={auditEvents} filterable={false} maxEvents={6} title="Bitacora critica" />

      <SectionHeader
        title="Actividad reciente"
        caption="Ultimos pedidos recibidos"
        containerStyle={styles.sectionHeader}
        titleStyle={styles.sectionTitle}
        captionStyle={styles.sectionCaption}
        action={(
          <Pressable style={styles.smallButton} onPress={() => setActiveTab('orders')}>
            <Text style={styles.smallButtonText}>Ver todo</Text>
          </Pressable>
        )}
      />

      <View style={styles.listStack}>
        {sortedOrders.slice(0, 3).map((order) => (
          <OrderCard
            key={order.id}
            order={order}
            compact
            onChangeStatus={updateOrderStatus}
            canChangeStatus={(currentStatus, nextStatus) =>
              canRoleChangeOrderStatus(adminRole, currentStatus, nextStatus)
            }
            onContactCustomer={contactOrderCustomer}
          />
        ))}
      </View>

      <OperationalAlertActionModal
        isSaving={isSavingAlertAction}
        note={alertActionNote}
        request={alertActionRequest}
        onChangeNote={setAlertActionNote}
        onClose={closeAlertActionRequest}
        onConfirm={saveAlertActionRequest}
      />
    </ScrollView>
  );
}
