import { StatusBar } from 'expo-status-bar';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  BarChart3,
  Clock3,
  CreditCard,
  Download,
  DollarSign,
  LayoutDashboard,
  MessageCircle,
  Package,
  PackageCheck,
  ReceiptText,
  ShoppingBag,
  Store,
  Tag,
  TrendingUp,
  Users,
} from 'lucide-react-native';
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Alert,
  Linking,
  Pressable,
  SafeAreaView,
  ScrollView,
  Text,
  View,
} from 'react-native';

import { AuditTrailPanel } from './components/AuditTrailPanel';
import { AdminModuleHost } from './modules/AdminModuleHost';
import { OrdersContainer, type OrdersContainerProps } from './containers/OrdersContainer';
import { ProductsContainer, type ProductsContainerProps } from './containers/ProductsContainer';
import { BackupModule } from './modules/BackupModule';
import { CustomersModule, type CustomersModuleProps } from './modules/CustomersModule';
import { DashboardModule, type DashboardModuleProps } from './modules/DashboardModule';
import { LoginModule } from './modules/LoginModule';
import { PromotionsModule } from './modules/PromotionsModule';
import { PurchasesModule, type PurchasesModuleProps } from './modules/PurchasesModule';
import { ReportsModule, type ReportsModuleProps } from './modules/ReportsModule';
import { TeamModule } from './modules/TeamModule';
import { styles } from './styles/adminStyles';
import { useAdminCatalog } from './hooks/useAdminCatalog';
import { useAdminDashboard } from './hooks/useAdminDashboard';
import { useAdminDataBootstrap } from './hooks/useAdminDataBootstrap';
import { useAdminExports } from './hooks/useAdminExports';
import { useAdminOrderMutations } from './hooks/useAdminOrderMutations';
import { useAdminOrdersController } from './hooks/useAdminOrdersController';
import { useAdminProductMutations } from './hooks/useAdminProductMutations';
import {
  emptyCategoryDraft,
  emptyComboDraft,
  useAdminPromotionsController,
} from './hooks/useAdminPromotionsController';
import { useAdminBackupRestore } from './hooks/useAdminBackupRestore';
import { useAdminSession } from './hooks/useAdminSession';
import { useCashCloseController } from './hooks/useCashCloseController';
import { LOCAL_ADMIN_PIN } from '@appmayda/shared/admin';
import { BUSINESS_NAME } from '@appmayda/shared/admin';
import {
  categories as fallbackCategories,
  saveProductPatch,
  saveProducts,
} from '@appmayda/shared/catalog';
import { useNetworkStatus } from '@appmayda/shared/admin';
import type { Category, PaymentMethod, Product, RemoteProductSnapshot } from '@appmayda/shared/admin';
import { formatCurrency } from '@appmayda/shared/admin';
import {
  recordAuditEvent,
  type AuditEntityType,
  type AuditEvent,
} from '@appmayda/shared/admin';
import {
  recordAppErrorEvent,
  type AppErrorEvent,
  type RecordAppErrorEventInput,
} from '@appmayda/shared/admin';
import {
  type AdminSession,
  type AdminRole,
  requestAdminPasswordReset,
  saveLocalAdminSession,
  signInAdmin,
  signOutAdmin,
} from '@appmayda/shared/admin';
import {
  type AdminOrder,
  type AdminOrderCourierHistoryEvent,
  type AdminOrderPaymentHistoryEvent,
  type AdminOrderStatusHistoryEvent,
  loadAdminOrderCourierHistory,
  loadAdminOrders,
  loadAdminOrderPaymentHistory,
  loadAdminOrderStatusHistory,
  loadOrderClaims,
  loadOrderPreparations,
} from '@appmayda/shared/admin';
import {
  buildOrderClaimSummary,
  buildPreparationQualityReport,
  groupOrderClaimsByOrderId,
  type OrderClaim,
  type OrderPreparationRecord,
  type PreparationQualityReport,
} from '@appmayda/shared/admin';
import { type CashClosure } from '@appmayda/shared/admin';
import { type OperatingExpense } from '@appmayda/shared/admin';
import {
  markCustomerContacted,
  saveCustomerBirthday,
  saveCustomerNote,
  type CustomerProfile,
} from '@appmayda/shared/admin';
import {
  deleteAdminTeamMember,
  saveAdminTeamMember,
  type AdminTeamMember,
} from '@appmayda/shared/admin';
import { type StockMovement } from '@appmayda/shared/admin';
import {
  createPendingPurchaseOrder,
  createPurchaseEntry,
  getPurchaseEntriesForProduct,
  loadPurchaseEntries,
  markPurchaseEntryReceived,
  recordStockMovement,
  savePurchaseEntry,
  type PurchaseEntry,
} from '@appmayda/shared/admin';
import { type PromotionSettings } from '@appmayda/shared/catalog';
import { type StoredAdminBackupRecord } from '@appmayda/shared/admin';
import { type AdminBackupValidation } from '@appmayda/shared/admin';
import {
  canRoleAccessTab,
  roleLabels,
  type AdminTab,
} from '@appmayda/shared/admin';
import {
  buildAdminReportSnapshot,
  buildAccountingMonthlyReport,
  buildCustomerBirthdayMessage,
  buildCustomerCampaignMessage,
  buildCustomerCrmInsights,
  buildCustomerCrmStats,
  buildCustomerMarketingSummaries,
  buildCustomerReferralMessage,
  buildWeeklyMarketingCalendar,
  buildOperationalAlertHistory,
  buildOperationalHealthSummary,
  buildOperationalIncidentCenter,
  buildOperationalNotifications,
  buildPaymentReconciliationReport,
  createPrivacySafeAdminReportSnapshot,
  DEFAULT_PRIVACY_RETENTION_POLICY,
  loadOperationalHealthRemoteSnapshot,
  runPrivacyRetentionCleanup as runPrivacyRetentionCleanupService,
  sendExternalOperationalAlert,
  saveOperationalAlertAcknowledgement,
  type AdminReportSnapshot,
  type OperationalAlertAcknowledgement,
  type OperationalAlertHistoryItem,
  type SaveOperationalAlertAcknowledgementInput,
  type OperationalHealthRemoteSnapshot,
  type OperationalHealthSummary,
  type OperationalIncidentCenter,
  type OperationalNotification,
  type PaymentReconciliationReport,
  type PrivacyRetentionCleanupSummary,
} from '@appmayda/shared/admin';
import type { CustomerCrmTag } from '@appmayda/shared/admin';
import { normalizeCustomerCrmText } from '@appmayda/shared/admin';
import {
  buildStrongConfirmationPhrase,
  clearAdminLoginLock,
  createAdminSessionMetadata,
  getAdminInactivityStatus,
  getAdminLoginLockStatus,
  isStrongConfirmationMatch,
  registerAdminLoginFailure,
  shouldRaiseAdminLoginAttemptAlert,
  type AdminLoginLockState,
} from '@appmayda/shared/admin';
import type { OutboxEntry } from '@appmayda/shared/sync';
import type { SyncEvent } from '@appmayda/shared/sync';
import { removeStorage, writeJsonStorage } from '@appmayda/shared/sync';
import {
  AdminField,
  AdminLoadingState,
  AdminTabButton,
  EmptyAdminState,
  StrongConfirmationModal,
} from './components/common/AdminCommon';
import { CustomerCard } from './components/customers/CustomerComponents';
import { OrderCalendarPanel, PaymentSummaryPanel, ReportProductsPanel } from './components/dashboard';
import { ProductHistoryModal, ProductModal } from './components/products';
import { formatOrderDate } from './components/orders/orderPresentation';
import type {
  CategoryDraft,
  ComboDraft,
  CustomerInsight,
  CustomerSegmentFilter,
  OperationalAlert,
  ProductDraft,
  PurchaseDraft,
  RealtimeStatus,
  StrongConfirmationRequest,
} from './types/admin';

const ADMIN_REPORT_MARGIN_KEY = '@appmayda/admin-report-margin';
const ADMIN_LOGIN_LOCK_STORAGE_KEY = '@appmayda/admin-login-lock';
const DEFAULT_PROFIT_MARGIN = 0.3;

const paymentMethods: PaymentMethod[] = ['Efectivo', 'Yape', 'Plin'];
const emptyPurchaseDraft: PurchaseDraft = {
  expectedAt: '',
  note: '',
  productId: '',
  quantity: '',
  supplierName: '',
  unitCost: '',
};

export default function AdminApp() {
  const { isOffline } = useNetworkStatus();
  const [isLoggedIn, setIsLoggedIn] = useState(false);
  const [adminSession, setAdminSession] = useState<AdminSession | null>(null);
  const [adminDeviceId, setAdminDeviceId] = useState('');
  const [sessionClock, setSessionClock] = useState(() => new Date());
  const [lastAdminActivityAt, setLastAdminActivityAt] = useState(() => Date.now());
  const [loginLockState, setLoginLockState] = useState<AdminLoginLockState>(clearAdminLoginLock());
  const [pin, setPin] = useState('');
  const [authEmail, setAuthEmail] = useState('');
  const [authPassword, setAuthPassword] = useState('');
  const [activeTab, setActiveTab] = useState<AdminTab>('dashboard');
  const [adminCategories, setAdminCategories] = useState<Category[]>(fallbackCategories);
  const [products, setProducts] = useState<Product[]>([]);
  const [orders, setOrders] = useState<AdminOrder[]>([]);
  const [orderStatusHistory, setOrderStatusHistory] = useState<AdminOrderStatusHistoryEvent[]>([]);
  const [orderCourierHistory, setOrderCourierHistory] = useState<AdminOrderCourierHistoryEvent[]>([]);
  const [orderPaymentHistory, setOrderPaymentHistory] = useState<AdminOrderPaymentHistoryEvent[]>([]);
  const [orderClaims, setOrderClaims] = useState<OrderClaim[]>([]);
  const [orderPreparations, setOrderPreparations] = useState<OrderPreparationRecord[]>([]);
  const [teamMembers, setTeamMembers] = useState<AdminTeamMember[]>([]);
  const [stockMovements, setStockMovements] = useState<StockMovement[]>([]);
  const [remoteProductSnapshots, setRemoteProductSnapshots] = useState<RemoteProductSnapshot[]>([]);
  const [isReconcilingInventory, setIsReconcilingInventory] = useState(false);
  const [auditEvents, setAuditEvents] = useState<AuditEvent[]>([]);
  const [appErrorEvents, setAppErrorEvents] = useState<AppErrorEvent[]>([]);
  const [promotions, setPromotions] = useState<PromotionSettings | null>(null);
  const [operatingExpenses, setOperatingExpenses] = useState<OperatingExpense[]>([]);
  const [purchaseEntries, setPurchaseEntries] = useState<PurchaseEntry[]>([]);
  const [purchaseDraft, setPurchaseDraft] = useState<PurchaseDraft>(emptyPurchaseDraft);
  const [selectedPurchaseProductId, setSelectedPurchaseProductId] = useState<string | null>(null);
  const [syncEvents, setSyncEvents] = useState<SyncEvent[]>([]);
  const [outboxEntries, setOutboxEntries] = useState<OutboxEntry[]>([]);
  const [customerProfiles, setCustomerProfiles] = useState<Record<string, CustomerProfile>>({});
  const [cashClosures, setCashClosures] = useState<CashClosure[]>([]);
  const [backupRecords, setBackupRecords] = useState<StoredAdminBackupRecord[]>([]);
  const [backupImportDraft, setBackupImportDraft] = useState('');
  const [backupValidation, setBackupValidation] = useState<AdminBackupValidation | null>(null);
  const [customerSearchTerm, setCustomerSearchTerm] = useState('');
  const [customerSegmentFilter, setCustomerSegmentFilter] = useState<CustomerSegmentFilter>('all');
  const [reportStartDate, setReportStartDate] = useState('');
  const [reportEndDate, setReportEndDate] = useState('');
  const [profitMargin, setProfitMargin] = useState(String(DEFAULT_PROFIT_MARGIN));
  const [productCsvDraft, setProductCsvDraft] = useState('');
  const [teamDraftEmail, setTeamDraftEmail] = useState('');
  const [teamDraftRole, setTeamDraftRole] = useState<AdminRole>('seller');
  const [categoryDraft, setCategoryDraft] = useState<CategoryDraft>(emptyCategoryDraft);
  const [comboDraft, setComboDraft] = useState<ComboDraft>(emptyComboDraft);
  const [productDraft, setProductDraft] = useState<ProductDraft | null>(null);
  const [reportSnapshot, setReportSnapshot] = useState<AdminReportSnapshot | null>(null);
  const [reportGeneratedAt, setReportGeneratedAt] = useState('');
  const [strongConfirmation, setStrongConfirmation] = useState<StrongConfirmationRequest | null>(null);
  const [strongConfirmationInput, setStrongConfirmationInput] = useState('');
  const [isLoading, setIsLoading] = useState(true);
  const [isAuthenticating, setIsAuthenticating] = useState(false);
  const [isRecoveringPassword, setIsRecoveringPassword] = useState(false);
  const [isRetryingSync, setIsRetryingSync] = useState(false);
  const [isRunningPrivacyRetention, setIsRunningPrivacyRetention] = useState(false);
  const [privacyRetentionSummary, setPrivacyRetentionSummary] = useState<PrivacyRetentionCleanupSummary | null>(null);
  const [resolvingOutboxId, setResolvingOutboxId] = useState<string | null>(null);
  const [realtimeStatus, setRealtimeStatus] = useState<RealtimeStatus>('disabled');
  const [operationalHealthRemoteSnapshot, setOperationalHealthRemoteSnapshot] = useState<OperationalHealthRemoteSnapshot>({
    operationalAlertAcknowledgements: [],
    operationalAlertEvents: [],
    operationalHealthRuns: [],
    externalAlertDeliveries: [],
    rpcRateLimitAlerts: [],
    schemaMigrations: [],
  });
  const [isRefreshingOperationalHealth, setIsRefreshingOperationalHealth] = useState(false);
  const [sendingExternalAlertId, setSendingExternalAlertId] = useState<string | null>(null);
  const {
    adminRole,
    canCreateProducts,
    canDeleteProducts,
    canEditProductDetails,
    canEditProductPrice,
    canEditProductStock,
    canEditProductVisibility,
    canExportProducts,
    canManageCash,
    canManageBackups,
    canManageCatalog,
    canManagePromotions,
    canManageTeam,
    canViewReports,
    localAdminEnabled,
    loginLockStatus,
    sessionExpiryStatus,
    useSupabaseAuth,
  } = useAdminSession({
    adminSession,
    loginLockState,
    sessionClock,
  });
  const inactivityStatus = getAdminInactivityStatus(lastAdminActivityAt, sessionClock);
  const loginAttemptAlertActive = shouldRaiseAdminLoginAttemptAlert(loginLockStatus);
  const markAdminActivity = useCallback(() => {
    if (isLoggedIn) {
      setLastAdminActivityAt(Date.now());
    }
  }, [isLoggedIn]);
  const recordAdminAudit = async (
    action: string,
    entityType: AuditEntityType,
    entityId: string,
    detail: string,
    riskLevel: AuditEvent['riskLevel'] = 'normal',
    metadata: AuditEvent['metadata'] = {},
  ) => {
    try {
      const event = await recordAuditEvent({
        action,
        actorEmail: adminSession?.email,
        detail,
        deviceId: adminDeviceId || undefined,
        entityId,
        entityType,
        metadata: {
          mode: adminSession?.mode ?? 'unknown',
          role: adminRole,
          ...metadata,
        },
        riskLevel,
        sessionId: adminSession?.sessionId,
      });

      setAuditEvents((current) => [event, ...current].slice(0, 80));
    } catch {
      // Audit should never block the operational action the admin already completed.
    }
  };
  const recordAdminError = async (
    error: unknown,
    context: Omit<RecordAppErrorEventInput, 'appSurface' | 'error'>,
  ) => {
    try {
      const event = await recordAppErrorEvent({
        ...context,
        actorEmail: adminSession?.email,
        appSurface: 'admin',
        deviceId: adminDeviceId || undefined,
        error,
        metadata: {
          role: adminRole,
          sessionMode: adminSession?.mode ?? 'unknown',
          ...(context.metadata ?? {}),
        },
        sessionId: adminSession?.sessionId,
      });

      setAppErrorEvents((current) => [event, ...current].slice(0, 120));
    } catch {
      // Error monitoring should not block the admin flow.
    }
  };
  const {
    categoryCounts,
    criticalStockProducts,
    filteredProducts,
    inventoryReconciliation,
    lowStockProducts,
    paginatedProducts,
    productFilter,
    productSearchTerm,
    productSort,
    selectedCategoryId,
    selectedProductHistory,
    selectedProductHistoryId,
    selectedProductIds,
    setProductFilter,
    setProductPage,
    setProductSearchTerm,
    setProductSort,
    setSelectedCategoryId,
    setSelectedProductHistoryId,
    setSelectedProductIds,
    stockRiskProducts,
    topProducts,
  } = useAdminCatalog({
    categories: adminCategories,
    outboxEntries,
    products,
    remoteProductSnapshots,
    stockMovements,
  });
  const {
    cashOrders,
    courierFilter,
    delayedOrders,
    filteredOrders,
    operationalQueue,
    orderAuditEventsByOrderId,
    orderCourierHistoryByOrderId,
    orderDateFilter,
    orderFilter,
    orderLifecycle,
    orderPaymentHistoryByOrderId,
    orderSearchTerm,
    orderStatusHistoryByOrderId,
    orderStockMovementsByOrderId,
    paginatedOrders,
    paymentFilter,
    readyOrders,
    readyOrdersWithoutCourier,
    setCourierFilter,
    setOrderDateFilter,
    setOrderFilter,
    setOrderPage,
    setOrderSearchTerm,
    setPaymentFilter,
    sortedOrders,
    statusCounts,
  } = useAdminOrdersController({
    auditEvents,
    orderCourierHistory,
    orderPaymentHistory,
    orders,
    orderStatusHistory,
    sessionClock,
    stockMovements,
  });
  const groupedOrderClaimsByOrderId = useMemo(() => groupOrderClaimsByOrderId(orderClaims), [orderClaims]);
  const orderClaimSummary = useMemo(() => buildOrderClaimSummary(orderClaims), [orderClaims]);
  const orderPreparationByOrderId = useMemo(
    () =>
      orderPreparations.reduce<Record<string, OrderPreparationRecord>>((preparationsByOrder, preparation) => {
        const currentPreparation = preparationsByOrder[preparation.orderId];

        if (!currentPreparation || Date.parse(preparation.updatedAt) > Date.parse(currentPreparation.updatedAt)) {
          preparationsByOrder[preparation.orderId] = preparation;
        }

        return preparationsByOrder;
      }, {}),
    [orderPreparations],
  );
  const preparationQualityReport = useMemo<PreparationQualityReport>(
    () =>
      buildPreparationQualityReport({
        claims: orderClaims,
        orders,
        preparations: orderPreparations,
      }),
    [orderClaims, orderPreparations, orders],
  );
  const {
    handleOutboxConflictResolution,
    loadAdminData,
    refreshInventoryReconciliation,
    retryQueuedOrdersNow,
  } = useAdminDataBootstrap({
    activeTab,
    adminRole,
    isLoggedIn,
    isOffline,
    isReconcilingInventory,
    isRetryingSync,
    loginLockStorageKey: ADMIN_LOGIN_LOCK_STORAGE_KEY,
    reportMarginStorageKey: ADMIN_REPORT_MARGIN_KEY,
    sessionExpiryStatus,
    setActiveTab,
    setAdminCategories,
    setAdminDeviceId,
    setAdminSession,
    setAppErrorEvents,
    setAuditEvents,
    setBackupRecords,
    setCashClosures,
    setCustomerProfiles,
    setIsLoading,
    setIsLoggedIn,
    setIsReconcilingInventory,
    setIsRetryingSync,
    setLoginLockState,
    setOrderCourierHistory,
    setOrderPaymentHistory,
    setOrders,
    setOrderClaims,
    setOrderPreparations,
    setOrderStatusHistory,
    setOperatingExpenses,
    setOutboxEntries,
    setProducts,
    setProfitMargin,
    setPromotions,
    setPurchaseEntries,
    setRealtimeStatus,
    setRemoteProductSnapshots,
    setResolvingOutboxId,
    setSessionClock,
    setStockMovements,
    setSyncEvents,
    setTeamMembers,
    useSupabaseAuth,
  });

  const refreshOperationalHealth = useCallback(async () => {
    setIsRefreshingOperationalHealth(true);

    try {
      const snapshot = await loadOperationalHealthRemoteSnapshot();
      setOperationalHealthRemoteSnapshot(snapshot);
    } catch (error) {
      await recordAdminError(error, {
        action: 'operational_health_refresh_failed',
        entityId: 'operational-health',
        entityType: 'report',
        screen: activeTab,
        severity: 'warning',
      });
    } finally {
      setIsRefreshingOperationalHealth(false);
    }
  }, [activeTab]);

  useEffect(() => {
    if (!isLoggedIn) {
      return;
    }

    refreshOperationalHealth().catch(() => undefined);
  }, [isLoggedIn, refreshOperationalHealth]);

  useEffect(() => {
    setReportSnapshot(null);
    setReportGeneratedAt('');
  }, [operatingExpenses, orders, products, profitMargin, purchaseEntries, reportEndDate, reportStartDate]);

  const reportMarginValue = useMemo(() => {
    const parsedMargin = Number(profitMargin);
    return Number.isNaN(parsedMargin) || parsedMargin < 0 ? DEFAULT_PROFIT_MARGIN : parsedMargin;
  }, [profitMargin]);

  const accountingMonthlyReport = useMemo(
    () =>
      buildAccountingMonthlyReport({
        expenses: operatingExpenses,
        fallbackMargin: reportMarginValue,
        monthDate: sessionClock,
        orders,
        products,
        purchases: purchaseEntries,
      }),
    [operatingExpenses, orders, products, purchaseEntries, reportMarginValue, sessionClock],
  );

  const {
    activeCashShift,
    cashCloseNote,
    cashCloseStats,
    cashClosurePreview,
    cashCountDraft,
    cashDifferenceReason,
    cashShiftOpeningNote,
    cashShifts,
    closeCashDay,
    expenseDraft,
    isClosingCash,
    isSavingExpense,
    isOpeningCashShift,
    openCashShift,
    saveExpenseDraft,
    setCashCloseNote,
    setCashCountDraft,
    setCashDifferenceReason,
    setCashShiftOpeningNote,
    todayExpenses,
    updateExpenseDraft,
  } = useCashCloseController({
    adminSession,
    canManageCash,
    cashClosures,
    operatingExpenses,
    onRecordAudit: recordAdminAudit,
    orders,
    paymentMethods,
    setCashClosures,
    setOperatingExpenses,
  });

  const {
    courierMembers,
    dashboardStats,
    operationalAlerts,
    paymentSummary,
    syncDiagnostics,
  } = useAdminDashboard({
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
  });

  const paymentReconciliationReport = useMemo<PaymentReconciliationReport>(
    () => buildPaymentReconciliationReport(orders, { now: sessionClock }),
    [orders, sessionClock],
  );
  const operationalIncidentCenter = useMemo<OperationalIncidentCenter>(
    () =>
      buildOperationalIncidentCenter({
        appErrorEvents,
        cashClosurePreview,
        criticalStockProducts,
        delayedOrders,
        now: sessionClock,
        outboxEntries,
        paymentReconciliationReport,
      }),
    [
      appErrorEvents,
      cashClosurePreview,
      criticalStockProducts,
      delayedOrders,
      outboxEntries,
      paymentReconciliationReport,
      sessionClock,
    ],
  );
  const operationalNotifications = useMemo<OperationalNotification[]>(
    () =>
      buildOperationalNotifications({
        appErrorEvents,
        criticalStockProducts,
        delayedOrders,
        now: sessionClock,
        orders,
        outboxEntries,
        alertAcknowledgements: operationalHealthRemoteSnapshot.operationalAlertAcknowledgements,
        rpcRateLimitAlerts: operationalHealthRemoteSnapshot.rpcRateLimitAlerts,
      }),
    [
      appErrorEvents,
      criticalStockProducts,
      delayedOrders,
      operationalHealthRemoteSnapshot.operationalAlertAcknowledgements,
      operationalHealthRemoteSnapshot.rpcRateLimitAlerts,
      orders,
      outboxEntries,
      sessionClock,
    ],
  );
  const operationalHealthSummary = useMemo<OperationalHealthSummary>(
    () =>
      buildOperationalHealthSummary({
        appErrorEvents,
        alertAcknowledgements: operationalHealthRemoteSnapshot.operationalAlertAcknowledgements,
        backupRecords,
        externalAlertDeliveries: operationalHealthRemoteSnapshot.externalAlertDeliveries,
        now: sessionClock,
        orders,
        outboxEntries,
        rpcRateLimitAlerts: operationalHealthRemoteSnapshot.rpcRateLimitAlerts,
        schemaMigrations: operationalHealthRemoteSnapshot.schemaMigrations,
      }),
    [
      appErrorEvents,
      backupRecords,
      operationalHealthRemoteSnapshot,
      orders,
      outboxEntries,
      sessionClock,
    ],
  );
  const operationalAlertHistory = useMemo<OperationalAlertHistoryItem[]>(
    () =>
      buildOperationalAlertHistory({
        acknowledgements: operationalHealthRemoteSnapshot.operationalAlertAcknowledgements,
        events: operationalHealthRemoteSnapshot.operationalAlertEvents,
        now: sessionClock,
      }),
    [
      operationalHealthRemoteSnapshot.operationalAlertAcknowledgements,
      operationalHealthRemoteSnapshot.operationalAlertEvents,
      sessionClock,
    ],
  );

  const sendNotificationExternal = async (notification: OperationalNotification) => {
    if (sendingExternalAlertId) {
      return;
    }

    setSendingExternalAlertId(notification.id);

    try {
      const result = await sendExternalOperationalAlert(notification);

      setOperationalHealthRemoteSnapshot((current) => ({
        ...current,
        externalAlertDeliveries: [
          ...result.deliveries,
          ...current.externalAlertDeliveries,
        ].slice(0, 30),
      }));
      await recordAdminAudit(
        'external_operational_alert_sent',
        'report',
        notification.id,
        `${notification.title}: ${result.sentCount} canal(es) enviados`,
        notification.severity === 'high' ? 'high' : 'normal',
        {
          channels: notification.channels,
          sentCount: result.sentCount,
        },
      );
      Alert.alert(
        result.sentCount > 0 ? 'Alerta externa enviada' : 'Sin canales configurados',
        result.sentCount > 0
          ? `${result.sentCount} canal(es) recibieron la alerta.`
          : 'Configura los webhooks de email, Slack, WhatsApp Business o webhook general en Supabase.',
      );
    } catch (error) {
      await recordAdminError(error, {
        action: 'external_operational_alert_failed',
        entityId: notification.id,
        entityType: 'report',
        screen: activeTab,
        severity: 'error',
      });
      Alert.alert('No se pudo enviar', error instanceof Error ? error.message : 'Revisa la configuracion externa.');
    } finally {
      setSendingExternalAlertId(null);
    }
  };

  const saveOperationalAlertStatus = async (input: SaveOperationalAlertAcknowledgementInput) => {
    try {
      const acknowledgement = await saveOperationalAlertAcknowledgement({
        ...input,
        actorEmail: adminSession?.email ?? input.actorEmail,
      });
      const upsertAcknowledgement = (items: OperationalAlertAcknowledgement[]) => [
        acknowledgement,
        ...items.filter((item) =>
          item.alertSource !== acknowledgement.alertSource || item.alertKey !== acknowledgement.alertKey,
        ),
      ].slice(0, 120);

      setOperationalHealthRemoteSnapshot((current) => ({
        ...current,
        operationalAlertAcknowledgements: upsertAcknowledgement(current.operationalAlertAcknowledgements),
      }));
      await recordAdminAudit(
        'operational_alert_status_saved',
        'report',
        input.alertId,
        `${input.status}: ${input.note?.trim() || 'sin nota'}`,
        input.status === 'resolved' ? 'normal' : 'high',
        {
          alertKey: input.alertKey,
          alertSource: input.alertSource,
          status: input.status,
        },
      );
      Alert.alert('Alerta actualizada', 'El estado y la nota quedaron registrados.');
      return true;
    } catch (error) {
      await recordAdminError(error, {
        action: 'operational_alert_status_failed',
        entityId: input.alertId,
        entityType: 'report',
        screen: activeTab,
        severity: 'error',
      });
      Alert.alert('No se pudo guardar', error instanceof Error ? error.message : 'Revisa la conexion o la migracion.');
      return false;
    }
  };

  const runPrivacyRetentionCleanupNow = async () => {
    if (!canManageBackups) {
      Alert.alert('Accion no permitida', 'Solo el dueno puede ejecutar limpieza de privacidad.');
      return;
    }

    setIsRunningPrivacyRetention(true);

    try {
      const result = await runPrivacyRetentionCleanupService();

      setAppErrorEvents(result.appErrorEvents);
      setAuditEvents(result.auditEvents);
      setBackupRecords(result.backupRecords);
      setOrders(result.adminOrders);
      setPrivacyRetentionSummary(result.summary);
      await recordAdminAudit(
        'privacy_retention_cleanup',
        'report',
        'privacy',
        `${result.summary.appErrorEventsRemoved} errores, ${result.summary.auditEventsRemoved} auditorias, ${result.summary.backupsRemoved} backups`,
        'high',
        {
          adminOrderProofsRedacted: result.summary.adminOrderProofsRedacted,
          customerOrderProofsRedacted: result.summary.customerOrderProofsRedacted,
          remoteCleanupRequested: result.summary.remoteCleanupRequested,
        },
      );
      Alert.alert('Limpieza completada', 'Se aplico la politica de retencion y privacidad.');
    } catch (error) {
      await recordAdminError(error, {
        action: 'privacy_retention_cleanup_failed',
        entityId: 'privacy',
        entityType: 'report',
        screen: activeTab,
        severity: 'warning',
      });
      Alert.alert('No se pudo limpiar', 'Revisa permisos de administrador y vuelve a intentar.');
    } finally {
      setIsRunningPrivacyRetention(false);
    }
  };

  const customerInsights = useMemo<CustomerInsight[]>(() => {
    return buildCustomerCrmInsights({
      now: sessionClock,
      orders: sortedOrders,
      profiles: customerProfiles,
    });
  }, [customerProfiles, sessionClock, sortedOrders]);

  const customerCrmStats = useMemo(() => buildCustomerCrmStats(customerInsights), [customerInsights]);
  const customerMarketingSummaries = useMemo(
    () => buildCustomerMarketingSummaries({ customers: customerInsights, settings: promotions ?? undefined }),
    [customerInsights, promotions],
  );
  const weeklyMarketingCalendar = useMemo(
    () => buildWeeklyMarketingCalendar({ customers: customerInsights, settings: promotions ?? undefined }),
    [customerInsights, promotions],
  );

  const campaignCustomers = useMemo(
    () =>
      customerInsights
        .filter((customer) => customer.campaignEligible)
        .sort((first, second) => {
          if (first.daysSinceLastOrder !== second.daysSinceLastOrder) {
            return second.daysSinceLastOrder - first.daysSinceLastOrder;
          }

          return second.totalSpent - first.totalSpent;
        }),
    [customerInsights],
  );

  const filteredCustomers = useMemo(() => {
    const query = normalizeCustomerCrmText(customerSearchTerm);

    return customerInsights.filter((customer) => {
      const matchesSegment = customerSegmentFilter === 'all'
        ? true
        : customerSegmentFilter === 'recordatorio'
          ? customer.daysSinceLastOrder >= 21
          : customer.tags.includes(customerSegmentFilter);
      const searchText = normalizeCustomerCrmText([
        customer.address,
        customer.campaignReason,
        customer.favoriteProducts.map((product) => product.name).join(' '),
        customer.frequencyLabel,
        customer.loyalty.automaticCoupon?.code ?? '',
        customer.loyalty.benefits.join(' '),
        customer.loyalty.birthdayPromotion?.code ?? '',
        customer.loyalty.level,
        customer.loyalty.referralCode,
        customer.name,
        customer.note ?? '',
        customer.phone,
        customer.reminderLabel,
        customer.tags.join(' '),
      ].join(' '));
      const matchesQuery =
        !query ||
        searchText.includes(query);

      return matchesSegment && matchesQuery;
    });
  }, [customerInsights, customerSearchTerm, customerSegmentFilter]);

  const generateReportSnapshot = () => {
    const nextSnapshot = buildAdminReportSnapshot({
      endDate: reportEndDate,
      expenses: operatingExpenses,
      fallbackMargin: reportMarginValue,
      now: sessionClock,
      orders,
      products,
      purchases: purchaseEntries,
      startDate: reportStartDate,
    });

    const safeSnapshot = createPrivacySafeAdminReportSnapshot(nextSnapshot);

    setReportSnapshot(safeSnapshot);
    setReportGeneratedAt(new Date().toISOString());
    return safeSnapshot;
  };

  const {
    exportAccountingCsv,
    exportCashClosuresCsv,
    exportReport,
    exportSyncDiagnostics,
  } = useAdminExports({
    accountingMonthlyReport,
    cashClosures,
    generateReportSnapshot,
    onRecordAudit: recordAdminAudit,
    operatingExpenses,
    reportEndDate,
    reportMarginValue,
    reportSnapshot,
    reportStartDate,
    syncDiagnostics,
  });

  const persistLoginLockState = async (nextState: AdminLoginLockState) => {
    setLoginLockState(nextState);

    if (nextState.failedAttempts <= 0 && !nextState.lockedUntil) {
      await removeStorage(ADMIN_LOGIN_LOCK_STORAGE_KEY).catch(() => undefined);
      return;
    }

    await writeJsonStorage(ADMIN_LOGIN_LOCK_STORAGE_KEY, nextState).catch(() => undefined);
  };

  const clearLoginLockState = async () => {
    await persistLoginLockState(clearAdminLoginLock());
  };

  const registerLoginFailure = async (actorEmail: string, failureDetail: string) => {
    const nextState = registerAdminLoginFailure(loginLockState, new Date());
    const nextStatus = getAdminLoginLockStatus(nextState, new Date());

    await persistLoginLockState(nextState);
    await recordAuditEvent({
      action: nextStatus.isLocked ? 'admin_login_locked' : 'admin_login_failed',
      actorEmail,
      detail: `${failureDetail}. Intentos fallidos: ${nextStatus.failedAttempts}`,
      deviceId: adminDeviceId || undefined,
      entityId: actorEmail,
      entityType: 'admin_user',
      metadata: {
        attemptsLeft: nextStatus.attemptsLeft,
        authMode: useSupabaseAuth ? 'supabase' : 'local',
      },
      riskLevel: 'high',
    }).catch(() => undefined);

    if (nextStatus.isLocked) {
      Alert.alert(
        'Acceso bloqueado temporalmente',
        `Demasiados intentos fallidos. Intenta nuevamente en ${Math.ceil(nextStatus.remainingMs / 60000)} minutos.`,
      );
      return;
    }

    Alert.alert('Credenciales incorrectas', `Intentos restantes: ${nextStatus.attemptsLeft}.`);
  };

  const requestStrongConfirmation = (request: StrongConfirmationRequest) => {
    setStrongConfirmationInput('');
    setStrongConfirmation(request);
  };

  const closeStrongConfirmation = () => {
    setStrongConfirmation(null);
    setStrongConfirmationInput('');
  };

  const confirmStrongAction = async () => {
    if (!strongConfirmation) {
      return;
    }

    if (!isStrongConfirmationMatch(strongConfirmationInput, strongConfirmation.phrase)) {
      Alert.alert('Confirmacion requerida', `Escribe exactamente: ${strongConfirmation.phrase}`);
      return;
    }

    try {
      await strongConfirmation.onConfirm();
      await recordAdminAudit(
        `${strongConfirmation.action}_confirmed`,
        strongConfirmation.entityType,
        strongConfirmation.entityId,
        strongConfirmation.detail,
        'high',
      );
      closeStrongConfirmation();
    } catch (error) {
      await recordAdminError(error, {
        action: `${strongConfirmation.action}_failed`,
        entityId: strongConfirmation.entityId,
        entityType: strongConfirmation.entityType,
        screen: activeTab,
        severity: 'error',
      });
      Alert.alert('No se pudo completar', 'Intenta nuevamente o revisa la conexion.');
    }
  };

  const handleLogin = async () => {
    if (isAuthenticating) {
      return;
    }

    if (loginLockStatus.isLocked) {
      Alert.alert(
        'Acceso bloqueado temporalmente',
        `Intenta nuevamente en ${Math.ceil(loginLockStatus.remainingMs / 60000)} minutos.`,
      );
      return;
    }

    if (useSupabaseAuth) {
      if (!authEmail.trim() || !authPassword.trim()) {
        Alert.alert('Datos incompletos', 'Ingresa correo y contrasena del administrador.');
        return;
      }

      setIsAuthenticating(true);

      try {
        const session = await signInAdmin(authEmail, authPassword);
        await clearLoginLockState();
        setLastAdminActivityAt(Date.now());
        setAdminSession(session);
        setIsLoggedIn(true);
        setAuthEmail('');
        setAuthPassword('');
        await recordAuditEvent({
          action: 'admin_login_succeeded',
          actorEmail: session.email,
          detail: roleLabels[session.role],
          deviceId: adminDeviceId || undefined,
          entityId: session.email,
          entityType: 'admin_user',
          metadata: {
            role: session.role,
            sessionId: session.sessionId ?? '',
          },
          sessionId: session.sessionId,
        }).catch(() => undefined);
        await loadAdminData();
      } catch (error) {
        await recordAdminError(error, {
          action: 'admin_login_failed',
          entityId: authEmail.trim().toLowerCase() || 'admin-desconocido',
          entityType: 'admin_user',
          screen: 'login',
          severity: 'warning',
        });
        await registerLoginFailure(authEmail.trim().toLowerCase() || 'admin-desconocido', 'Supabase Auth rechazo el acceso');
      } finally {
        setIsAuthenticating(false);
      }

      return;
    }

    if (!localAdminEnabled) {
      Alert.alert(
        'Modo local desactivado',
        'Configura Supabase o activa EXPO_PUBLIC_ENABLE_LOCAL_ADMIN y EXPO_PUBLIC_ADMIN_DEMO_PIN solo para desarrollo.',
      );
      return;
    }

    if (pin === LOCAL_ADMIN_PIN) {
      try {
        const localSession: AdminSession = {
          ...createAdminSessionMetadata(),
          email: 'Modo local',
          mode: 'local',
          role: 'owner',
        };
        await saveLocalAdminSession(localSession);
        await clearLoginLockState();
        setLastAdminActivityAt(Date.now());
        setAdminSession(localSession);
        setIsLoggedIn(true);
        setPin('');
        await recordAuditEvent({
          action: 'admin_login_succeeded',
          actorEmail: localSession.email,
          detail: 'Modo local owner',
          deviceId: adminDeviceId || undefined,
          entityId: localSession.email,
          entityType: 'admin_user',
          metadata: {
            role: localSession.role,
            sessionId: localSession.sessionId ?? '',
          },
          sessionId: localSession.sessionId,
        }).catch(() => undefined);
      } catch (error) {
        await recordAdminError(error, {
          action: 'local_admin_login_failed',
          entityId: 'Modo local',
          entityType: 'admin_user',
          screen: 'login',
          severity: 'warning',
        });
        Alert.alert('Modo local desactivado', 'Revisa las variables de entorno del modo local.');
      }
      return;
    }

    await registerLoginFailure('Modo local', 'PIN local incorrecto');
  };

  const handleLogout = async () => {
    if (adminSession) {
      await recordAdminAudit('admin_logout', 'admin_user', adminSession.email, sessionExpiryStatus.label);
    }

    await signOutAdmin();
    setAdminSession(null);
    setIsLoggedIn(false);
    setPin('');
    setAuthEmail('');
    setAuthPassword('');
  };

  useEffect(() => {
    if (!isLoggedIn || !inactivityStatus.isLocked) {
      return;
    }

    recordAdminAudit(
      'admin_session_inactivity_locked',
      'admin_user',
      adminSession?.email ?? 'admin',
      'Bloqueo automatico por inactividad',
      'high',
      {
        inactivity_ms: Date.now() - lastAdminActivityAt,
      },
    )
      .finally(async () => {
        await signOutAdmin();
        setAdminSession(null);
        setIsLoggedIn(false);
        setPin('');
        setAuthEmail('');
        setAuthPassword('');
        Alert.alert('Sesion bloqueada', 'Se cerro automaticamente por inactividad. Vuelve a iniciar sesion.');
      })
      .catch(() => undefined);
  }, [adminSession?.email, inactivityStatus.isLocked, isLoggedIn, lastAdminActivityAt]);

  const handlePasswordReset = async () => {
    if (!authEmail.trim()) {
      Alert.alert('Correo requerido', 'Ingresa el correo administrador para enviar recuperacion.');
      return;
    }

    setIsRecoveringPassword(true);

    try {
      await requestAdminPasswordReset(authEmail);
      Alert.alert('Correo enviado', 'Revisa el correo administrador para recuperar la contrasena.');
    } catch (error) {
      await recordAdminError(error, {
        action: 'password_reset_failed',
        entityId: authEmail.trim().toLowerCase(),
        entityType: 'admin_user',
        screen: 'login',
        severity: 'warning',
      });
      Alert.alert('No se pudo enviar', 'Revisa el correo o la configuracion de Supabase Auth.');
    } finally {
      setIsRecoveringPassword(false);
    }
  };

  const {
    backupRecoveryDrill,
    backupRestorePreview,
    createRecoveryPoint,
    ensureDailyAutomaticBackup,
    exportFullBackup,
    exportStockMovementsHistory,
    loadStoredBackupIntoDraft,
    persistBackupRecord,
    requestCatalogRestore,
    requestFullLocalRestore,
    runRecoveryDrill,
    validateBackupDraft,
  } = useAdminBackupRestore({
    adminCategories,
    auditEvents,
    backupImportDraft,
    backupValidation,
    canManageBackups,
    cashClosures,
    customerProfiles,
    deviceId: adminDeviceId,
    onRecordAudit: recordAdminAudit,
    orders,
    products,
    requestStrongConfirmation,
    setAdminCategories,
    setAuditEvents,
    setBackupImportDraft,
    setBackupRecords,
    setBackupValidation,
    setCashClosures,
    setCustomerProfiles,
    setOrders,
    setProductDraft,
    setProducts,
    setSelectedProductIds,
    setStockMovements,
    stockMovements,
  });

  useEffect(() => {
    if (!isLoggedIn || isLoading || !canManageBackups) {
      return;
    }

    ensureDailyAutomaticBackup(backupRecords).catch((error) =>
      recordAdminError(error, {
        action: 'automatic_backup_failed',
        entityId: 'backup',
        entityType: 'report',
        screen: activeTab,
        severity: 'warning',
      }),
    );
  }, [activeTab, backupRecords, canManageBackups, ensureDailyAutomaticBackup, isLoading, isLoggedIn]);

  const {
    adjustStock,
    applyBulkProductVisibility,
    applyBulkRestock,
    exportProductsCsv,
    importProductsCsv,
    openProductModal,
    removeProduct,
    saveProductDraft,
    toggleProductActive,
    toggleProductSelection,
    updateDraft,
  } = useAdminProductMutations({
    adminCategories,
    canCreateProducts,
    canDeleteProducts,
    canEditProductDetails,
    canEditProductPrice,
    canEditProductStock,
    canEditProductVisibility,
    canExportProducts,
    onRecordAudit: recordAdminAudit,
    persistBackupRecord,
    productCsvDraft,
    productDraft,
    products,
    requestStrongConfirmation,
    selectedProductIds,
    setProductCsvDraft,
    setProductDraft,
    setProducts,
    setSelectedProductIds,
    setStockMovements,
  });

  const canManagePurchases = canRoleAccessTab(adminRole, 'purchases');

  const selectPurchaseProduct = (productId: string) => {
    const product = products.find((item) => item.id === productId);

    if (!product) {
      return;
    }

    const latestEntry = getPurchaseEntriesForProduct(purchaseEntries, productId)[0];
    setSelectedPurchaseProductId(productId);
    setPurchaseDraft((current) => ({
      ...current,
      productId,
      supplierName: latestEntry?.supplierName ?? current.supplierName,
      unitCost: current.productId === productId && current.unitCost ? current.unitCost : String(latestEntry?.unitCost ?? product.cost ?? ''),
    }));
  };

  const updatePurchaseDraft = (field: keyof PurchaseDraft, value: string) => {
    setPurchaseDraft((current) => ({ ...current, [field]: value }));
  };

  const buildPurchaseEntryFromDraft = (status: PurchaseEntry['status']) => {
    if (!canManagePurchases) {
      Alert.alert('Accion no permitida', 'Tu rol no puede registrar compras.');
      return null;
    }

    const product = products.find((item) => item.id === purchaseDraft.productId);

    if (!product) {
      Alert.alert('Producto requerido', 'Selecciona un producto para registrar la compra.');
      return null;
    }

    const quantity = Number.parseInt(purchaseDraft.quantity, 10);
    const unitCost = Number(purchaseDraft.unitCost);

    if (purchaseDraft.quantity.trim() && (Number.isNaN(quantity) || quantity <= 0)) {
      Alert.alert('Cantidad invalida', 'Ingresa una cantidad mayor a cero.');
      return null;
    }

    if (purchaseDraft.unitCost.trim() && (Number.isNaN(unitCost) || unitCost < 0)) {
      Alert.alert('Costo invalido', 'Ingresa un costo unitario valido.');
      return null;
    }

    const commonInput = {
      expectedAt: purchaseDraft.expectedAt,
      note: purchaseDraft.note,
      product,
      quantity: Number.isNaN(quantity) ? undefined : quantity,
      supplierName: purchaseDraft.supplierName,
      unitCost: Number.isNaN(unitCost) ? undefined : unitCost,
    };

    return status === 'pending'
      ? createPendingPurchaseOrder(commonInput)
      : createPurchaseEntry(commonInput);
  };

  const refreshPurchaseEntries = async () => {
    const nextEntries = await loadPurchaseEntries();
    setPurchaseEntries(nextEntries);
    return nextEntries;
  };

  const applyReceivedPurchase = async (entry: PurchaseEntry) => {
    if (!canEditProductStock) {
      Alert.alert('Accion no permitida', 'Tu rol no puede recibir mercaderia.');
      return;
    }

    const product = products.find((item) => item.id === entry.productId);

    if (!product) {
      Alert.alert('Producto no encontrado', 'No se puede recibir una compra sin producto asociado.');
      return;
    }

    const receivedEntry = markPurchaseEntryReceived(entry, product, { unitCost: entry.unitCost });
    const nextProduct: Product = {
      ...product,
      cost: canEditProductPrice ? receivedEntry.unitCost : product.cost,
      stock: product.stock + receivedEntry.quantity,
    };
    const nextProducts = products.map((item) => (item.id === product.id ? nextProduct : item));

    setProducts(nextProducts);
    await saveProducts(nextProducts, { syncRemote: false });

    if (canEditProductPrice) {
      await saveProductPatch(nextProducts, product.id, { cost: receivedEntry.unitCost }).catch(() => undefined);
    }

    const movement = await recordStockMovement(
      {
        productId: product.id,
        productName: product.name,
        quantity: receivedEntry.quantity,
        previousStock: product.stock,
        nextStock: nextProduct.stock,
        type: 'entry',
        reason: `Compra recibida ${receivedEntry.supplierName}`,
      },
      { syncRemote: false },
    );

    setStockMovements((current) => [movement, ...current].slice(0, 80));
    await savePurchaseEntry(receivedEntry);
    await refreshPurchaseEntries();
    await recordAdminAudit(
      'purchase_received',
      'stock',
      product.id,
      `${product.name}: +${receivedEntry.quantity} de ${receivedEntry.supplierName}`,
      'normal',
      {
        purchase_id: receivedEntry.id,
        previous_unit_cost: receivedEntry.previousUnitCost ?? null,
        unit_cost: receivedEntry.unitCost,
      },
    );
  };

  const createPendingPurchase = async () => {
    const entry = buildPurchaseEntryFromDraft('pending');

    if (!entry) {
      return;
    }

    await savePurchaseEntry(entry);
    await refreshPurchaseEntries();
    setSelectedPurchaseProductId(entry.productId);
    setPurchaseDraft((current) => ({
      ...emptyPurchaseDraft,
      productId: current.productId,
      supplierName: entry.supplierName,
      unitCost: String(entry.unitCost),
    }));
    await recordAdminAudit(
      'purchase_order_created',
      'stock',
      entry.productId,
      `${entry.productName}: ${entry.quantity} pendiente con ${entry.supplierName}`,
    );
  };

  const receiveDraftPurchase = async () => {
    const entry = buildPurchaseEntryFromDraft('received');

    if (!entry) {
      return;
    }

    await applyReceivedPurchase(entry);
    setSelectedPurchaseProductId(entry.productId);
    setPurchaseDraft((current) => ({
      ...emptyPurchaseDraft,
      productId: current.productId,
      supplierName: entry.supplierName,
      unitCost: String(entry.unitCost),
    }));
  };

  const receivePendingPurchase = async (entryId: string) => {
    const entry = purchaseEntries.find((item) => item.id === entryId);

    if (!entry || entry.status !== 'pending') {
      return;
    }

    await applyReceivedPurchase(entry);
  };

  const {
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
  } = useAdminOrderMutations({
    adminRole,
    adminSession,
    cashClosures,
    customerProfiles,
    onRecordAudit: recordAdminAudit,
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
  });

  const openOperationalAlert = (alert: OperationalAlert) => {
    if (alert.kind === 'stock' || alert.kind === 'stock_critical') {
      setProductFilter('low');
      setSelectedCategoryId('all');
      setActiveTab('products');
      return;
    }

    if (alert.kind === 'outbox' || alert.kind === 'sync' || alert.kind === 'cash_difference') {
      setActiveTab('dashboard');
      return;
    }

    if (alert.kind === 'cash') {
      setCourierFilter('all');
      setOrderFilter('active');
      setPaymentFilter('Efectivo');
      setActiveTab('orders');
      return;
    }

    if (alert.kind === 'delayed') {
      setCourierFilter('all');
      setPaymentFilter('all');
      setOrderFilter('delayed');
      setActiveTab('orders');
      return;
    }

    if (alert.kind === 'pending') {
      setCourierFilter('all');
      setPaymentFilter('all');
      setOrderFilter('pending');
      setActiveTab('orders');
      return;
    }

    if (alert.kind === 'ready_unassigned') {
      setCourierFilter('unassigned');
      setPaymentFilter('all');
      setOrderFilter('ready');
      setActiveTab('orders');
      return;
    }

    if (alert.kind === 'ready') {
      setCourierFilter('all');
      setPaymentFilter('all');
      setOrderFilter('ready');
      setActiveTab('orders');
      return;
    }

    setCourierFilter('all');
    setPaymentFilter('all');
    setOrderFilter('active');
    setActiveTab('orders');
  };

  const contactCustomer = async (customer: CustomerInsight) => {
    const phone = customer.phone.startsWith('51') ? customer.phone : `51${customer.phone}`;
    const message = buildCustomerCampaignMessage({
      businessName: BUSINESS_NAME,
      customer,
      settings: promotions ?? undefined,
    });
    const url = `https://wa.me/${phone}?text=${encodeURIComponent(message)}`;

    try {
      await Linking.openURL(url);
      const profile = await markCustomerContacted({
        displayName: customer.name,
        phone: customer.phone,
      });

      setCustomerProfiles((current) => ({
        ...current,
        [profile.phone]: profile,
      }));
      await recordAdminAudit('customer_whatsapp_opened', 'report', customer.phone, customer.campaignReason);
    } catch {
      Alert.alert('No se pudo abrir WhatsApp', 'Revisa el numero del cliente e intenta nuevamente.');
    }
  };

  const shareCustomerReferral = async (customer: CustomerInsight) => {
    const phone = customer.phone.startsWith('51') ? customer.phone : `51${customer.phone}`;
    const message = buildCustomerReferralMessage({
      businessName: BUSINESS_NAME,
      customer,
    });
    const url = `https://wa.me/${phone}?text=${encodeURIComponent(message)}`;

    try {
      await Linking.openURL(url);
      await recordAdminAudit(
        'customer_referral_whatsapp_opened',
        'report',
        customer.phone,
        customer.loyalty.referralCode,
      );
    } catch {
      Alert.alert('No se pudo abrir WhatsApp', 'Revisa el numero del cliente e intenta nuevamente.');
    }
  };

  const sendBirthdayPromotion = async (customer: CustomerInsight) => {
    if (!customer.loyalty.birthdayPromotion?.active) {
      Alert.alert('Sin promo activa', 'Registra una fecha cercana al cumpleanos para enviar la promocion.');
      return;
    }

    const phone = customer.phone.startsWith('51') ? customer.phone : `51${customer.phone}`;
    const message = buildCustomerBirthdayMessage({
      businessName: BUSINESS_NAME,
      customer,
    });
    const url = `https://wa.me/${phone}?text=${encodeURIComponent(message)}`;

    try {
      await Linking.openURL(url);
      const profile = await markCustomerContacted({
        displayName: customer.name,
        phone: customer.phone,
      });

      setCustomerProfiles((current) => ({
        ...current,
        [profile.phone]: profile,
      }));
      await recordAdminAudit(
        'customer_birthday_promotion_opened',
        'promotion',
        customer.phone,
        customer.loyalty.birthdayPromotion.code,
      );
    } catch {
      Alert.alert('No se pudo abrir WhatsApp', 'Revisa el numero del cliente e intenta nuevamente.');
    }
  };

  const startCustomerCampaign = async () => {
    if (campaignCustomers.length === 0) {
      Alert.alert('Sin candidatos', 'No hay clientes marcados para campana en este momento.');
      return;
    }

    const message = buildCustomerCampaignMessage({
      businessName: BUSINESS_NAME,
      settings: promotions ?? undefined,
    });
    const url = `whatsapp://send?text=${encodeURIComponent(message)}`;

    try {
      await Linking.openURL(url);
      await recordAdminAudit(
        'customer_campaign_opened',
        'report',
        'crm-campaign',
        `${campaignCustomers.length} clientes candidatos`,
      );
    } catch {
      Alert.alert('No se pudo abrir WhatsApp', 'Puedes usar la lista de candidatos para escribirles manualmente.');
    }
  };

  const openSegmentCampaign = async (segment: CustomerCrmTag) => {
    const summary = customerMarketingSummaries.find((item) => item.segment === segment);
    const segmentCustomers = customerInsights.filter(
      (customer) => customer.tags.includes(segment) || customer.segment === segment,
    );
    const firstCustomer = segmentCustomers[0];
    const message = buildCustomerCampaignMessage({
      businessName: BUSINESS_NAME,
      customer: firstCustomer,
      settings: promotions ?? undefined,
      template: summary?.template,
    });
    const url = `whatsapp://send?text=${encodeURIComponent(message)}`;

    try {
      await Linking.openURL(url);
      await recordAdminAudit(
        'marketing_segment_campaign_opened',
        'promotion',
        segment,
        `${summary?.customerCount ?? segmentCustomers.length} clientes ${summary?.label ?? segment}`,
      );
    } catch {
      Alert.alert('No se pudo abrir WhatsApp', 'Revisa la aplicacion o usa la plantilla manualmente.');
    }
  };

  const saveCustomerInsightNote = async (customer: CustomerInsight, note: string) => {
    const profile = await saveCustomerNote({
      displayName: customer.name,
      note,
      phone: customer.phone,
    });

    setCustomerProfiles((current) => ({
      ...current,
      [profile.phone]: profile,
    }));
    await recordAdminAudit('customer_note_saved', 'report', customer.phone, note.trim() || 'Nota vacia');
  };

  const saveCustomerBirthdayDate = async (customer: CustomerInsight, birthDate: string) => {
    const normalizedBirthDate = birthDate.trim();

    if (normalizedBirthDate && !/^\d{4}-\d{2}-\d{2}$/.test(normalizedBirthDate)) {
      Alert.alert('Fecha invalida', 'Usa el formato YYYY-MM-DD para activar la promocion de cumpleanos.');
      return;
    }

    const profile = await saveCustomerBirthday({
      birthDate: normalizedBirthDate,
      displayName: customer.name,
      phone: customer.phone,
    });

    setCustomerProfiles((current) => ({
      ...current,
      [profile.phone]: profile,
    }));
    await recordAdminAudit(
      'customer_birthday_saved',
      'report',
      customer.phone,
      normalizedBirthDate || 'Cumpleanos vacio',
    );
    Alert.alert('Cumpleanos actualizado', 'La fidelizacion del cliente ya usa esta fecha.');
  };

  const {
    removeCategory,
    removeCombo,
    saveCategoryDraft,
    saveComboDraft,
    toggleComboActive,
    toggleComboProduct,
    toggleWeeklyCampaignActive,
    updateInactivePromotionField,
    togglePromotionProduct,
    updateCouponField,
    updateOfferScheduleField,
    updatePromotionField,
    updateWhatsappTemplate,
  } = useAdminPromotionsController({
    adminCategories,
    categoryDraft,
    comboDraft,
    onRecordAudit: recordAdminAudit,
    products,
    promotions,
    setAdminCategories,
    setCategoryDraft,
    setComboDraft,
    setPromotions,
  });

  const updateProfitMargin = async (value: string) => {
    setProfitMargin(value);
    await AsyncStorage.setItem(ADMIN_REPORT_MARGIN_KEY, value);
  };

  const upsertTeamMember = async (email: string, role: AdminRole) => {
    if (!canManageTeam) {
      Alert.alert('Accion no permitida', 'Tu rol no puede gestionar el equipo.');
      return;
    }

    const normalizedEmail = email.trim().toLowerCase();
    const currentMember = teamMembers.find((member) => member.email === normalizedEmail);
    const ownerCount = teamMembers.filter((member) => member.role === 'owner').length;

    if (!normalizedEmail.includes('@') || normalizedEmail.length < 6) {
      Alert.alert('Correo invalido', 'Ingresa el correo del usuario creado en Supabase Auth.');
      return;
    }

    if (adminSession?.email.toLowerCase() === normalizedEmail && role !== 'owner') {
      Alert.alert('Accion protegida', 'No puedes quitarte tu propio rol de dueno desde esta sesion.');
      return;
    }

    if (currentMember?.role === 'owner' && role !== 'owner' && ownerCount <= 1) {
      Alert.alert('Necesitas un dueno', 'Debe quedar al menos un usuario con rol dueno.');
      return;
    }

    const saveTeamMember = async () => {
      try {
        const savedMember = await saveAdminTeamMember(normalizedEmail, role);
        setTeamMembers((current) => {
          const nextMembers = current.some((member) => member.email === savedMember.email)
            ? current.map((member) => (member.email === savedMember.email ? savedMember : member))
            : [savedMember, ...current];
          const roleOrder: Record<AdminRole, number> = { owner: 0, seller: 1, cashier: 2, courier: 3, accountant: 4 };

          return nextMembers.sort((first, second) => roleOrder[first.role] - roleOrder[second.role] || first.email.localeCompare(second.email));
        });
        await recordAdminAudit(
          currentMember ? 'admin_user_updated' : 'admin_user_created',
          'admin_user',
          savedMember.email,
          roleLabels[savedMember.role],
          currentMember && currentMember.role !== savedMember.role ? 'high' : 'normal',
        );
        setTeamDraftEmail('');
        setTeamDraftRole('seller');
      } catch (error) {
        await recordAdminError(error, {
          action: currentMember ? 'admin_user_update_failed' : 'admin_user_create_failed',
          entityId: normalizedEmail,
          entityType: 'admin_user',
          screen: 'team',
          severity: 'error',
        });
        Alert.alert('No se pudo guardar', 'Revisa permisos de Supabase o intenta nuevamente.');
      }
    };

    if (currentMember && currentMember.role !== role) {
      requestStrongConfirmation({
        action: 'change_admin_role',
        detail: `${normalizedEmail}: ${roleLabels[currentMember.role]} -> ${roleLabels[role]}`,
        entityId: normalizedEmail,
        entityType: 'admin_user',
        message: 'Cambiar el rol modifica los permisos del panel para este usuario.',
        onConfirm: saveTeamMember,
        phrase: buildStrongConfirmationPhrase('change_admin_role', normalizedEmail),
        title: 'Cambiar rol admin',
      });
      return;
    }

    await saveTeamMember();
  };

  const removeTeamMember = async (member: AdminTeamMember) => {
    if (!canManageTeam) {
      Alert.alert('Accion no permitida', 'Tu rol no puede gestionar el equipo.');
      return;
    }

    const ownerCount = teamMembers.filter((teamMember) => teamMember.role === 'owner').length;

    if (adminSession?.email.toLowerCase() === member.email) {
      Alert.alert('Accion protegida', 'No puedes eliminar tu propio acceso desde esta sesion.');
      return;
    }

    if (member.role === 'owner' && ownerCount <= 1) {
      Alert.alert('Necesitas un dueno', 'Debe quedar al menos un usuario con rol dueno.');
      return;
    }

    requestStrongConfirmation({
      action: 'remove_admin_user',
      detail: `${member.email} - ${roleLabels[member.role]}`,
      entityId: member.email,
      entityType: 'admin_user',
      message: 'Este usuario perdera acceso al panel administrador.',
      onConfirm: async () => {
        try {
          await deleteAdminTeamMember(member.email);
          setTeamMembers((current) => current.filter((teamMember) => teamMember.email !== member.email));
          await recordAdminAudit('admin_user_deleted', 'admin_user', member.email, roleLabels[member.role], 'high');
        } catch (error) {
          await recordAdminError(error, {
            action: 'admin_user_delete_failed',
            entityId: member.email,
            entityType: 'admin_user',
            screen: 'team',
            severity: 'error',
          });
          Alert.alert('No se pudo quitar', 'Revisa permisos de Supabase o intenta nuevamente.');
        }
      },
      phrase: buildStrongConfirmationPhrase('remove_admin_user', member.email),
      title: 'Quitar acceso admin',
    });
  };

  const renderLogin = () => (
    <LoginModule
      authEmail={authEmail}
      authPassword={authPassword}
      handleLogin={handleLogin}
      handlePasswordReset={handlePasswordReset}
      isAuthenticating={isAuthenticating}
      isRecoveringPassword={isRecoveringPassword}
      localAdminEnabled={localAdminEnabled}
      loginAttemptAlertActive={loginAttemptAlertActive}
      loginLockStatus={loginLockStatus}
      pin={pin}
      setAuthEmail={setAuthEmail}
      setAuthPassword={setAuthPassword}
      setPin={setPin}
      styles={styles}
      useSupabaseAuth={useSupabaseAuth}
    />
  );

  const requestCloseCashDay = () => {
    if (!canManageCash) {
      Alert.alert('Accion no permitida', 'Tu rol no puede cerrar caja.');
      return;
    }

    requestStrongConfirmation({
      action: 'close_cash_day',
      detail: `${cashClosurePreview.businessDate} - esperado ${formatCurrency(cashClosurePreview.expectedTotal)}`,
      entityId: cashClosurePreview.businessDate,
      entityType: 'report',
      message: 'El cierre bloquea la caja del dia y deja una huella en la bitacora critica.',
      onConfirm: closeCashDay,
      phrase: buildStrongConfirmationPhrase('close_cash_day', cashClosurePreview.businessDate),
      title: 'Cerrar caja diaria',
    });
  };

  const dashboardModuleProps = {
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
    expensesToday: todayExpenses,
    cashShiftOpeningNote,
    cashShifts,
    closeCashDay: requestCloseCashDay,
    contactOrderCustomer,
    criticalStockProducts,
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
    lowStockProducts,
    stockRiskProducts,
    openOperationalAlert,
    openProductModal,
    operationalAlerts,
    operationalAlertAcknowledgements: operationalHealthRemoteSnapshot.operationalAlertAcknowledgements,
    operationalAlertHistory,
    operationalHealthSummary,
    operationalHealthRuns: operationalHealthRemoteSnapshot.operationalHealthRuns,
    operationalIncidentCenter,
    operationalNotifications,
    operationalQueue,
    orders,
    outboxEntries,
    paymentReconciliationReport,
    paymentSummary,
    products,
    privacyRetentionPolicy: DEFAULT_PRIVACY_RETENTION_POLICY,
    privacyRetentionSummary,
    realtimeStatus,
    resolvingOutboxId,
    openCashShift,
    onRefreshOperationalHealth: refreshOperationalHealth,
    onSaveOperationalAlertStatus: saveOperationalAlertStatus,
    onSendExternalNotification: sendNotificationExternal,
    runPrivacyRetentionCleanupNow,
    retryQueuedOrdersNow,
    setActiveTab,
    setCashCloseNote,
    setCashCountDraft,
    setCashDifferenceReason,
    setExpenseDraft: updateExpenseDraft,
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
    sendingExternalAlertId,
    sortedOrders,
    statusCounts,
    stockMovements,
    syncDiagnostics,
    syncEvents,
    topProducts,
    updateOrderStatus,
  } satisfies DashboardModuleProps;

  const productsModuleProps = {
    adjustStock,
    adminCategories,
    applyBulkProductVisibility,
    applyBulkRestock,
    canCreateProducts,
    canDeleteProducts,
    canEditProductStock,
    canEditProductVisibility,
    canExportProducts,
    canManageCatalog,
    cashCloseStats,
    categoryCounts,
    dashboardStats,
    delayedOrders,
    exportProductsCsv,
    filteredOrders,
    filteredProducts,
    importProductsCsv,
    inventoryReconciliation,
    isReconcilingInventory,
    lowStockProducts,
    openProductModal,
    orders,
    paginatedProducts,
    productCsvDraft,
    productFilter,
    products,
    productSearchTerm,
    productSort,
    refreshInventoryReconciliation,
    remoteProductSnapshots,
    removeProduct,
    selectedCategoryId,
    selectedProductIds,
    setOrderFilter,
    setProductCsvDraft,
    setProductFilter,
    setProductPage,
    setProductSearchTerm,
    setProductSort,
    setSelectedCategoryId,
    setSelectedProductHistoryId,
    statusCounts,
    stockRiskProducts,
    toggleProductActive,
    toggleProductSelection,
  } satisfies ProductsContainerProps;

  const purchasesModuleProps = {
    canManagePurchases,
    draft: purchaseDraft,
    entries: purchaseEntries,
    onChangeDraft: updatePurchaseDraft,
    onCreatePending: createPendingPurchase,
    onReceiveDraft: receiveDraftPurchase,
    onReceiveEntry: receivePendingPurchase,
    onSelectProduct: selectPurchaseProduct,
    products,
    selectedProductId: selectedPurchaseProductId,
  } satisfies PurchasesModuleProps;

  const ordersModuleProps = {
    adminRole,
    assignOrderCourier,
    cashCloseStats,
    contactOrderCustomer,
    courierFilter,
    courierMembers,
    dashboardStats,
    delayedOrders,
    filteredOrders,
    loadAdminOrderCourierHistory,
    loadAdminOrderPaymentHistory,
    loadAdminOrders,
    loadAdminOrderStatusHistory,
    loadOrderClaims,
    loadOrderPreparations,
    orderAuditEventsByOrderId,
    orderCourierHistoryByOrderId,
    orderDateFilter,
    orderFilter,
    orderLifecycle,
    orderPaymentHistoryByOrderId,
    orderClaimSummary,
    orderClaims,
    orderClaimsByOrderId: groupedOrderClaimsByOrderId,
    orderPreparationByOrderId,
    preparationQualityReport,
    orders,
    orderSearchTerm,
    orderStatusHistoryByOrderId,
    orderStockMovementsByOrderId,
    paginatedOrders,
    paymentFilter,
    paymentMethods,
    paymentReconciliationReport,
    markOrderOnTheWay,
    recordDeliveryIssue,
    registerOrderClaim,
    saveOrderPreparationChecklist,
    setCourierFilter,
    setIsLoading,
    setOrderCourierHistory,
    setOrderClaims,
    setOrderPreparations,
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
    changeOrderClaimStatus,
    updateOrderInternalNote,
    updateOrderPaymentStatus,
    updateOrderStatus,
  } satisfies OrdersContainerProps;

  const customersModuleProps = {
    campaignCustomers,
    contactCustomer,
    customerCrmStats,
    CustomerCard,
    customerInsights,
    customerSearchTerm,
    customerSegmentFilter,
    EmptyAdminState,
    filteredCustomers,
    MessageCircle,
    saveCustomerBirthdayDate,
    saveCustomerInsightNote,
    ScrollView,
    setCustomerSearchTerm,
    setCustomerSegmentFilter,
    sendBirthdayPromotion,
    shareCustomerReferral,
    startCustomerCampaign,
    styles,
    View,
  } satisfies CustomersModuleProps;

  const reportsModuleProps = {
    AdminField,
    appErrorEvents,
    auditEvents,
    AuditTrailPanel,
    BarChart3,
    canViewReports,
    Clock3,
    CreditCard,
    DollarSign,
    Download,
    EmptyAdminState,
    exportReport,
    formatCurrency,
    formatOrderDate,
    generateReportSnapshot,
    OrderCalendarPanel,
    paymentSummary,
    PaymentSummaryPanel,
    Pressable,
    profitMargin,
    reportEndDate,
    reportGeneratedAt,
    ReportProductsPanel,
    reportSnapshot,
    reportStartDate,
    ScrollView,
    setReportEndDate,
    setReportStartDate,
    ShoppingBag,
    styles,
    Text,
    TrendingUp,
    updateProfitMargin,
    View,
  } satisfies ReportsModuleProps;

  const renderDashboard = () => <DashboardModule {...dashboardModuleProps} />;

  const renderProducts = () => <ProductsContainer {...productsModuleProps} />;

  const renderPurchases = () => <PurchasesModule {...purchasesModuleProps} />;

  const renderOrders = () => <OrdersContainer {...ordersModuleProps} />;

  const renderCustomers = () => <CustomersModule {...customersModuleProps} />;

  const renderPromotions = () => (
    <PromotionsModule
      AdminField={AdminField}
      adminCategories={adminCategories}
      canManagePromotions={canManagePromotions}
      categoryDraft={categoryDraft}
      comboDraft={comboDraft}
      customerMarketingSummaries={customerMarketingSummaries}
      EmptyAdminState={EmptyAdminState}
      loading={<AdminLoadingState />}
      openSegmentCampaign={openSegmentCampaign}
      products={products}
      promotions={promotions}
      removeCategory={removeCategory}
      removeCombo={removeCombo}
      saveCategoryDraft={saveCategoryDraft}
      saveComboDraft={saveComboDraft}
      setCategoryDraft={setCategoryDraft}
      setComboDraft={setComboDraft}
      styles={styles}
      toggleComboActive={toggleComboActive}
      toggleComboProduct={toggleComboProduct}
      togglePromotionProduct={togglePromotionProduct}
      toggleWeeklyCampaignActive={toggleWeeklyCampaignActive}
      updateInactivePromotionField={updateInactivePromotionField}
      updateCouponField={updateCouponField}
      updateOfferScheduleField={updateOfferScheduleField}
      updatePromotionField={updatePromotionField}
      updateWhatsappTemplate={updateWhatsappTemplate}
      weeklyMarketingCalendar={weeklyMarketingCalendar}
    />
  );

  const renderTeam = () => (
    <TeamModule
      AdminField={AdminField}
      canManageTeam={canManageTeam}
      currentAdminEmail={adminSession?.email}
      EmptyAdminState={EmptyAdminState}
      removeTeamMember={removeTeamMember}
      setTeamDraftEmail={setTeamDraftEmail}
      setTeamDraftRole={setTeamDraftRole}
      styles={styles}
      teamDraftEmail={teamDraftEmail}
      teamDraftRole={teamDraftRole}
      teamMembers={teamMembers}
      upsertTeamMember={upsertTeamMember}
    />
  );

  const renderBackupCenter = () => (
    <BackupModule
      AdminField={AdminField}
      backupImportDraft={backupImportDraft}
      backupRecords={backupRecords}
      backupRecoveryDrill={backupRecoveryDrill}
      backupRestorePreview={backupRestorePreview}
      backupValidation={backupValidation}
      canManageBackups={canManageBackups}
      cashClosures={cashClosures}
      createRecoveryPoint={createRecoveryPoint}
      customerProfiles={customerProfiles}
      EmptyAdminState={EmptyAdminState}
      exportFullBackup={exportFullBackup}
      exportStockMovementsHistory={exportStockMovementsHistory}
      formatOrderDate={formatOrderDate}
      loadStoredBackupIntoDraft={loadStoredBackupIntoDraft}
      orders={orders}
      products={products}
      requestCatalogRestore={requestCatalogRestore}
      requestFullLocalRestore={requestFullLocalRestore}
      runRecoveryDrill={runRecoveryDrill}
      setBackupImportDraft={setBackupImportDraft}
      setBackupValidation={setBackupValidation}
      stockMovements={stockMovements}
      styles={styles}
      validateBackupDraft={validateBackupDraft}
    />
  );

  const renderReports = () => <ReportsModule {...reportsModuleProps} />;

  if (!isLoggedIn) {
    return renderLogin();
  }

  return (
    <SafeAreaView style={styles.safeArea} onTouchStart={markAdminActivity}>
      <StatusBar style="dark" />
      <View style={styles.appShell}>
        <View style={styles.topBar}>
          <View style={styles.logoMark}>
            <Store color="#ffffff" size={21} strokeWidth={2.4} />
          </View>
          <View style={styles.topCopy}>
            <Text style={styles.topTitle}>Mayda Admin</Text>
            <Text numberOfLines={1} style={styles.topSubtitle}>
              {isLoading
                ? 'Cargando...'
                : adminSession?.mode === 'supabase'
                  ? `${roleLabels[adminRole]}: ${adminSession.email}`
                  : `Panel local - ${roleLabels[adminRole]}`}
            </Text>
            <Text numberOfLines={1} style={[styles.sessionExpiryText, sessionExpiryStatus.isExpired && styles.sessionExpiryTextDanger]}>
              {sessionExpiryStatus.label} · {inactivityStatus.label}
            </Text>
          </View>
          <Pressable style={styles.logoutButton} onPress={handleLogout}>
            <Text style={styles.logoutText}>Salir</Text>
          </Pressable>
        </View>

        <View style={styles.content}>
          <AdminModuleHost
            activeTab={activeTab}
            isLoading={isLoading}
            loading={<AdminLoadingState />}
            renderers={{
              backup: renderBackupCenter,
              customers: renderCustomers,
              dashboard: renderDashboard,
              orders: renderOrders,
              products: renderProducts,
              purchases: renderPurchases,
              promotions: renderPromotions,
              reports: renderReports,
              team: renderTeam,
            }}
          />
        </View>

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          style={styles.tabBarScroller}
          contentContainerStyle={styles.tabBar}
        >
          <AdminTabButton
            active={activeTab === 'dashboard'}
            icon={<LayoutDashboard color={activeTab === 'dashboard' ? '#ffffff' : '#64748b'} size={17} />}
            label="Inicio"
            testID="admin-tab-dashboard"
            onPress={() => setActiveTab('dashboard')}
          />
          {canRoleAccessTab(adminRole, 'products') ? (
            <AdminTabButton
              active={activeTab === 'products'}
              icon={<Package color={activeTab === 'products' ? '#ffffff' : '#64748b'} size={17} />}
              label="Productos"
              testID="admin-tab-products"
              onPress={() => setActiveTab('products')}
            />
          ) : null}
          {canRoleAccessTab(adminRole, 'purchases') ? (
            <AdminTabButton
              active={activeTab === 'purchases'}
              icon={<PackageCheck color={activeTab === 'purchases' ? '#ffffff' : '#64748b'} size={17} />}
              label="Compras"
              testID="admin-tab-purchases"
              onPress={() => setActiveTab('purchases')}
            />
          ) : null}
          <AdminTabButton
            active={activeTab === 'orders'}
            icon={<ShoppingBag color={activeTab === 'orders' ? '#ffffff' : '#64748b'} size={17} />}
            label="Pedidos"
            testID="admin-tab-orders"
            onPress={() => setActiveTab('orders')}
          />
          {canRoleAccessTab(adminRole, 'customers') ? (
            <AdminTabButton
              active={activeTab === 'customers'}
              icon={<MessageCircle color={activeTab === 'customers' ? '#ffffff' : '#64748b'} size={17} />}
              label="Clientes"
              testID="admin-tab-customers"
              onPress={() => setActiveTab('customers')}
            />
          ) : null}
          {canRoleAccessTab(adminRole, 'promotions') ? (
            <AdminTabButton
              active={activeTab === 'promotions'}
              icon={<Tag color={activeTab === 'promotions' ? '#ffffff' : '#64748b'} size={17} />}
              label="Promos"
              testID="admin-tab-promotions"
              onPress={() => setActiveTab('promotions')}
            />
          ) : null}
          {canRoleAccessTab(adminRole, 'reports') ? (
            <AdminTabButton
              active={activeTab === 'reports'}
              icon={<BarChart3 color={activeTab === 'reports' ? '#ffffff' : '#64748b'} size={17} />}
              label="Reportes"
              testID="admin-tab-reports"
              onPress={() => setActiveTab('reports')}
            />
          ) : null}
          {canRoleAccessTab(adminRole, 'backup') ? (
            <AdminTabButton
              active={activeTab === 'backup'}
              icon={<ReceiptText color={activeTab === 'backup' ? '#ffffff' : '#64748b'} size={17} />}
              label="Respaldo"
              testID="admin-tab-backup"
              onPress={() => setActiveTab('backup')}
            />
          ) : null}
          {canRoleAccessTab(adminRole, 'team') ? (
            <AdminTabButton
              active={activeTab === 'team'}
              icon={<Users color={activeTab === 'team' ? '#ffffff' : '#64748b'} size={17} />}
              label="Equipo"
              testID="admin-tab-team"
              onPress={() => setActiveTab('team')}
            />
          ) : null}
        </ScrollView>
      </View>

      <ProductModal
        canEditPrice={canEditProductPrice}
        canEditStock={canEditProductStock}
        canEditVisibility={canEditProductVisibility}
        categories={adminCategories}
        draft={productDraft}
        onChange={updateDraft}
        onClose={() => setProductDraft(null)}
        onSave={saveProductDraft}
      />
      <ProductHistoryModal
        movements={selectedProductHistory.movements}
        product={selectedProductHistory.product}
        visible={selectedProductHistoryId !== null}
        onClose={() => setSelectedProductHistoryId(null)}
      />
      <StrongConfirmationModal
        input={strongConfirmationInput}
        request={strongConfirmation}
        onChangeInput={setStrongConfirmationInput}
        onClose={closeStrongConfirmation}
        onConfirm={confirmStrongAction}
      />
    </SafeAreaView>
  );
}
