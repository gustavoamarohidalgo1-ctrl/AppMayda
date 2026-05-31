import {
  BarChart3,
  Clock3,
  CreditCard,
  Download,
  DollarSign,
  MessageCircle,
  ShoppingBag,
  TrendingUp,
} from 'lucide-react-native';
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Alert,
  Linking,
  Pressable,
  ScrollView,
  Text,
  View,
} from 'react-native';

import { AuditTrailPanel } from './components/AuditTrailPanel';
import { OrdersContainer, type OrdersContainerProps } from './containers/OrdersContainer';
import { ProductsContainer, type ProductsContainerProps } from './containers/ProductsContainer';
import {
  ADMIN_LOGIN_LOCK_STORAGE_KEY,
  ADMIN_REPORT_MARGIN_KEY,
  DEFAULT_PROFIT_MARGIN,
  emptyPurchaseDraft,
  formatObservabilityTime,
  paymentMethods,
  recordAdminBoundaryError,
  toBadgeTone,
} from './adminAppSupport';
import { BackupModule } from './modules/BackupModule';
import { CustomersModule, type CustomersModuleProps } from './modules/CustomersModule';
import { DashboardModule, type DashboardModuleProps } from './modules/DashboardModule';
import { FinancialReconciliationModule, type FinancialReconciliationModuleProps } from './modules/FinancialReconciliationModule';
import { LoginModule } from './modules/LoginModule';
import { PosModule } from './modules/PosModule';
import { PromotionsModule } from './modules/PromotionsModule';
import { PurchasesModule, type PurchasesModuleProps } from './modules/PurchasesModule';
import { ReportsModule, type ReportsModuleProps } from './modules/ReportsModule';
import { TeamModule } from './modules/TeamModule';
import { styles } from './styles/adminStyles';
import { useAdminDashboard } from './hooks/useAdminDashboard';
import { useAdminDataBootstrap } from './hooks/useAdminDataBootstrap';
import { useAdminExports } from './hooks/useAdminExports';
import { useAdminCustomersDomain } from './hooks/useAdminCustomersDomain';
import { useAdminFinanceDomain } from './hooks/useAdminFinanceDomain';
import { useAdminOrderMutations } from './hooks/useAdminOrderMutations';
import { useAdminOrdersDomain } from './hooks/useAdminOrdersDomain';
import { useAdminProductMutations } from './hooks/useAdminProductMutations';
import { useAdminProductsDomain } from './hooks/useAdminProductsDomain';
import { useAdminReportsDomain } from './hooks/useAdminReportsDomain';
import {
  emptyCategoryDraft,
  emptyComboDraft,
  useAdminPromotionsController,
} from './hooks/useAdminPromotionsController';
import { useAdminBackupRestore } from './hooks/useAdminBackupRestore';
import { useAdminSession } from './hooks/useAdminSession';
import { useCashCloseController } from './hooks/useCashCloseController';
import { useAdminActionBus } from './hooks/useAdminActionBus';
import { useAdminApprovalInbox } from './hooks/useAdminApprovalInbox';
import { useAdminOperationalHealth } from './hooks/useAdminOperationalHealth';
import { formatStoreScopeLabel, useAdminStoreScope } from './hooks/useAdminStoreScope';
import { useScopedAdminData } from './hooks/useScopedAdminData';
import { useStrongConfirmationController } from './hooks/useStrongConfirmationController';
import { AdminDataProvider, type AdminObservabilityState } from './shell/AdminDataProvider';
import { AdminShell } from './shell/AdminShell';
import { AdminSessionProvider } from './shell/AdminSessionProvider';
import {
  AdminDomainStoresProvider,
  type AdminDomainStores,
} from './stores/AdminDomainStores';
import { LOCAL_ADMIN_PIN } from '@appmayda/shared/admin';
import { BUSINESS_NAME } from '@appmayda/shared/admin';
import {
  categories as fallbackCategories,
  saveProductPatch,
  saveProducts,
} from '@appmayda/shared/catalog';
import { useNetworkStatus } from '@appmayda/shared/admin';
import type { Category, Product, RemoteProductSnapshot } from '@appmayda/shared/admin';
import { formatCurrency } from '@appmayda/shared/admin';
import {
  recordAuditEvent,
  type AuditEntityType,
  type AuditEvent,
} from '@appmayda/shared/admin';
import {
  AppErrorBoundary,
  APPMAYDA_APP_VERSION,
  appConfig,
  createFeatureFlagReport,
  recordAppErrorEvent,
  type AppErrorEvent,
  type FeatureFlagKey,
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
  buildPickPackDispatchReport,
  buildPreparationQualityReport,
  groupOrderClaimsByOrderId,
  type OrderClaim,
  type PickPackDispatchReport,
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
  saveInventoryLot,
  type PurchaseEntry,
} from '@appmayda/shared/admin';
import { type PromotionSettings } from '@appmayda/shared/catalog';
import { type StoredAdminBackupRecord } from '@appmayda/shared/admin';
import { type AdminBackupValidation } from '@appmayda/shared/admin';
import {
  roleLabels,
  type AdminPermissionOverride,
  type AdminPresence,
  type AdminPresenceCenter,
  type AdminRecordLock,
  type AdminRemoteConfig,
  type AdminTab,
} from '@appmayda/shared/admin';
import {
  ALL_STORES_SCOPE_ID,
  buildActionComplianceReport,
  buildAdvancedInventoryReport,
  buildAdvancedOrderQualityReport,
  buildAdvancedPromotionReport,
  buildAdminSecurityGovernanceReport,
  buildCatalogQualityReport,
  buildCampaignAttributionReport,
  buildChannelCostCenterReport,
  buildCompetitivePricingReport,
  buildBusinessHealthScoreReport,
  buildCustomerBirthdayMessage,
  buildCustomerCampaignMessage,
  buildCriticalApprovalRequirement,
  buildDemandForecastReport,
  buildDailyEmergencyModeReport,
  buildCustomerReferralMessage,
  buildGoalsBonusesReport,
  buildIntelligentPurchasingReport,
  buildInventoryBatchExpiryReport,
  buildInternalNotificationCenter,
  buildAdminPresenceCenter,
  buildAdminRemoteConfigSummary,
  buildReportSnapshotHistory,
  createInventoryLotFromPurchase,
  createAdminPresence,
  createAdminRecordLock,
  defaultAdminRemoteConfig,
  findActiveRecordLock,
  getRecordLockWarning,
  buildSmartPurchasePlan,
  EXPECTED_SCHEMA_MIGRATION_VERSION,
  buildOperationalAlertHistory,
  buildOperationalHealthSummary,
  buildOperationalIncidentCenter,
  buildOperationalNotifications,
  buildOperationalAnomalyReport,
  buildOperationalEventLedgerReport,
  buildOperationsCommandCenter,
  buildOperationalDecisionSimulationReport,
  buildOperationalTasksReport,
  buildOperationalSlaReport,
  buildOptimalAssortmentReport,
  buildDeceptiveProductsReport,
  buildDangerousDiscountControlReport,
  buildDecisionCashProjectionReport,
  buildDependencyRiskReport,
  buildDormantProductsReport,
  buildHiddenLossCenterReport,
  buildLikelyReorderCustomerReport,
  buildOperationalComplianceMonitorReport,
  buildOwnerWeeklySummaryReport,
  buildProductMarginHistoryReport,
  buildProfitableComboSuggestionReport,
  buildPromotionResultControlReport,
  buildProductTrafficLightReport,
  buildRecurringClaimsReport,
  buildRiskyOrderDetectorReport,
  buildSensitiveChangeAuditReport,
  buildSmartDayCloseReport,
  buildSmartPricingControlReport,
  buildSupplierEarlyWarningReport,
  buildSupplierProductComparatorReport,
  buildTeamActionRankingReport,
  buildTomorrowAgendaReport,
  buildTrappedCashMapReport,
  buildVipCustomerPanelReport,
  buildWeeklyCashPredictionReport,
  buildOfflineFirstReport,
  buildLossShrinkageReport,
  buildOwnerDecisionBookReport,
  buildMultiStoreOperationsReport,
  buildStoreRiskMapReport,
  buildPendingDecisionCenterReport,
  buildProductCategoryProfitabilityReport,
  buildPricingGuardReport,
  buildPromotionExperimentReport,
  buildProcureToPayReport,
  buildPostMortemReport,
  buildReturnsRefundsReport,
  buildRoleOperationsReport,
  buildSalesCatalogHealthReport,
  buildOwnerReplenishmentReport,
  buildProjectedCashFlowReport,
  buildExecutiveDataWarehouseReport,
  buildSunatComplianceReport,
  buildSupplier360Report,
  buildSupplierPayableReport,
  buildStaffPlanningReport,
  buildOrderSupport360Report,
  buildSupportCenterReport,
  buildOwnerDailyAssistantReport,
  buildStockoutPredictionReport,
  buildTodayActionCenterReport,
  DEFAULT_STORE_ID,
  DEFAULT_PRIVACY_RETENTION_POLICY,
  normalizeStoreId,
  acquireAdminRecordLock,
  createAndSaveReportSnapshot,
  releaseAdminRecordLock,
  upsertAdminPresence,
  evaluatePromotionMarginGuard,
  runPrivacyRetentionCleanup as runPrivacyRetentionCleanupService,
  type AdvancedPromotionReport,
  type ActionComplianceReport,
  type AdvancedInventoryReport,
  type AdvancedOrderQualityReport,
  type CatalogQualityReport,
  type CampaignAttributionReport,
  type ChannelCostCenterReport,
  type CompetitivePricingReport,
  type BusinessHealthScoreReport,
  type DemandForecastReport,
  type DailyEmergencyModeReport,
  type ExecutiveBiReport,
  type GoalsBonusesReport,
  type IntelligentPurchasingReport,
  type InventoryBatchExpiryReport,
  type InternalNotificationCenter,
  type AdminRemoteConfigSummary,
  type AdminSecurityGovernanceReport,
  type OperationalAlertHistoryItem,
  type OperationalAnomalyReport,
  type OperationalEventLedgerReport,
  type OperationalHealthSummary,
  type OperationalIncidentCenter,
  type OfflineFirstReport,
  type OperationalDecisionSimulationReport,
  type DeceptiveProductsReport,
  type DangerousDiscountControlReport,
  type DecisionCashProjectionReport,
  type DependencyRiskReport,
  type DormantProductsReport,
  type HiddenLossCenterReport,
  type LikelyReorderCustomerReport,
  type OperationalNotification,
  type OperationalComplianceMonitorReport,
  type OperationalTasksReport,
  type OperationalSlaReport,
  type OptimalAssortmentReport,
  type OperationsCommandCenter,
  type LossShrinkageReport,
  type OwnerDecisionBookReport,
  type OwnerWeeklySummaryReport,
  type ProductMarginHistoryReport,
  type ProfitableComboSuggestionReport,
  type PromotionResultControlReport,
  type ProductTrafficLightReport,
  type RecurringClaimsReport,
  type RiskyOrderDetectorReport,
  type SensitiveChangeAuditReport,
  type SmartDayCloseReport,
  type SmartPricingControlReport,
  type SupplierEarlyWarningReport,
  type SupplierProductComparatorReport,
  type TeamActionRankingReport,
  type TomorrowAgendaReport,
  type TrappedCashMapReport,
  type VipCustomerPanelReport,
  type WeeklyCashPredictionReport,
  type OwnerDailyAssistantReport,
  type OwnerReplenishmentDecision,
  type MultiStoreOperationsReport,
  type PendingDecisionCenterReport,
  type PostMortemReport,
  type PricingGuardReport,
  type ProductCategoryProfitabilityReport,
  type ProjectedCashFlowReport,
  type ProcureToPayReport,
  type PrivacyRetentionCleanupSummary,
  type ReportSnapshot,
  type ReportSnapshotHistory,
  type PromotionExperimentReport,
  type PromotionMarginGuardReport,
  type ReturnsRefundsReport,
  type RoleOperationsReport,
  type SalesCatalogHealthReport,
  type SmartPurchasePlan,
  type OwnerReplenishmentReport,
  type StaffPlanningReport,
  type Supplier360Report,
  type SunatComplianceReport,
  type SupplierPayableReport,
  type Support360Report,
  type SupportCenterReport,
  type StoreRiskMapReport,
  type StockoutPredictionReport,
  type TodayActionCenterReport,
} from '@appmayda/shared/admin';
import type { CustomerCrmTag } from '@appmayda/shared/admin';
import type { AppBadgeTone } from '@appmayda/shared/components/ui';
import {
  buildStrongConfirmationPhrase,
  clearAdminLoginLock,
  createAdminSessionMetadata,
  getAdminInactivityStatus,
  getAdminLoginLockStatus,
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
  ProductDraft,
  PurchaseDraft,
  RealtimeStatus,
} from './types/admin';

function AdminAppContent() {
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
  const [selectedStoreId, setSelectedStoreId] = useState(ALL_STORES_SCOPE_ID);
  const [adminCategories, setAdminCategories] = useState<Category[]>(fallbackCategories);
  const [products, setProducts] = useState<Product[]>([]);
  const [orders, setOrders] = useState<AdminOrder[]>([]);
  const [orderStatusHistory, setOrderStatusHistory] = useState<AdminOrderStatusHistoryEvent[]>([]);
  const [orderCourierHistory, setOrderCourierHistory] = useState<AdminOrderCourierHistoryEvent[]>([]);
  const [orderPaymentHistory, setOrderPaymentHistory] = useState<AdminOrderPaymentHistoryEvent[]>([]);
  const [orderClaims, setOrderClaims] = useState<OrderClaim[]>([]);
  const [orderPreparations, setOrderPreparations] = useState<OrderPreparationRecord[]>([]);
  const [teamMembers, setTeamMembers] = useState<AdminTeamMember[]>([]);
  const [adminPermissionOverrides, setAdminPermissionOverrides] = useState<AdminPermissionOverride[]>([]);
  const [adminPresences, setAdminPresences] = useState<AdminPresence[]>([]);
  const [adminRecordLocks, setAdminRecordLocks] = useState<AdminRecordLock[]>([]);
  const [adminRemoteConfigs, setAdminRemoteConfigs] = useState<AdminRemoteConfig[]>([]);
  const [stockMovements, setStockMovements] = useState<StockMovement[]>([]);
  const [remoteProductSnapshots, setRemoteProductSnapshots] = useState<RemoteProductSnapshot[]>([]);
  const [reportSnapshots, setReportSnapshots] = useState<ReportSnapshot[]>([]);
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
  const [productCsvDraft, setProductCsvDraft] = useState('');
  const [teamDraftEmail, setTeamDraftEmail] = useState('');
  const [teamDraftRole, setTeamDraftRole] = useState<AdminRole>('seller');
  const [teamDraftStoreId, setTeamDraftStoreId] = useState(DEFAULT_STORE_ID);
  const [categoryDraft, setCategoryDraft] = useState<CategoryDraft>(emptyCategoryDraft);
  const [comboDraft, setComboDraft] = useState<ComboDraft>(emptyComboDraft);
  const [productDraft, setProductDraft] = useState<ProductDraft | null>(null);
  const [activeProductLock, setActiveProductLock] = useState<AdminRecordLock | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isAuthenticating, setIsAuthenticating] = useState(false);
  const [isRecoveringPassword, setIsRecoveringPassword] = useState(false);
  const [isRetryingSync, setIsRetryingSync] = useState(false);
  const [isRunningPrivacyRetention, setIsRunningPrivacyRetention] = useState(false);
  const [privacyRetentionSummary, setPrivacyRetentionSummary] = useState<PrivacyRetentionCleanupSummary | null>(null);
  const [resolvingOutboxId, setResolvingOutboxId] = useState<string | null>(null);
  const [realtimeStatus, setRealtimeStatus] = useState<RealtimeStatus>('disabled');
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
    canAccessTab,
    localAdminEnabled,
    loginLockStatus,
    sessionExpiryStatus,
    useSupabaseAuth,
  } = useAdminSession({
    adminSession,
    loginLockState,
    permissionOverrides: adminPermissionOverrides,
    sessionClock,
  });
  const inactivityStatus = getAdminInactivityStatus(lastAdminActivityAt, sessionClock);
  const loginAttemptAlertActive = shouldRaiseAdminLoginAttemptAlert(loginLockStatus);
  const markAdminActivity = useCallback(() => {
    if (isLoggedIn) {
      setLastAdminActivityAt(Date.now());
    }
  }, [isLoggedIn]);
  const {
    canUseGlobalStoreScope,
    effectiveStoreId,
    isGlobalStoreScope,
    selectedStoreLabel,
    storeOptions,
  } = useAdminStoreScope({
    adminRole,
    cashClosures,
    operatingExpenses,
    orders,
    products,
    purchaseEntries,
    selectedStoreId,
    sessionStoreId: adminSession?.storeId,
    setSelectedStoreId,
    stockMovements,
    teamMembers,
  });
  const activeAdminRemoteConfig = useMemo<AdminRemoteConfig>(
    () =>
      adminRemoteConfigs.find((config) => normalizeStoreId(config.storeId) === normalizeStoreId(effectiveStoreId)) ??
      adminRemoteConfigs.find((config) => normalizeStoreId(config.storeId) === DEFAULT_STORE_ID) ??
      defaultAdminRemoteConfig(effectiveStoreId),
    [adminRemoteConfigs, effectiveStoreId],
  );

  useEffect(() => {
    const assignableStoreIds = new Set(
      storeOptions
        .filter((store) => store.id !== ALL_STORES_SCOPE_ID)
        .map((store) => normalizeStoreId(store.id)),
    );

    if (!assignableStoreIds.has(normalizeStoreId(teamDraftStoreId))) {
      setTeamDraftStoreId(effectiveStoreId);
    }
  }, [effectiveStoreId, storeOptions, teamDraftStoreId]);

  const {
    visibleAuditEvents,
    visibleCashClosures,
    visibleOperatingExpenses,
    visibleOrderClaims,
    visibleOrderCourierHistory,
    visibleOrderPaymentHistory,
    visibleOrderPreparations,
    visibleOrders,
    visibleOrderStatusHistory,
    visibleProducts,
    visiblePurchaseEntries,
    visibleRemoteProductSnapshots,
    visibleStockMovements,
    visibleTeamMembers,
  } = useScopedAdminData({
    auditEvents,
    cashClosures,
    effectiveStoreId,
    isGlobalStoreScope,
    operatingExpenses,
    orderClaims,
    orderCourierHistory,
    orderPaymentHistory,
    orderPreparations,
    orders,
    orderStatusHistory,
    products,
    purchaseEntries,
    remoteProductSnapshots,
    stockMovements,
    teamMembers,
  });
  useEffect(() => {
    if (!isLoggedIn || !adminSession?.email) {
      return undefined;
    }

    let cancelled = false;
    const publishPresence = async () => {
      const presence = createAdminPresence({
        activeTab,
        adminEmail: adminSession.email,
        adminName: adminSession.email,
        deviceId: adminDeviceId || undefined,
        lastSeenAt: new Date().toISOString(),
        role: adminRole,
        sessionId: adminSession.sessionId,
        status: inactivityStatus.isLocked ? 'idle' : 'active',
        storeId: effectiveStoreId,
      });
      const nextPresences = await upsertAdminPresence(presence);

      if (!cancelled) {
        setAdminPresences(nextPresences);
      }
    };

    publishPresence().catch(() => undefined);
    const timer = setInterval(() => {
      publishPresence().catch(() => undefined);
    }, 30000);

    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [
    activeTab,
    adminDeviceId,
    adminRole,
    adminSession?.email,
    adminSession?.sessionId,
    effectiveStoreId,
    inactivityStatus.isLocked,
    isLoggedIn,
  ]);
  const {
    generateReportSnapshot,
    generateReportSnapshotAsync,
    isGeneratingReport,
    profitMargin,
    reportEndDate,
    reportGeneratedAt,
    reportMarginValue,
    reportSnapshot,
    reportSnapshotSource,
    reportStartDate,
    setProfitMargin,
    setReportEndDate,
    setReportStartDate,
    updateProfitMargin,
  } = useAdminReportsDomain({
    defaultProfitMargin: DEFAULT_PROFIT_MARGIN,
    marginStorageKey: ADMIN_REPORT_MARGIN_KEY,
    now: sessionClock,
    operatingExpenses: visibleOperatingExpenses,
    orders: visibleOrders,
    products: visibleProducts,
    purchases: visiblePurchaseEntries,
  });
  const recordAdminAudit = useCallback(
    async (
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
            isGlobalStoreScope,
            mode: adminSession?.mode ?? 'unknown',
            role: adminRole,
            storeId: effectiveStoreId,
            storeScope: selectedStoreId,
            ...metadata,
          },
          riskLevel,
          sessionId: adminSession?.sessionId,
        });

        setAuditEvents((current) => [event, ...current].slice(0, 80));
      } catch {
        // Audit should never block the operational action the admin already completed.
      }
    },
    [
      adminDeviceId,
      adminRole,
      adminSession?.email,
      adminSession?.mode,
      adminSession?.sessionId,
      effectiveStoreId,
      isGlobalStoreScope,
      selectedStoreId,
    ],
  );
  const recordAdminError = useCallback(
    async (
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
            storeId: effectiveStoreId,
            storeScope: selectedStoreId,
            ...(context.metadata ?? {}),
          },
          sessionId: adminSession?.sessionId,
        });

        setAppErrorEvents((current) => [event, ...current].slice(0, 120));
      } catch {
        // Error monitoring should not block the admin flow.
      }
    },
    [adminDeviceId, adminRole, adminSession?.email, adminSession?.mode, adminSession?.sessionId, effectiveStoreId, selectedStoreId],
  );
  const {
    approvalRequests,
    recordApprovalRequest,
    refreshApprovalRequests,
    resolveApprovalRequest,
  } = useAdminApprovalInbox({
    currentAdminEmail: adminSession?.email,
    onRecordAudit: recordAdminAudit,
  });
  const {
    closeStrongConfirmation,
    confirmStrongAction,
    requestStrongConfirmation,
    setStrongConfirmationInput,
    setStrongConfirmationReason,
    strongConfirmation,
    strongConfirmationInput,
    strongConfirmationReason,
  } = useStrongConfirmationController({
    activeTab,
    adminEmail: adminSession?.email,
    adminRole,
    isRemoteAvailable: !isOffline && adminSession?.mode === 'supabase',
    recordApprovalRequest,
    recordAdminAudit,
    recordAdminError,
  });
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
  } = useAdminProductsDomain({
    categories: adminCategories,
    enabled: activeTab === 'products',
    outboxEntries,
    products: visibleProducts,
    remoteProductSnapshots: visibleRemoteProductSnapshots,
    stockMovements: visibleStockMovements,
  });
  useEffect(() => {
    setSelectedProductIds([]);
  }, [selectedStoreId, setSelectedProductIds]);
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
  } = useAdminOrdersDomain({
    auditEvents: visibleAuditEvents,
    enabled: activeTab === 'orders',
    orderCourierHistory: visibleOrderCourierHistory,
    orderPaymentHistory: visibleOrderPaymentHistory,
    orders: visibleOrders,
    orderStatusHistory: visibleOrderStatusHistory,
    sessionClock,
    stockMovements: visibleStockMovements,
  });
  const groupedOrderClaimsByOrderId = useMemo(() => groupOrderClaimsByOrderId(visibleOrderClaims), [visibleOrderClaims]);
  const orderClaimSummary = useMemo(() => buildOrderClaimSummary(visibleOrderClaims), [visibleOrderClaims]);
  const supportCenterReport = useMemo<SupportCenterReport>(
    () =>
      buildSupportCenterReport({
        claims: visibleOrderClaims,
        now: sessionClock,
        orders: visibleOrders,
        teamMembers: visibleTeamMembers,
      }),
    [sessionClock, visibleOrderClaims, visibleOrders, visibleTeamMembers],
  );
  const support360Report = useMemo<Support360Report>(
    () =>
      buildOrderSupport360Report({
        appErrorEvents,
        auditEvents: visibleAuditEvents,
        cashClosures: visibleCashClosures,
        claims: visibleOrderClaims,
        customerProfiles,
        now: sessionClock,
        orders: visibleOrders,
        outboxEntries,
        query: orderSearchTerm,
        stockMovements: visibleStockMovements,
        syncEvents,
      }),
    [
      appErrorEvents,
      customerProfiles,
      orderSearchTerm,
      outboxEntries,
      sessionClock,
      syncEvents,
      visibleAuditEvents,
      visibleCashClosures,
      visibleOrderClaims,
      visibleOrders,
      visibleStockMovements,
    ],
  );
  const orderPreparationByOrderId = useMemo(
    () =>
      visibleOrderPreparations.reduce<Record<string, OrderPreparationRecord>>((preparationsByOrder, preparation) => {
        const currentPreparation = preparationsByOrder[preparation.orderId];

        if (!currentPreparation || Date.parse(preparation.updatedAt) > Date.parse(currentPreparation.updatedAt)) {
          preparationsByOrder[preparation.orderId] = preparation;
        }

        return preparationsByOrder;
      }, {}),
    [visibleOrderPreparations],
  );
  const preparationQualityReport = useMemo<PreparationQualityReport>(
    () =>
      buildPreparationQualityReport({
        claims: visibleOrderClaims,
        orders: visibleOrders,
        preparations: visibleOrderPreparations,
      }),
    [visibleOrderClaims, visibleOrderPreparations, visibleOrders],
  );
  const pickPackDispatchReport = useMemo<PickPackDispatchReport>(
    () =>
      buildPickPackDispatchReport({
        claims: visibleOrderClaims,
        courierHistory: visibleOrderCourierHistory,
        now: sessionClock,
        orders: visibleOrders,
        preparations: visibleOrderPreparations,
        statusHistory: visibleOrderStatusHistory,
      }),
    [
      sessionClock,
      visibleOrderClaims,
      visibleOrderCourierHistory,
      visibleOrderPreparations,
      visibleOrders,
      visibleOrderStatusHistory,
    ],
  );
  const roleOperationsReport = useMemo<RoleOperationsReport>(
    () =>
      buildRoleOperationsReport({
        claims: visibleOrderClaims,
        now: sessionClock,
        orders: visibleOrders,
        outboxEntries,
        preparations: visibleOrderPreparations,
        teamMembers: visibleTeamMembers,
      }),
    [outboxEntries, sessionClock, visibleOrderClaims, visibleOrderPreparations, visibleOrders, visibleTeamMembers],
  );
  const {
    handleOutboxConflictResolution,
    loadAdminData,
    refreshInventoryReconciliation,
    retryQueuedOrdersNow,
  } = useAdminDataBootstrap({
    activeTab,
    adminEmail: adminSession?.email,
    adminPermissionOverrides,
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
    setAdminPermissionOverrides,
    setAdminPresences,
    setAdminRecordLocks,
    setAdminRemoteConfigs,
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
    setReportSnapshots,
    setResolvingOutboxId,
    setSessionClock,
    setStockMovements,
    setSyncEvents,
    setTeamMembers,
    onApprovalsChanged: refreshApprovalRequests,
    useSupabaseAuth,
  });

  const {
    isRefreshing: isRefreshingOperationalHealth,
    refresh: refreshOperationalHealth,
    remoteSnapshot: operationalHealthRemoteSnapshot,
    saveAlertStatus: saveOperationalAlertStatus,
    sendExternalNotification: sendNotificationExternal,
    sendingExternalAlertId,
  } = useAdminOperationalHealth({
    activeScreen: activeTab,
    adminSession,
    isLoggedIn,
    onRecordAudit: recordAdminAudit,
    onRecordError: recordAdminError,
  });

  const {
    accountingMonthlyReport,
    advancedFinancialReconciliationReport,
    digitalPaymentLedgerReport,
    paymentReconciliationReport,
    unifiedAccountingLedgerReport,
  } = useAdminFinanceDomain({
    cashClosures: visibleCashClosures,
    fallbackMargin: reportMarginValue,
    now: sessionClock,
    operatingExpenses: visibleOperatingExpenses,
    orderPaymentHistory: visibleOrderPaymentHistory,
    orders: visibleOrders,
    products: visibleProducts,
    purchases: visiblePurchaseEntries,
    stockMovements: visibleStockMovements,
  });
  const executiveBiReport = useMemo<ExecutiveBiReport>(
    () =>
      buildExecutiveDataWarehouseReport({
        fallbackMargin: reportMarginValue,
        now: sessionClock,
        operatingExpenses: visibleOperatingExpenses,
        orders: visibleOrders,
        products: visibleProducts,
      }),
    [reportMarginValue, sessionClock, visibleOperatingExpenses, visibleOrders, visibleProducts],
  );
  const sunatComplianceReport = useMemo<SunatComplianceReport>(
    () =>
      buildSunatComplianceReport({
        monthDate: sessionClock,
        now: sessionClock,
        orders: visibleOrders,
      }),
    [sessionClock, visibleOrders],
  );
  const advancedInventoryReport = useMemo<AdvancedInventoryReport>(
    () =>
      buildAdvancedInventoryReport({
        now: sessionClock,
        orders: visibleOrders,
        products: visibleProducts,
        purchases: visiblePurchaseEntries,
        stockMovements: visibleStockMovements,
      }),
    [sessionClock, visibleOrders, visibleProducts, visiblePurchaseEntries, visibleStockMovements],
  );
  const stockoutPredictionReport = useMemo<StockoutPredictionReport>(
    () => buildStockoutPredictionReport({ advancedInventoryReport, now: sessionClock }),
    [advancedInventoryReport, sessionClock],
  );
  const inventoryBatchExpiryReport = useMemo<InventoryBatchExpiryReport>(
    () =>
      buildInventoryBatchExpiryReport({
        now: sessionClock,
        orders: visibleOrders,
        products: visibleProducts,
        purchases: visiblePurchaseEntries,
        stockMovements: visibleStockMovements,
      }),
    [sessionClock, visibleOrders, visibleProducts, visiblePurchaseEntries, visibleStockMovements],
  );
  const smartPurchasePlan = useMemo<SmartPurchasePlan>(
    () =>
      buildSmartPurchasePlan({
        fallbackMargin: reportMarginValue,
        now: sessionClock,
        orders: visibleOrders,
        products: visibleProducts,
        purchases: visiblePurchaseEntries,
      }),
    [reportMarginValue, sessionClock, visibleOrders, visibleProducts, visiblePurchaseEntries],
  );
  const demandForecastReport = useMemo<DemandForecastReport>(
    () =>
      buildDemandForecastReport({
        now: sessionClock,
        orders: visibleOrders,
        products: visibleProducts,
        promotions,
        weather: 'normal',
      }),
    [promotions, sessionClock, visibleOrders, visibleProducts],
  );
  const staffPlanningReport = useMemo<StaffPlanningReport>(
    () =>
      buildStaffPlanningReport({
        demandForecastReport,
        now: sessionClock,
        orders: visibleOrders,
      }),
    [demandForecastReport, sessionClock, visibleOrders],
  );
  const supplierPayableReport = useMemo<SupplierPayableReport>(
    () => buildSupplierPayableReport(visiblePurchaseEntries, { now: sessionClock }),
    [sessionClock, visiblePurchaseEntries],
  );
  const procureToPayReport = useMemo<ProcureToPayReport>(
    () => buildProcureToPayReport(visiblePurchaseEntries),
    [visiblePurchaseEntries],
  );
  const supplier360Report = useMemo<Supplier360Report>(
    () => buildSupplier360Report(visiblePurchaseEntries),
    [visiblePurchaseEntries],
  );
  const intelligentPurchasingReport = useMemo<IntelligentPurchasingReport>(
    () =>
      buildIntelligentPurchasingReport({
        advancedInventoryReport,
        demandForecastReport,
        fallbackMargin: reportMarginValue,
        now: sessionClock,
        products: visibleProducts,
        supplier360Report,
        supplierPayableReport,
      }),
    [
      advancedInventoryReport,
      demandForecastReport,
      reportMarginValue,
      sessionClock,
      supplier360Report,
      supplierPayableReport,
      visibleProducts,
    ],
  );
  const ownerReplenishmentReport = useMemo<OwnerReplenishmentReport>(
    () =>
      buildOwnerReplenishmentReport({
        advancedInventoryReport,
        fallbackMargin: reportMarginValue,
        intelligentPurchasingReport,
        now: sessionClock,
        products: visibleProducts,
        purchases: visiblePurchaseEntries,
        supplier360Report,
        supplierPayableReport,
      }),
    [
      advancedInventoryReport,
      intelligentPurchasingReport,
      reportMarginValue,
      sessionClock,
      supplier360Report,
      supplierPayableReport,
      visibleProducts,
      visiblePurchaseEntries,
    ],
  );
  const pricingGuardReport = useMemo<PricingGuardReport>(
    () => buildPricingGuardReport(visibleProducts, { minMarginRate: reportMarginValue, purchases: visiblePurchaseEntries }),
    [reportMarginValue, visibleProducts, visiblePurchaseEntries],
  );
  const competitivePricingReport = useMemo<CompetitivePricingReport>(
    () =>
      buildCompetitivePricingReport({
        minMarginRate: reportMarginValue,
        now: sessionClock,
        orders: visibleOrders,
        products: visibleProducts,
      }),
    [reportMarginValue, sessionClock, visibleOrders, visibleProducts],
  );
  const catalogQualityReport = useMemo<CatalogQualityReport>(
    () =>
      buildCatalogQualityReport({
        categories: adminCategories,
        orders: visibleOrders,
        products: visibleProducts,
        purchases: visiblePurchaseEntries,
      }),
    [adminCategories, visibleOrders, visibleProducts, visiblePurchaseEntries],
  );
  const salesCatalogHealthReport = useMemo<SalesCatalogHealthReport>(
    () =>
      buildSalesCatalogHealthReport({
        catalogQualityReport,
        categories: adminCategories,
        now: sessionClock,
        orders: visibleOrders,
        pricingGuardReport,
        products: visibleProducts,
        promotions,
      }),
    [adminCategories, catalogQualityReport, pricingGuardReport, promotions, sessionClock, visibleOrders, visibleProducts],
  );
  const productCategoryProfitabilityReport = useMemo<ProductCategoryProfitabilityReport>(
    () =>
      buildProductCategoryProfitabilityReport({
        categories: adminCategories,
        claims: visibleOrderClaims,
        fallbackMargin: reportMarginValue,
        now: sessionClock,
        orders: visibleOrders,
        products: visibleProducts,
        promotions,
        purchases: visiblePurchaseEntries,
        stockMovements: visibleStockMovements,
      }),
    [
      adminCategories,
      promotions,
      reportMarginValue,
      sessionClock,
      visibleOrderClaims,
      visibleOrders,
      visibleProducts,
      visiblePurchaseEntries,
      visibleStockMovements,
    ],
  );
  const optimalAssortmentReport = useMemo<OptimalAssortmentReport>(
    () =>
      buildOptimalAssortmentReport({
        advancedInventoryReport,
        categories: adminCategories,
        demandForecastReport,
        now: sessionClock,
        productCategoryProfitabilityReport,
        products: visibleProducts,
        salesCatalogHealthReport,
        supplier360Report,
      }),
    [
      adminCategories,
      advancedInventoryReport,
      demandForecastReport,
      productCategoryProfitabilityReport,
      salesCatalogHealthReport,
      sessionClock,
      supplier360Report,
      visibleProducts,
    ],
  );
  const productTrafficLightReport = useMemo<ProductTrafficLightReport>(
    () =>
      buildProductTrafficLightReport({
        inventoryBatchExpiryReport,
        productCategoryProfitabilityReport,
        products: visibleProducts,
        pricingGuardReport,
        salesCatalogHealthReport,
        stockoutPredictionReport,
      }),
    [
      inventoryBatchExpiryReport,
      pricingGuardReport,
      productCategoryProfitabilityReport,
      salesCatalogHealthReport,
      stockoutPredictionReport,
      visibleProducts,
    ],
  );
  const trappedCashMapReport = useMemo<TrappedCashMapReport>(
    () =>
      buildTrappedCashMapReport({
        inventoryBatchExpiryReport,
        productCategoryProfitabilityReport,
        pricingGuardReport,
        salesCatalogHealthReport,
        supplier360Report,
      }),
    [
      inventoryBatchExpiryReport,
      pricingGuardReport,
      productCategoryProfitabilityReport,
      salesCatalogHealthReport,
      supplier360Report,
    ],
  );
  const deceptiveProductsReport = useMemo<DeceptiveProductsReport>(
    () =>
      buildDeceptiveProductsReport({
        inventoryBatchExpiryReport,
        productCategoryProfitabilityReport,
      }),
    [inventoryBatchExpiryReport, productCategoryProfitabilityReport],
  );
  const supplierEarlyWarningReport = useMemo<SupplierEarlyWarningReport>(
    () =>
      buildSupplierEarlyWarningReport({
        inventoryBatchExpiryReport,
        supplier360Report,
        supplierPayableReport,
      }),
    [inventoryBatchExpiryReport, supplier360Report, supplierPayableReport],
  );
  const smartPricingControlReport = useMemo<SmartPricingControlReport>(
    () =>
      buildSmartPricingControlReport({
        now: sessionClock,
        pricingGuardReport,
        productCategoryProfitabilityReport,
      }),
    [pricingGuardReport, productCategoryProfitabilityReport, sessionClock],
  );
  const productMarginHistoryReport = useMemo<ProductMarginHistoryReport>(
    () =>
      buildProductMarginHistoryReport({
        now: sessionClock,
        productCategoryProfitabilityReport,
        products: visibleProducts,
        purchases: visiblePurchaseEntries,
      }),
    [productCategoryProfitabilityReport, sessionClock, visibleProducts, visiblePurchaseEntries],
  );
  const profitableComboSuggestionReport = useMemo<ProfitableComboSuggestionReport>(
    () =>
      buildProfitableComboSuggestionReport({
        inventoryBatchExpiryReport,
        now: sessionClock,
        productCategoryProfitabilityReport,
        products: visibleProducts,
      }),
    [inventoryBatchExpiryReport, productCategoryProfitabilityReport, sessionClock, visibleProducts],
  );
  const supplierProductComparatorReport = useMemo<SupplierProductComparatorReport>(
    () =>
      buildSupplierProductComparatorReport({
        now: sessionClock,
        purchases: visiblePurchaseEntries,
        supplier360Report,
      }),
    [sessionClock, supplier360Report, visiblePurchaseEntries],
  );
  const dependencyRiskReport = useMemo<DependencyRiskReport>(
    () =>
      buildDependencyRiskReport({
        now: sessionClock,
        orders: visibleOrders,
        purchases: visiblePurchaseEntries,
      }),
    [sessionClock, visibleOrders, visiblePurchaseEntries],
  );
  const promotionMarginGuard = useMemo<PromotionMarginGuardReport>(
    () =>
      promotions
        ? evaluatePromotionMarginGuard(promotions, visibleProducts, { minMarginRate: reportMarginValue })
        : {
            blocksPromotionChanges: false,
            lines: [],
            summary: {
              activeComboCount: 0,
              blockedCount: 0,
              couponRisk: false,
              minMarginRate: reportMarginValue,
              offerProductCount: 0,
              reviewCount: 0,
            },
          },
    [promotions, reportMarginValue, visibleProducts],
  );
  const featureFlagReport = useMemo(
    () =>
      createFeatureFlagReport(appConfig.featureFlags, {
        environment: appConfig.environment,
        role: adminRole,
        storeId: effectiveStoreId,
        userEmail: adminSession?.email,
      }),
    [adminRole, adminSession?.email, effectiveStoreId],
  );
  const isAdminFeatureEnabled = useCallback(
    (key: FeatureFlagKey) => featureFlagReport.find((line) => line.key === key)?.enabled ?? false,
    [featureFlagReport],
  );
  const canUseAdvancedPromotions = canManagePromotions && isAdminFeatureEnabled('advanced_promotions');
  const canUseBackupRecoveryDrill = canManageBackups && isAdminFeatureEnabled('backup_recovery_drill');
  const canUseFinancialReconciliation = isAdminFeatureEnabled('financial_reconciliation');
  const canManageScopedCash = canManageCash && !isGlobalStoreScope && isAdminFeatureEnabled('cash_close_v2');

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
    canManageCash: canManageScopedCash,
    cashClosures: visibleCashClosures,
    operatingExpenses: visibleOperatingExpenses,
    onRecordAudit: recordAdminAudit,
    orders: visibleOrders,
    paymentMethods,
    setCashClosures,
    setOperatingExpenses,
    storeId: effectiveStoreId,
  });
  const internalNotificationCenter = useMemo<InternalNotificationCenter>(
    () =>
      buildInternalNotificationCenter({
        activeCashShift,
        approvalRequests,
        claims: visibleOrderClaims,
        now: sessionClock,
        orders: visibleOrders,
        outboxEntries,
        products: visibleProducts,
      }),
    [
      activeCashShift,
      approvalRequests,
      outboxEntries,
      sessionClock,
      visibleOrderClaims,
      visibleOrders,
      visibleProducts,
    ],
  );
  const adminPresenceCenter = useMemo<AdminPresenceCenter>(
    () =>
      buildAdminPresenceCenter({
        currentAdminEmail: adminSession?.email,
        locks: adminRecordLocks,
        now: sessionClock,
        presences: adminPresences,
      }),
    [adminPresences, adminRecordLocks, adminSession?.email, sessionClock],
  );
  const adminRemoteConfigSummary = useMemo<AdminRemoteConfigSummary>(
    () => buildAdminRemoteConfigSummary(activeAdminRemoteConfig),
    [activeAdminRemoteConfig],
  );
  const reportSnapshotHistory = useMemo<ReportSnapshotHistory>(
    () =>
      buildReportSnapshotHistory(
        reportSnapshots.filter((snapshot) => normalizeStoreId(snapshot.storeId) === normalizeStoreId(effectiveStoreId)),
      ),
    [effectiveStoreId, reportSnapshots],
  );
  const createReportSnapshotNow = useCallback(async () => {
    try {
      const snapshot = await createAndSaveReportSnapshot({
        cashClosures: visibleCashClosures,
        claims: visibleOrderClaims,
        generatedAt: sessionClock.toISOString(),
        orders: visibleOrders,
        period: 'daily',
        products: visibleProducts,
        purchases: visiblePurchaseEntries,
        storeId: effectiveStoreId,
      });

      setReportSnapshots((current) => [
        snapshot,
        ...current.filter((currentSnapshot) => currentSnapshot.id !== snapshot.id),
      ].slice(0, 180));
      await recordAdminAudit(
        'report_snapshot_created',
        'report',
        snapshot.id,
        `${snapshot.periodStart}: ventas ${formatCurrency(snapshot.metrics.salesTotal)}`,
        'normal',
        { storeId: effectiveStoreId },
      );
      Alert.alert('Snapshot guardado', `Corte ${snapshot.periodStart} creado para reportes historicos.`);
    } catch (error) {
      await recordAdminError(error, {
        action: 'report_snapshot_failed',
        entityId: effectiveStoreId,
        entityType: 'report',
        screen: 'dashboard',
        severity: 'warning',
      });
      Alert.alert('No se pudo guardar corte', 'Intenta nuevamente o revisa almacenamiento local/Supabase.');
    }
  }, [
    effectiveStoreId,
    recordAdminAudit,
    recordAdminError,
    sessionClock,
    visibleCashClosures,
    visibleOrderClaims,
    visibleOrders,
    visibleProducts,
    visiblePurchaseEntries,
  ]);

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
    orders: visibleOrders,
    outboxEntries,
    paymentMethods,
    products: visibleProducts,
    readyOrders,
    readyOrdersWithoutCourier,
    sessionClock,
    stockRiskProducts,
    statusCounts,
    syncEvents,
    teamMembers: visibleTeamMembers,
  });

  const riskyOrderDetectorReport = useMemo<RiskyOrderDetectorReport>(
    () =>
      buildRiskyOrderDetectorReport({
        claims: visibleOrderClaims,
        now: sessionClock,
        orders: visibleOrders,
        paymentReconciliationReport,
        products: visibleProducts,
        stockoutPredictionReport,
      }),
    [
      paymentReconciliationReport,
      sessionClock,
      stockoutPredictionReport,
      visibleOrderClaims,
      visibleOrders,
      visibleProducts,
    ],
  );
  const advancedOrderQualityReport = useMemo<AdvancedOrderQualityReport>(
    () =>
      buildAdvancedOrderQualityReport({
        claims: visibleOrderClaims,
        now: sessionClock,
        orders: visibleOrders,
        paymentReconciliationReport,
        preparations: visibleOrderPreparations,
        statusHistory: visibleOrderStatusHistory,
      }),
    [
      paymentReconciliationReport,
      sessionClock,
      visibleOrderClaims,
      visibleOrderPreparations,
      visibleOrders,
      visibleOrderStatusHistory,
    ],
  );
  const recurringClaimsReport = useMemo<RecurringClaimsReport>(
    () =>
      buildRecurringClaimsReport({
        advancedOrderQualityReport,
        claims: visibleOrderClaims,
        now: sessionClock,
        orders: visibleOrders,
      }),
    [advancedOrderQualityReport, sessionClock, visibleOrderClaims, visibleOrders],
  );
  const returnsRefundsReport = useMemo<ReturnsRefundsReport>(
    () =>
      buildReturnsRefundsReport({
        auditEvents: visibleAuditEvents,
        cashClosures: visibleCashClosures,
        claims: visibleOrderClaims,
        now: sessionClock,
        orders: visibleOrders,
        paymentReconciliationReport,
        stockMovements: visibleStockMovements,
      }),
    [
      paymentReconciliationReport,
      sessionClock,
      visibleAuditEvents,
      visibleCashClosures,
      visibleOrderClaims,
      visibleOrders,
      visibleStockMovements,
    ],
  );
  const operationalEventLedgerReport = useMemo<OperationalEventLedgerReport>(
    () =>
      buildOperationalEventLedgerReport({
        auditEvents: visibleAuditEvents,
        cashClosures: visibleCashClosures,
        claims: visibleOrderClaims,
        now: sessionClock,
        orderPaymentHistory: visibleOrderPaymentHistory,
        orders: visibleOrders,
        orderStatusHistory: visibleOrderStatusHistory,
        paymentReconciliationReport,
        purchases: visiblePurchaseEntries,
        returnsRefundsReport,
        stockMovements: visibleStockMovements,
      }),
    [
      paymentReconciliationReport,
      returnsRefundsReport,
      sessionClock,
      visibleAuditEvents,
      visibleCashClosures,
      visibleOrderClaims,
      visibleOrderPaymentHistory,
      visibleOrders,
      visibleOrderStatusHistory,
      visiblePurchaseEntries,
      visibleStockMovements,
    ],
  );
  const projectedCashFlowReport = useMemo<ProjectedCashFlowReport>(
    () =>
      buildProjectedCashFlowReport({
        cashClosurePreview,
        demandForecastReport,
        expenses: visibleOperatingExpenses,
        now: sessionClock,
        ownerReplenishmentReport,
        products: visibleProducts,
        promotions,
        returnsRefundsReport,
        supplierPayableReport,
      }),
    [
      cashClosurePreview,
      demandForecastReport,
      ownerReplenishmentReport,
      promotions,
      returnsRefundsReport,
      sessionClock,
      supplierPayableReport,
      visibleOperatingExpenses,
      visibleProducts,
    ],
  );
  const weeklyCashPredictionReport = useMemo<WeeklyCashPredictionReport>(
    () => buildWeeklyCashPredictionReport({ projectedCashFlowReport }),
    [projectedCashFlowReport],
  );
  const operationalSlaReport = useMemo<OperationalSlaReport>(
    () =>
      buildOperationalSlaReport({
        cashClosurePreview,
        claims: visibleOrderClaims,
        now: sessionClock,
        orders: visibleOrders,
        paymentReconciliationReport,
        preparations: visibleOrderPreparations,
        purchases: visiblePurchaseEntries,
        teamMembers: visibleTeamMembers,
      }),
    [
      cashClosurePreview,
      paymentReconciliationReport,
      sessionClock,
      visibleOrderClaims,
      visibleOrderPreparations,
      visibleOrders,
      visiblePurchaseEntries,
      visibleTeamMembers,
    ],
  );
  const operationalComplianceMonitorReport = useMemo<OperationalComplianceMonitorReport>(
    () =>
      buildOperationalComplianceMonitorReport({
        now: sessionClock,
        operationalEventLedgerReport,
        operationalSlaReport,
      }),
    [operationalEventLedgerReport, operationalSlaReport, sessionClock],
  );
  const lossShrinkageReport = useMemo<LossShrinkageReport>(
    () =>
      buildLossShrinkageReport({
        cashClosurePreview,
        claims: visibleOrderClaims,
        orderQualityReport: advancedOrderQualityReport,
        orders: visibleOrders,
        paymentReconciliationReport,
        products: visibleProducts,
      }),
    [
      advancedOrderQualityReport,
      cashClosurePreview,
      paymentReconciliationReport,
      visibleOrderClaims,
      visibleOrders,
      visibleProducts,
    ],
  );
  const hiddenLossCenterReport = useMemo<HiddenLossCenterReport>(
    () =>
      buildHiddenLossCenterReport({
        cashClosurePreview,
        lossShrinkageReport,
        now: sessionClock,
        orders: visibleOrders,
        pricingGuardReport,
        products: visibleProducts,
        stockMovements: visibleStockMovements,
      }),
    [
      cashClosurePreview,
      lossShrinkageReport,
      pricingGuardReport,
      sessionClock,
      visibleOrders,
      visibleProducts,
      visibleStockMovements,
    ],
  );
  const dangerousDiscountControlReport = useMemo<DangerousDiscountControlReport>(
    () =>
      buildDangerousDiscountControlReport({
        minMarginRate: reportMarginValue,
        now: sessionClock,
        orders: visibleOrders,
        products: visibleProducts,
      }),
    [reportMarginValue, sessionClock, visibleOrders, visibleProducts],
  );
  const dormantProductsReport = useMemo<DormantProductsReport>(
    () =>
      buildDormantProductsReport({
        now: sessionClock,
        productCategoryProfitabilityReport,
        products: visibleProducts,
        stockMovements: visibleStockMovements,
      }),
    [productCategoryProfitabilityReport, sessionClock, visibleProducts, visibleStockMovements],
  );
  const operationalTasksReport = useMemo<OperationalTasksReport>(
    () =>
      buildOperationalTasksReport({
        cashClosurePreview,
        claims: visibleOrderClaims,
        now: sessionClock,
        orders: visibleOrders,
        outboxEntries,
        paymentReconciliationReport,
        products: visibleProducts,
        supplier360Report,
        teamMembers: visibleTeamMembers,
      }),
    [
      cashClosurePreview,
      outboxEntries,
      paymentReconciliationReport,
      sessionClock,
      supplier360Report,
      visibleOrderClaims,
      visibleOrders,
      visibleProducts,
      visibleTeamMembers,
    ],
  );
  const operationalAnomalyReport = useMemo<OperationalAnomalyReport>(
    () =>
      buildOperationalAnomalyReport({
        auditEvents: visibleAuditEvents,
        cashClosures: visibleCashClosures,
        claims: visibleOrderClaims,
        now: sessionClock,
        orders: visibleOrders,
        paymentReconciliationReport,
        purchases: visiblePurchaseEntries,
        stockMovements: visibleStockMovements,
      }),
    [
      paymentReconciliationReport,
      sessionClock,
      visibleAuditEvents,
      visibleCashClosures,
      visibleOrderClaims,
      visibleOrders,
      visiblePurchaseEntries,
      visibleStockMovements,
    ],
  );
  const actionComplianceReport = useMemo<ActionComplianceReport>(
    () =>
      buildActionComplianceReport({
        auditEvents: visibleAuditEvents,
        cashClosures: visibleCashClosures,
        currentRole: adminRole,
        currentStoreId: effectiveStoreId,
        now: sessionClock,
        orders: visibleOrders,
        outboxEntries,
        purchases: visiblePurchaseEntries,
        stockMovements: visibleStockMovements,
      }),
    [
      adminRole,
      effectiveStoreId,
      outboxEntries,
      sessionClock,
      visibleAuditEvents,
      visibleCashClosures,
      visibleOrders,
      visiblePurchaseEntries,
      visibleStockMovements,
    ],
  );
  const sensitiveChangeAuditReport = useMemo<SensitiveChangeAuditReport>(
    () =>
      buildSensitiveChangeAuditReport({
        auditEvents: visibleAuditEvents,
        now: sessionClock,
      }),
    [sessionClock, visibleAuditEvents],
  );
  const postMortemReport = useMemo<PostMortemReport>(
    () =>
      buildPostMortemReport({
        appErrorEvents,
        cashClosures: visibleCashClosures,
        claims: visibleOrderClaims,
        now: sessionClock,
        operationalAnomalyReport,
        orders: visibleOrders,
        outboxEntries,
        paymentReconciliationReport,
        products: visibleProducts,
        teamMembers: visibleTeamMembers,
      }),
    [
      appErrorEvents,
      operationalAnomalyReport,
      outboxEntries,
      paymentReconciliationReport,
      sessionClock,
      visibleCashClosures,
      visibleOrderClaims,
      visibleOrders,
      visibleProducts,
      visibleTeamMembers,
    ],
  );
  const ownerDecisionBookReport = useMemo<OwnerDecisionBookReport>(
    () =>
      buildOwnerDecisionBookReport({
        auditEvents: visibleAuditEvents,
        cashClosures: visibleCashClosures,
        now: sessionClock,
        purchases: visiblePurchaseEntries,
        stockMovements: visibleStockMovements,
      }),
    [sessionClock, visibleAuditEvents, visibleCashClosures, visiblePurchaseEntries, visibleStockMovements],
  );
  const storeRiskMapReport = useMemo<StoreRiskMapReport>(
    () =>
      buildStoreRiskMapReport({
        cashClosures: visibleCashClosures,
        claims: visibleOrderClaims,
        now: sessionClock,
        orders: visibleOrders,
        outboxEntries,
        paymentReconciliationReport,
        products: visibleProducts,
        purchases: visiblePurchaseEntries,
        teamMembers: visibleTeamMembers,
      }),
    [
      outboxEntries,
      paymentReconciliationReport,
      sessionClock,
      visibleCashClosures,
      visibleOrderClaims,
      visibleOrders,
      visibleProducts,
      visiblePurchaseEntries,
      visibleTeamMembers,
    ],
  );
  const multiStoreOperationsReport = useMemo<MultiStoreOperationsReport>(
    () =>
      buildMultiStoreOperationsReport({
        cashClosures: canUseGlobalStoreScope ? cashClosures : visibleCashClosures,
        generatedAt: sessionClock.toISOString(),
        orders: canUseGlobalStoreScope ? orders : visibleOrders,
        products: canUseGlobalStoreScope ? products : visibleProducts,
        teamMembers: canUseGlobalStoreScope ? teamMembers : visibleTeamMembers,
      }),
    [
      canUseGlobalStoreScope,
      cashClosures,
      orders,
      products,
      sessionClock,
      teamMembers,
      visibleCashClosures,
      visibleOrders,
      visibleProducts,
      visibleTeamMembers,
    ],
  );
  const operationalDecisionSimulationReport = useMemo<OperationalDecisionSimulationReport>(
    () =>
      buildOperationalDecisionSimulationReport({
        cashDifference: cashClosurePreview.difference,
        fallbackMargin: reportMarginValue,
        minMarginRate: reportMarginValue,
        orders: visibleOrders,
        products: visibleProducts,
        purchases: visiblePurchaseEntries,
        transferSuggestions: multiStoreOperationsReport.transferSuggestions,
      }),
    [
      cashClosurePreview.difference,
      multiStoreOperationsReport.transferSuggestions,
      reportMarginValue,
      visibleOrders,
      visibleProducts,
      visiblePurchaseEntries,
    ],
  );
  const readyDeliveryCount = readyOrders.filter((order) => order.deliveryMethod === 'delivery').length;
  const delayedDeliveryCount = delayedOrders.filter((order) => order.deliveryMethod === 'delivery').length;
  const openClaimCount = visibleOrderClaims.filter((claim) => claim.status === 'open' || claim.status === 'in_review').length;
  const operationsCommandCenter = useMemo<OperationsCommandCenter>(
    () =>
      buildOperationsCommandCenter({
        activeCourierCount: courierMembers.filter((courier) =>
          visibleOrders.some(
            (order) =>
              order.courierEmail === courier.email &&
              order.deliveryMethod === 'delivery' &&
              !['cancelled', 'delivered'].includes(order.status),
          ),
        ).length,
        cashClosurePreview,
        criticalStockProducts,
        delayedOrders,
        now: sessionClock,
        orders: visibleOrders,
        outboxEntries,
        paymentReconciliationReport,
      }),
    [
      cashClosurePreview,
      courierMembers,
      criticalStockProducts,
      delayedOrders,
      outboxEntries,
      paymentReconciliationReport,
      sessionClock,
      visibleOrders,
    ],
  );
  const dailyEmergencyModeReport = useMemo<DailyEmergencyModeReport>(
    () =>
      buildDailyEmergencyModeReport({
        cashClosurePreview,
        delayedDeliveryCount,
        now: sessionClock,
        operationsCommandCenter,
        operationalTasksReport,
        paymentReconciliationReport,
        readyDeliveryCount,
        stockoutPredictionReport,
      }),
    [
      cashClosurePreview,
      delayedDeliveryCount,
      operationsCommandCenter,
      operationalTasksReport,
      paymentReconciliationReport,
      readyDeliveryCount,
      sessionClock,
      stockoutPredictionReport,
    ],
  );
  const businessHealthScoreReport = useMemo<BusinessHealthScoreReport>(
    () =>
      buildBusinessHealthScoreReport({
        cashCloseStats,
        cashClosurePreview,
        claimOpenCount: openClaimCount,
        dashboardStats,
        delayedOrderCount: delayedOrders.length,
        inventoryBatchExpiryReport,
        lossShrinkageReport,
        now: sessionClock,
        paymentReconciliationReport,
        pricingGuardReport,
        readyDeliveryCount,
        stockoutPredictionReport,
      }),
    [
      cashCloseStats,
      cashClosurePreview,
      dashboardStats,
      delayedOrders.length,
      inventoryBatchExpiryReport,
      lossShrinkageReport,
      openClaimCount,
      paymentReconciliationReport,
      pricingGuardReport,
      readyDeliveryCount,
      sessionClock,
      stockoutPredictionReport,
    ],
  );
  const pendingDecisionCenterReport = useMemo<PendingDecisionCenterReport>(
    () =>
      buildPendingDecisionCenterReport({
        inventoryBatchExpiryReport,
        lossShrinkageReport,
        now: sessionClock,
        ownerReplenishmentReport,
        paymentReconciliationReport,
        pricingGuardReport,
        promotionMarginGuardReport: promotionMarginGuard,
        returnsRefundsReport,
      }),
    [
      inventoryBatchExpiryReport,
      lossShrinkageReport,
      ownerReplenishmentReport,
      paymentReconciliationReport,
      pricingGuardReport,
      promotionMarginGuard,
      returnsRefundsReport,
      sessionClock,
    ],
  );
  const decisionCashProjectionReport = useMemo<DecisionCashProjectionReport>(
    () =>
      buildDecisionCashProjectionReport({
        now: sessionClock,
        pendingDecisionCenterReport,
        projectedCashFlowReport,
      }),
    [pendingDecisionCenterReport, projectedCashFlowReport, sessionClock],
  );
  const smartDayCloseReport = useMemo<SmartDayCloseReport>(
    () =>
      buildSmartDayCloseReport({
        cashCloseStats,
        cashClosurePreview,
        dashboardStats,
        lossShrinkageReport,
        now: sessionClock,
        operationalTasksReport,
        orders: visibleOrders,
        paymentReconciliationReport,
        pendingDecisionCenterReport,
        purchases: visiblePurchaseEntries,
      }),
    [
      cashCloseStats,
      cashClosurePreview,
      dashboardStats,
      lossShrinkageReport,
      operationalTasksReport,
      paymentReconciliationReport,
      pendingDecisionCenterReport,
      sessionClock,
      visibleOrders,
      visiblePurchaseEntries,
    ],
  );
  const offlineFirstReport = useMemo<OfflineFirstReport>(
    () =>
      buildOfflineFirstReport({
        now: sessionClock,
        orders: visibleOrders,
        outboxEntries,
        syncEvents,
      }),
    [outboxEntries, sessionClock, syncEvents, visibleOrders],
  );
  const adminSecurityGovernanceReport = useMemo<AdminSecurityGovernanceReport>(
    () =>
      buildAdminSecurityGovernanceReport({
        auditEvents: visibleAuditEvents,
        currentRole: adminRole,
        loginLockStatus,
        now: sessionClock,
        teamMembers: visibleTeamMembers,
      }),
    [adminRole, loginLockStatus, sessionClock, visibleAuditEvents, visibleTeamMembers],
  );
  const visibleOrdersById = useMemo(
    () =>
      visibleOrders.reduce<Record<string, AdminOrder>>((indexedOrders, order) => {
        indexedOrders[order.id] = order;
        return indexedOrders;
      }, {}),
    [visibleOrders],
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
        orders: visibleOrders,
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
      visibleOrders,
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
        orders: visibleOrders,
        outboxEntries,
        rpcRateLimitAlerts: operationalHealthRemoteSnapshot.rpcRateLimitAlerts,
        schemaMigrations: operationalHealthRemoteSnapshot.schemaMigrations,
      }),
    [
      appErrorEvents,
      backupRecords,
      operationalHealthRemoteSnapshot,
      visibleOrders,
      outboxEntries,
      sessionClock,
    ],
  );
  const adminObservability = useMemo<AdminObservabilityState>(() => {
    const latestHealthRun = [...operationalHealthRemoteSnapshot.operationalHealthRuns].sort(
      (first, second) => Date.parse(second.createdAt) - Date.parse(first.createdAt),
    )[0];
    const connectionTone: AppBadgeTone = isOffline
      ? 'red'
      : adminSession?.mode === 'supabase'
        ? 'green'
        : 'blue';
    const connectionValue = isOffline
      ? 'Sin conexion'
      : adminSession?.mode === 'supabase'
        ? 'Remoto'
        : 'Local';
    const syncTone = toBadgeTone(syncDiagnostics.summaryTone);
    const schemaTone: AppBadgeTone = operationalHealthSummary.schemaMigrationBehind
      ? 'red'
      : operationalHealthSummary.latestMigrationVersion
        ? 'green'
        : 'yellow';
    const errorTone: AppBadgeTone = operationalHealthSummary.recentErrorCount > 5
      ? 'red'
      : operationalHealthSummary.recentErrorCount > 0
        ? 'yellow'
        : 'green';
    const edgeTone: AppBadgeTone = latestHealthRun?.status === 'failed'
      ? 'red'
      : latestHealthRun?.status === 'warning' || operationalHealthSummary.externalAlertFailedCount > 0
        ? 'yellow'
        : latestHealthRun
          ? 'green'
          : 'yellow';
    const healthTone = toBadgeTone(operationalHealthSummary.overallTone);
    const hasRedSignal =
      isOffline ||
      syncTone === 'red' ||
      schemaTone === 'red' ||
      errorTone === 'red' ||
      edgeTone === 'red' ||
      healthTone === 'red';
    const hasYellowSignal =
      syncTone === 'yellow' ||
      schemaTone === 'yellow' ||
      errorTone === 'yellow' ||
      edgeTone === 'yellow' ||
      healthTone === 'yellow';
    const isLocalMode = adminSession?.mode !== 'supabase';
    const summaryTone: AppBadgeTone = hasRedSignal
      ? 'red'
      : hasYellowSignal
        ? 'yellow'
        : isLocalMode
          ? 'blue'
          : 'green';
    const summaryLabel = summaryTone === 'red'
      ? 'Revisar ahora'
      : summaryTone === 'yellow'
        ? 'Con pendientes'
        : summaryTone === 'blue'
          ? 'Modo local'
          : 'Operativo';
    const edgeValue = latestHealthRun
      ? latestHealthRun.status === 'ok'
        ? 'OK'
        : latestHealthRun.status === 'running'
          ? 'Corriendo'
          : latestHealthRun.status === 'warning'
            ? 'Advertencia'
            : 'Fallo'
      : 'Sin lectura';
    const edgeDetail = latestHealthRun
      ? `Health ${formatObservabilityTime(latestHealthRun.finishedAt ?? latestHealthRun.createdAt, sessionClock)}`
      : operationalHealthSummary.externalAlertFailedCount > 0
        ? `${operationalHealthSummary.externalAlertFailedCount} alerta(s) fallidas`
        : 'Sin corrida remota';
    const enabledFeatureFlags = featureFlagReport.filter((line) => line.enabled);
    const blockedFeatureFlags = featureFlagReport.length - enabledFeatureFlags.length;
    const items: AdminObservabilityState['items'] = [
      {
        detail: adminSession?.mode === 'supabase' ? 'Supabase activo' : 'Respaldo local visible',
        id: 'connection',
        label: 'Conexion',
        tone: connectionTone,
        value: connectionValue,
      },
      {
        detail: syncDiagnostics.lastFailureAt
          ? `Fallo ${formatObservabilityTime(syncDiagnostics.lastFailureAt, sessionClock).toLowerCase()}`
          : syncDiagnostics.summaryLabel,
        id: 'last-sync',
        label: 'Ultimo sync',
        tone: syncTone,
        value: formatObservabilityTime(syncDiagnostics.lastSuccessAt, sessionClock),
      },
      {
        detail: 'Build instalado',
        id: 'app-version',
        label: 'App',
        tone: 'neutral',
        value: `v${APPMAYDA_APP_VERSION}`,
      },
      {
        detail: operationalHealthSummary.schemaMigrationBehind
          ? `Esperado ${EXPECTED_SCHEMA_MIGRATION_VERSION}`
          : 'Migraciones al dia',
        id: 'schema',
        label: 'Schema',
        tone: schemaTone,
        value: operationalHealthSummary.latestMigrationVersion
          ? `v${operationalHealthSummary.latestMigrationVersion}`
          : 'Sin lectura',
      },
      {
        detail: edgeDetail,
        id: 'edge-functions',
        label: 'Edge',
        tone: edgeTone,
        value: edgeValue,
      },
      {
        detail: adminSession?.email ?? 'Sin sesion activa',
        id: 'user-role',
        label: 'Usuario',
        tone: adminSession ? 'green' : 'neutral',
        value: roleLabels[adminRole],
      },
      {
        detail: blockedFeatureFlags > 0 ? `${blockedFeatureFlags} fuera de rollout` : appConfig.environment,
        id: 'feature-flags',
        label: 'Flags',
        tone: blockedFeatureFlags > 0 ? 'yellow' : 'green',
        value: `${enabledFeatureFlags.length} activas`,
      },
      {
        detail: `${adminPresenceCenter.summary.blockingLockCount} bloqueo(s) activos`,
        id: 'admin-presence',
        label: 'Admins',
        tone: adminPresenceCenter.summary.blockingLockCount > 0 ? 'yellow' : 'green',
        value: `${adminPresenceCenter.summary.activeAdminCount} en vivo`,
      },
      {
        detail: `${adminRemoteConfigSummary.summary.reviewRuleCount} regla(s) por revisar`,
        id: 'remote-config',
        label: 'Config',
        tone: adminRemoteConfigSummary.summary.reviewRuleCount > 0 ? 'yellow' : 'green',
        value: `${adminRemoteConfigSummary.summary.activeFeatureCount} flags`,
      },
      {
        detail: reportSnapshotHistory.latest
          ? `Ultimo ${reportSnapshotHistory.latest.periodStart}`
          : 'Sin cortes aun',
        id: 'report-snapshots',
        label: 'Snapshots',
        tone: reportSnapshotHistory.latest ? 'green' : 'yellow',
        value: `${reportSnapshotHistory.snapshots.length}`,
      },
      {
        detail: 'Ultimas 24 h',
        id: 'recent-errors',
        label: 'Errores',
        tone: errorTone,
        value: `${operationalHealthSummary.recentErrorCount}`,
      },
      {
        detail: `${syncDiagnostics.failedOutboxCount} fallidas`,
        id: 'outbox',
        label: 'Outbox',
        tone: syncTone,
        value: `${syncDiagnostics.pendingOutboxCount} en cola`,
      },
    ];

    return {
      items,
      summaryLabel,
      summaryTone,
    };
  }, [
    adminRole,
    adminSession,
    adminPresenceCenter,
    adminRemoteConfigSummary,
    featureFlagReport,
    isOffline,
    operationalHealthRemoteSnapshot.operationalHealthRuns,
    operationalHealthSummary,
    reportSnapshotHistory,
    sessionClock,
    syncDiagnostics,
  ]);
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
  const adminOfflineMode = useMemo(() => {
    const isRemoteMode = adminSession?.mode === 'supabase';
    const pendingActionCount = syncDiagnostics.pendingOutboxCount;
    const riskyActionsBlocked = !isRemoteMode || isOffline;
    const syncIssueCount = syncDiagnostics.failedOutboxCount + syncDiagnostics.staleOutboxCount;
    const detail = riskyActionsBlocked
      ? `${pendingActionCount} accion(es) pendientes. Acciones criticas como cierre de caja, reembolsos, archivo de productos y ajustes grandes requieren remoto.`
      : pendingActionCount > 0
        ? `${pendingActionCount} accion(es) esperan sincronizacion; puedes reintentar cada pedido/producto desde outbox.`
        : 'Remoto activo y sin acciones locales pendientes.';

    return {
      detail,
      isOffline,
      isRemoteMode,
      pendingActionCount,
      riskyActionsBlocked,
      syncIssueCount,
    };
  }, [
    adminSession?.mode,
    isOffline,
    syncDiagnostics.failedOutboxCount,
    syncDiagnostics.pendingOutboxCount,
    syncDiagnostics.staleOutboxCount,
  ]);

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

  const {
    campaignCustomers,
    customerCrmStats,
    customerInsights,
    customerLoyaltyActionReport,
    customerMarketingSummaries,
    customerProfitabilityReport,
    filteredCustomers,
    postSaleExperienceReport,
    weeklyMarketingCalendar,
    whatsappCampaignAssistantReport,
  } = useAdminCustomersDomain({
    claims: visibleOrderClaims,
    customerSearchTerm,
    customerSegmentFilter,
    fallbackMargin: reportMarginValue,
    now: sessionClock,
    orders: sortedOrders,
    paymentReconciliationReport,
    preparations: visibleOrderPreparations,
    products: visibleProducts,
    profiles: customerProfiles,
    promotions,
    returnsRefundsReport,
  });
  const todayActionCenterReport = useMemo<TodayActionCenterReport>(
    () =>
      buildTodayActionCenterReport({
        customerLoyaltyActionReport,
        delayedOrders,
        inventoryBatchExpiryReport,
        lowStockProducts,
        now: sessionClock,
        orders: visibleOrders,
        paymentReconciliationReport,
        smartPurchasePlan,
        stockRiskProducts,
      }),
    [
      customerLoyaltyActionReport,
      delayedOrders,
      inventoryBatchExpiryReport,
      lowStockProducts,
      paymentReconciliationReport,
      sessionClock,
      smartPurchasePlan,
      stockRiskProducts,
      visibleOrders,
    ],
  );
  const ownerDailyAssistantReport = useMemo<OwnerDailyAssistantReport>(
    () =>
      buildOwnerDailyAssistantReport({
        activeCashShiftOpen: Boolean(activeCashShift),
        cashCloseStats,
        dashboardStats,
        delayedOrderCount: delayedOrders.length,
        now: sessionClock,
        paymentReconciliationReport,
        readyOrderCount: readyOrders.length,
        stockoutPredictionReport,
        todayActionCenterReport,
      }),
    [
      activeCashShift,
      cashCloseStats,
      dashboardStats,
      delayedOrders.length,
      paymentReconciliationReport,
      readyOrders.length,
      sessionClock,
      stockoutPredictionReport,
      todayActionCenterReport,
    ],
  );
  const likelyReorderCustomerReport = useMemo<LikelyReorderCustomerReport>(
    () =>
      buildLikelyReorderCustomerReport({
        customerLoyaltyActionReport,
        customerProfitabilityReport,
        now: sessionClock,
      }),
    [customerLoyaltyActionReport, customerProfitabilityReport, sessionClock],
  );
  const ownerWeeklySummaryReport = useMemo<OwnerWeeklySummaryReport>(
    () =>
      buildOwnerWeeklySummaryReport({
        dependencyRiskReport,
        hiddenLossCenterReport,
        now: sessionClock,
        operationalComplianceMonitorReport,
        productCategoryProfitabilityReport,
        recurringClaimsReport,
        riskyOrderDetectorReport,
        smartPricingControlReport,
        supplierProductComparatorReport,
      }),
    [
      dependencyRiskReport,
      hiddenLossCenterReport,
      operationalComplianceMonitorReport,
      productCategoryProfitabilityReport,
      recurringClaimsReport,
      riskyOrderDetectorReport,
      sessionClock,
      smartPricingControlReport,
      supplierProductComparatorReport,
    ],
  );
  const tomorrowAgendaReport = useMemo<TomorrowAgendaReport>(
    () =>
      buildTomorrowAgendaReport({
        customerLoyaltyActionReport,
        now: sessionClock,
        operationalTasksReport,
        ownerReplenishmentReport,
        paymentReconciliationReport,
        pickPackDispatchReport,
        productTrafficLightReport,
        staffPlanningReport,
        stockoutPredictionReport,
      }),
    [
      customerLoyaltyActionReport,
      operationalTasksReport,
      ownerReplenishmentReport,
      paymentReconciliationReport,
      pickPackDispatchReport,
      productTrafficLightReport,
      sessionClock,
      staffPlanningReport,
      stockoutPredictionReport,
    ],
  );
  const teamActionRankingReport = useMemo<TeamActionRankingReport>(
    () =>
      buildTeamActionRankingReport({
        customerLoyaltyActionReport,
        orders: visibleOrders,
        pickPackDispatchReport,
        preparationQualityReport,
        teamMembers: visibleTeamMembers,
      }),
    [
      customerLoyaltyActionReport,
      pickPackDispatchReport,
      preparationQualityReport,
      visibleOrders,
      visibleTeamMembers,
    ],
  );
  const vipCustomerPanelReport = useMemo<VipCustomerPanelReport>(
    () =>
      buildVipCustomerPanelReport({
        customerLoyaltyActionReport,
        customerProfitabilityReport,
      }),
    [customerLoyaltyActionReport, customerProfitabilityReport],
  );
  const goalsBonusesReport = useMemo<GoalsBonusesReport>(
    () =>
      buildGoalsBonusesReport({
        cashClosures: visibleCashClosures,
        customers: customerInsights,
        fallbackMargin: reportMarginValue,
        now: sessionClock,
        orderQualityReport: advancedOrderQualityReport,
        operationalSlaReport,
        orders: visibleOrders,
        products: visibleProducts,
        teamMembers: visibleTeamMembers,
      }),
    [
      advancedOrderQualityReport,
      customerInsights,
      operationalSlaReport,
      reportMarginValue,
      sessionClock,
      visibleCashClosures,
      visibleOrders,
      visibleProducts,
      visibleTeamMembers,
    ],
  );

  const advancedPromotionReport = useMemo<AdvancedPromotionReport>(
    () =>
      promotions
        ? buildAdvancedPromotionReport({
            customerMarketingSummaries,
            minMarginRate: reportMarginValue,
            now: sessionClock,
            products: visibleProducts,
            promotions,
          })
        : {
            blocksPromotionChanges: false,
            generatedAt: sessionClock.toISOString(),
            signals: [],
            summary: {
              activeRuleCount: 0,
              autoBlockedCount: 0,
              blockedCount: 0,
              crmSegmentRuleCount: 0,
              dynamicComboCount: 0,
              hourlyRuleCount: 0,
              readyCount: 0,
              reviewCount: 0,
              segmentCouponCount: 0,
              stockLimitedCount: 0,
              storeScopedRuleCount: 0,
              twoForOneCandidateCount: 0,
              volumeDiscountCandidateCount: 0,
              weekdayRuleCount: 0,
            },
          },
    [customerMarketingSummaries, promotions, reportMarginValue, sessionClock, visibleProducts],
  );
  const promotionExperimentReport = useMemo<PromotionExperimentReport>(
    () =>
      buildPromotionExperimentReport({
        claims: visibleOrderClaims,
        customerInsights,
        minMarginRate: reportMarginValue,
        now: sessionClock,
        orders: visibleOrders,
        products: visibleProducts,
        promotions,
      }),
    [
      customerInsights,
      promotions,
      reportMarginValue,
      sessionClock,
      visibleOrderClaims,
      visibleOrders,
      visibleProducts,
    ],
  );
  const promotionResultControlReport = useMemo<PromotionResultControlReport>(
    () => buildPromotionResultControlReport({ promotionExperimentReport }),
    [promotionExperimentReport],
  );
  const campaignAttributionReport = useMemo<CampaignAttributionReport>(
    () =>
      buildCampaignAttributionReport({
        auditEvents: visibleAuditEvents,
        claims: visibleOrderClaims,
        customerInsights,
        fallbackMargin: reportMarginValue,
        now: sessionClock,
        orders: visibleOrders,
        products: visibleProducts,
        promotions,
      }),
    [
      customerInsights,
      promotions,
      reportMarginValue,
      sessionClock,
      visibleAuditEvents,
      visibleOrderClaims,
      visibleOrders,
      visibleProducts,
    ],
  );
  const channelCostCenterReport = useMemo<ChannelCostCenterReport>(
    () =>
      buildChannelCostCenterReport({
        auditEvents: visibleAuditEvents,
        campaignAttributionReport,
        claims: visibleOrderClaims,
        customerInsights,
        fallbackMargin: reportMarginValue,
        now: sessionClock,
        orders: visibleOrders,
        paymentReconciliationReport,
        products: visibleProducts,
      }),
    [
      campaignAttributionReport,
      customerInsights,
      paymentReconciliationReport,
      reportMarginValue,
      sessionClock,
      visibleAuditEvents,
      visibleOrderClaims,
      visibleOrders,
      visibleProducts,
    ],
  );

  const adminDomainStores = useMemo<AdminDomainStores>(() => ({
    backup: {
      backupCount: backupRecords.length,
    },
    customers: {
      insightCount: customerInsights.length,
      profileCount: Object.keys(customerProfiles).length,
      visibleCount: filteredCustomers.length,
    },
    finance: {
      cashClosureCount: visibleCashClosures.length,
      expenseCount: visibleOperatingExpenses.length,
      hasOpenShift: Boolean(activeCashShift),
      purchaseCount: visiblePurchaseEntries.length,
    },
    ops: {
      activeTab,
      alertCount: operationalAlerts.length,
      notificationCount: operationalNotifications.length,
      realtimeStatus,
    },
    orders: {
      activeCount: visibleOrders.filter((order) => order.status !== 'cancelled' && order.status !== 'delivered').length,
      delayedCount: delayedOrders.length,
      filteredCount: filteredOrders.length,
      totalCount: orders.length,
      visibleCount: visibleOrders.length,
    },
    products: {
      criticalStockCount: criticalStockProducts.length,
      filteredCount: filteredProducts.length,
      lowStockCount: lowStockProducts.length,
      totalCount: products.length,
      visibleCount: visibleProducts.length,
    },
    reports: {
      appErrorCount: appErrorEvents.length,
      auditEventCount: visibleAuditEvents.length,
      snapshotCount: reportSnapshots.length,
    },
    sync: {
      eventCount: syncEvents.length,
      failedOrConflictCount: outboxEntries.filter((entry) => entry.status === 'failed' || entry.status === 'conflict').length,
      outboxCount: outboxEntries.length,
    },
    team: {
      permissionOverrideCount: adminPermissionOverrides.length,
      presenceCount: adminPresences.length,
      visibleMemberCount: visibleTeamMembers.length,
    },
  }), [
    activeCashShift,
    activeTab,
    adminPermissionOverrides.length,
    adminPresences.length,
    appErrorEvents.length,
    backupRecords.length,
    criticalStockProducts.length,
    customerInsights.length,
    customerProfiles,
    delayedOrders.length,
    filteredCustomers.length,
    filteredOrders.length,
    filteredProducts.length,
    lowStockProducts.length,
    operationalAlerts.length,
    operationalNotifications.length,
    orders.length,
    outboxEntries,
    products.length,
    realtimeStatus,
    reportSnapshots.length,
    syncEvents.length,
    visibleAuditEvents.length,
    visibleCashClosures.length,
    visibleOperatingExpenses.length,
    visibleOrders,
    visibleProducts.length,
    visiblePurchaseEntries.length,
    visibleTeamMembers.length,
  ]);

  const {
    exportAccountingCsv,
    exportCashClosuresCsv,
    exportDigitalPaymentLedgerCsv,
    exportExecutiveBiCsv,
    exportReport,
    exportSunatComplianceCsv,
    exportSyncDiagnostics,
  } = useAdminExports({
    accountingMonthlyReport,
    cashClosures: visibleCashClosures,
    digitalPaymentLedgerReport,
    executiveBiReport,
    generateReportSnapshot,
    onRecordAudit: recordAdminAudit,
    operatingExpenses: visibleOperatingExpenses,
    reportEndDate,
    reportMarginValue,
    reportSnapshot,
    reportStartDate,
    selectedStoreLabel,
    sunatComplianceReport,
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
          storeId: DEFAULT_STORE_ID,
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
  }, [adminSession?.email, inactivityStatus.isLocked, isLoggedIn, lastAdminActivityAt, recordAdminAudit]);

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
  }, [activeTab, backupRecords, canManageBackups, ensureDailyAutomaticBackup, isLoading, isLoggedIn, recordAdminError]);

  const {
    adjustStock,
    applyBulkProductVisibility,
    applyBulkRestock,
    exportProductsCsv,
    importProductsCsv,
    isUploadingProductImage,
    openProductModal: openProductModalBase,
    pickProductImage,
    removeProduct,
    restoreProduct,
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
    currentAdminEmail: adminSession?.email,
    currentStoreId: effectiveStoreId,
    onRecordAudit: recordAdminAudit,
    persistBackupRecord,
    productCsvDraft,
    productDraft,
    productExportRows: visibleProducts,
    products,
    requestStrongConfirmation,
    selectedProductIds,
    setProductCsvDraft,
    setProductDraft,
    setProducts,
    setSelectedProductIds,
    setStockMovements,
  });
  const productDraftLock = useMemo(
    () =>
      productDraft?.id
        ? findActiveRecordLock({
            entityId: productDraft.id,
            entityType: 'product',
            locks: adminRecordLocks,
            now: sessionClock,
          })
        : null,
    [adminRecordLocks, productDraft?.id, sessionClock],
  );
  const productDraftLockWarning = useMemo(
    () =>
      getRecordLockWarning({
        currentAdminEmail: adminSession?.email,
        lock: productDraftLock,
        now: sessionClock,
      }),
    [adminSession?.email, productDraftLock, sessionClock],
  );
  const releaseActiveProductLock = useCallback(async () => {
    if (!activeProductLock) {
      return;
    }

    const nextLocks = await releaseAdminRecordLock({
      adminEmail: adminSession?.email,
      entityId: activeProductLock.entityId,
      entityType: activeProductLock.entityType,
    });

    setAdminRecordLocks(nextLocks);
    setActiveProductLock(null);
  }, [activeProductLock, adminSession?.email]);
  const openProductModal = useCallback(async (product?: Product) => {
    if (product?.id) {
      const lock = createAdminRecordLock({
        adminEmail: adminSession?.email ?? 'admin-local',
        adminName: adminSession?.email,
        deviceId: adminDeviceId || undefined,
        entityId: product.id,
        entityLabel: product.name,
        entityType: 'product',
        sessionId: adminSession?.sessionId,
        storeId: product.storeId ?? effectiveStoreId,
        ttlMs: activeAdminRemoteConfig.alertRules.staleLockMinutes * 60 * 1000,
      });
      const result = await acquireAdminRecordLock({
        currentAdminEmail: adminSession?.email,
        lock,
      });

      setAdminRecordLocks(result.locks);

      if (!result.acquired) {
        Alert.alert(
          'Producto en edicion',
          getRecordLockWarning({
            currentAdminEmail: adminSession?.email,
            lock: result.lock,
            now: sessionClock,
          }) ?? 'Otro admin esta editando este registro.',
        );
        return;
      }

      setActiveProductLock(result.lock ?? lock);
    }

    openProductModalBase(product);
  }, [
    activeAdminRemoteConfig.alertRules.staleLockMinutes,
    adminDeviceId,
    adminSession?.email,
    adminSession?.sessionId,
    effectiveStoreId,
    openProductModalBase,
    sessionClock,
  ]);
  const closeProductModal = useCallback(() => {
    setProductDraft(null);
    releaseActiveProductLock().catch(() => undefined);
  }, [releaseActiveProductLock]);

  useEffect(() => {
    if (!productDraft && activeProductLock) {
      releaseActiveProductLock().catch(() => undefined);
    }
  }, [activeProductLock, productDraft, releaseActiveProductLock]);

  const canManagePurchases = canAccessTab('purchases');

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
    const paidAmount = Number(purchaseDraft.paidAmount);
    const paidAmountValue = purchaseDraft.paidAmount.trim() ? paidAmount : undefined;

    if (purchaseDraft.quantity.trim() && (Number.isNaN(quantity) || quantity <= 0)) {
      Alert.alert('Cantidad invalida', 'Ingresa una cantidad mayor a cero.');
      return null;
    }

    if (purchaseDraft.unitCost.trim() && (Number.isNaN(unitCost) || unitCost < 0)) {
      Alert.alert('Costo invalido', 'Ingresa un costo unitario valido.');
      return null;
    }

    if (purchaseDraft.paidAmount.trim() && (Number.isNaN(paidAmount) || paidAmount < 0)) {
      Alert.alert('Pago invalido', 'Ingresa un pago parcial valido o deja el campo vacio.');
      return null;
    }

    if (
      purchaseDraft.paidAmount.trim() &&
      purchaseDraft.quantity.trim() &&
      purchaseDraft.unitCost.trim() &&
      paidAmount > quantity * unitCost
    ) {
      Alert.alert('Pago mayor a la compra', 'El pago parcial no puede superar el monto total de la orden.');
      return null;
    }

    const commonInput = {
      expectedAt: purchaseDraft.expectedAt,
      note: purchaseDraft.note,
      paidAmount: paidAmountValue,
      paymentNote: purchaseDraft.paymentNote,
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
        storeId: normalizeStoreId(product.storeId),
        type: 'entry',
        reason: `Compra recibida ${receivedEntry.supplierName}`,
      },
      { syncRemote: false },
    );

    setStockMovements((current) => [movement, ...current].slice(0, 80));
    await savePurchaseEntry(receivedEntry);
    await saveInventoryLot(createInventoryLotFromPurchase(receivedEntry, {
      receivedBy: adminSession?.email,
    })).catch(() => undefined);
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
        storeId: normalizeStoreId(product.storeId),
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

  const approvePurchaseRecommendation = async (decision: OwnerReplenishmentDecision) => {
    if (!canManagePurchases) {
      Alert.alert('Accion no permitida', 'Tu rol no puede aprobar compras.');
      return;
    }

    const product = products.find((item) => item.id === decision.productId);

    if (!product) {
      Alert.alert('Producto no encontrado', 'No se puede aprobar una compra sin producto asociado.');
      return;
    }

    if (decision.suggestedQuantity <= 0) {
      Alert.alert('Cantidad invalida', 'La recomendacion no tiene unidades sugeridas.');
      return;
    }

    const unitCost = decision.cashCommitment > 0
      ? decision.cashCommitment / decision.suggestedQuantity
      : product.cost ?? 0;
    const entry: PurchaseEntry = {
      ...createPendingPurchaseOrder({
        createdAt: new Date().toISOString(),
        note: `Aprobado desde recomendador: ${decision.recommendation}`,
        product,
        quantity: decision.suggestedQuantity,
        supplierName: decision.supplierName,
        unitCost,
      }),
      approvalStatus: 'approved',
      approvedAt: new Date().toISOString(),
      approvedBy: adminSession?.email ?? 'owner',
    };

    await savePurchaseEntry(entry);
    await refreshPurchaseEntries();
    setSelectedPurchaseProductId(entry.productId);
    setPurchaseDraft((current) => ({
      ...emptyPurchaseDraft,
      productId: current.productId || entry.productId,
      supplierName: entry.supplierName,
      unitCost: String(entry.unitCost),
    }));
    await recordAdminAudit(
      'purchase_recommendation_approved',
      'stock',
      entry.productId,
      `${entry.productName}: ${entry.quantity} aprobado con ${entry.supplierName}`,
      'normal',
      {
        approved_by: entry.approvedBy ?? 'owner',
        cash_commitment: decision.cashCommitment,
        recommendation_status: decision.status,
      },
    );
    Alert.alert('Compra aprobada', `${entry.productName} quedo como orden pendiente para recibir.`);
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

  const { openOperationalAlert } = useAdminActionBus({
    setActiveTab,
    setCourierFilter,
    setOrderFilter,
    setPaymentFilter,
    setProductFilter,
    setSelectedCategoryId,
  });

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

  const upsertTeamMember = async (email: string, role: AdminRole, storeId = teamDraftStoreId) => {
    if (!canManageTeam) {
      Alert.alert('Accion no permitida', 'Tu rol no puede gestionar el equipo.');
      return;
    }

    const normalizedEmail = email.trim().toLowerCase();
    const currentMember = teamMembers.find((member) => member.email === normalizedEmail);
    const normalizedStoreId = normalizeStoreId(storeId || currentMember?.storeId || DEFAULT_STORE_ID);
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
        const savedMember = await saveAdminTeamMember(normalizedEmail, role, normalizedStoreId);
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
          `${roleLabels[savedMember.role]} - ${formatStoreScopeLabel(savedMember.storeId ?? DEFAULT_STORE_ID)}`,
          currentMember && currentMember.role !== savedMember.role ? 'high' : 'normal',
          { storeId: normalizeStoreId(savedMember.storeId) },
        );
        setTeamDraftEmail('');
        setTeamDraftRole('seller');
        setTeamDraftStoreId(DEFAULT_STORE_ID);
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
      const roleApproval = buildCriticalApprovalRequirement({
        action: 'admin_role_change',
        currentLabel: roleLabels[currentMember.role],
        nextLabel: roleLabels[role],
        targetLabel: normalizedEmail,
      });

      requestStrongConfirmation({
        action: 'change_admin_role',
        approvalRequirement: roleApproval,
        detail: `${roleApproval.detail} (${formatStoreScopeLabel(normalizedStoreId)})`,
        entityId: normalizedEmail,
        entityType: 'admin_user',
        message: roleApproval.message,
        minimumReasonLength: roleApproval.minimumReasonLength,
        onConfirm: saveTeamMember,
        phrase: buildStrongConfirmationPhrase('change_admin_role', normalizedEmail),
        reasonLabel: 'Motivo del cambio de rol',
        reasonRequired: roleApproval.requiresReason,
        requiresOwnerApproval: roleApproval.requiresOwner,
        title: roleApproval.title,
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
      minimumReasonLength: 12,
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
      reasonLabel: 'Motivo para quitar acceso',
      reasonRequired: true,
      requiresOwnerApproval: true,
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
    if (!canManageScopedCash) {
      Alert.alert(
        'Accion no permitida',
        isGlobalStoreScope ? 'Selecciona una sucursal especifica para cerrar caja.' : 'Tu rol no puede cerrar caja.',
      );
      return;
    }

    const cashDifferenceApproval = Math.abs(cashClosurePreview.difference) >= 0.01
      ? buildCriticalApprovalRequirement({
          action: 'cash_close_difference',
          difference: cashClosurePreview.difference,
          targetLabel: cashClosurePreview.businessDate,
        })
      : null;

    requestStrongConfirmation({
      action: 'close_cash_day',
      approvalRequirement: cashDifferenceApproval ?? undefined,
      detail: cashDifferenceApproval?.detail ?? `${cashClosurePreview.businessDate} - esperado ${formatCurrency(cashClosurePreview.expectedTotal)}`,
      entityId: cashClosurePreview.businessDate,
      entityType: 'report',
      message: cashDifferenceApproval?.message ?? 'El cierre bloquea la caja del dia y deja una huella en la bitacora critica.',
      minimumReasonLength: cashDifferenceApproval?.minimumReasonLength,
      onConfirm: closeCashDay,
      phrase: buildStrongConfirmationPhrase('close_cash_day', cashClosurePreview.businessDate),
      reasonLabel: cashDifferenceApproval ? 'Motivo de diferencia' : undefined,
      reasonRequired: cashDifferenceApproval?.requiresReason,
      requiresRemote: true,
      requiresOwnerApproval: cashDifferenceApproval?.requiresOwner,
      title: cashDifferenceApproval?.title ?? 'Cerrar caja diaria',
    });
  };

  const dashboardModuleProps = {
    adminRole,
    auditEvents: visibleAuditEvents,
    activeCashShift,
    accountingMonthlyReport,
    businessHealthScoreReport,
    canManageCash: canManageScopedCash,
    cashCloseNote,
    cashCloseStats,
    cashClosurePreview,
    cashClosures: visibleCashClosures,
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
    dailyEmergencyModeReport,
    dangerousDiscountControlReport,
    decisionCashProjectionReport,
    dependencyRiskReport,
    demandForecastReport,
    delayedOrders,
    courierMembers,
    customerInsights,
    exportAccountingCsv,
    exportCashClosuresCsv,
    exportSyncDiagnostics,
    deceptiveProductsReport,
    dormantProductsReport,
    handleOutboxConflictResolution,
    hiddenLossCenterReport,
    adminPresenceCenter,
    adminRemoteConfigSummary,
    internalNotificationCenter,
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
    ownerDailyAssistantReport,
    ownerWeeklySummaryReport,
    offlineFirstReport,
    inventoryBatchExpiryReport,
    likelyReorderCustomerReport,
    lossShrinkageReport,
    operationalAlerts,
    operationalAnomalyReport,
    operationalEventLedgerReport,
    actionComplianceReport,
    postMortemReport,
    operationalAlertAcknowledgements: operationalHealthRemoteSnapshot.operationalAlertAcknowledgements,
    operationalAlertHistory,
    operationalComplianceMonitorReport,
    operationalDecisionSimulationReport,
    operationalHealthSummary,
    operationalHealthRuns: operationalHealthRemoteSnapshot.operationalHealthRuns,
    operationalIncidentCenter,
    operationsCommandCenter,
    operationalNotifications,
    operationalSlaReport,
    operationalTasksReport,
    ownerDecisionBookReport,
    operationalQueue,
    orderClaims: visibleOrderClaims,
    orderPreparationByOrderId,
    orderStatusHistoryByOrderId,
    multiStoreOperationsReport,
    orders: visibleOrders,
    outboxEntries,
    paymentReconciliationReport,
    pendingDecisionCenterReport,
    paymentSummary,
    productMarginHistoryReport,
    productTrafficLightReport,
    profitableComboSuggestionReport,
    promotionResultControlReport,
    recurringClaimsReport,
    riskyOrderDetectorReport,
    products: visibleProducts,
    purchaseEntries: visiblePurchaseEntries,
    projectedCashFlowReport,
    reportSnapshotHistory,
    smartDayCloseReport,
    privacyRetentionPolicy: DEFAULT_PRIVACY_RETENTION_POLICY,
    privacyRetentionSummary,
    realtimeStatus,
    roleOperationsReport,
    resolvingOutboxId,
    openCashShift,
    onCreateReportSnapshot: createReportSnapshotNow,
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
    setCustomerSearchTerm,
    setProductFilter,
    setProductSearchTerm,
    setSelectedCategoryId,
    sendingExternalAlertId,
    sensitiveChangeAuditReport,
    sortedOrders,
    smartPricingControlReport,
    staffPlanningReport,
    storeRiskMapReport,
    supplierEarlyWarningReport,
    supplierProductComparatorReport,
    teamActionRankingReport,
    statusCounts,
    stockMovements: visibleStockMovements,
    stockoutPredictionReport,
    syncDiagnostics,
    syncEvents,
    todayActionCenterReport,
    topProducts,
    tomorrowAgendaReport,
    trappedCashMapReport,
    unifiedAccountingLedgerReport,
    updateOrderStatus,
    vipCustomerPanelReport,
    weeklyCashPredictionReport,
  } satisfies DashboardModuleProps;

  const productsModuleProps = {
    adjustStock,
    advancedInventoryReport,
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
    catalogQualityReport,
    competitivePricingReport,
    categoryCounts,
    dashboardStats,
    delayedOrders,
    exportProductsCsv,
    filteredOrders,
    filteredProducts,
    importProductsCsv,
    inventoryBatchExpiryReport,
    inventoryReconciliation,
    isReconcilingInventory,
    lowStockProducts,
    openProductModal,
    optimalAssortmentReport,
    orders: visibleOrders,
    paginatedProducts,
    pricingGuardReport,
    productCategoryProfitabilityReport,
    productCsvDraft,
    productFilter,
    products: visibleProducts,
    productSearchTerm,
    productSort,
    refreshInventoryReconciliation,
    remoteProductSnapshots: visibleRemoteProductSnapshots,
    removeProduct,
    restoreProduct,
    salesCatalogHealthReport,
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
    entries: visiblePurchaseEntries,
    intelligentPurchasingReport,
    onChangeDraft: updatePurchaseDraft,
    onCreatePending: createPendingPurchase,
    onReceiveDraft: receiveDraftPurchase,
    onReceiveEntry: receivePendingPurchase,
    onApproveRecommendation: approvePurchaseRecommendation,
    onSelectProduct: selectPurchaseProduct,
    ownerReplenishmentReport,
    products: visibleProducts,
    procureToPayReport,
    smartPurchasePlan,
    supplier360Report,
    supplierPayableReport,
    selectedProductId: selectedPurchaseProductId,
  } satisfies PurchasesModuleProps;

  const ordersModuleProps = {
    adminRole,
    advanceReturnRefundWorkflow,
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
    orderClaims: visibleOrderClaims,
    orderClaimsByOrderId: groupedOrderClaimsByOrderId,
    orderPreparationByOrderId,
    advancedOrderQualityReport,
    preparationQualityReport,
    orders: visibleOrders,
    orderSearchTerm,
    orderStatusHistoryByOrderId,
    orderStockMovementsByOrderId,
    paginatedOrders,
    paymentFilter,
    paymentMethods,
    paymentReconciliationReport,
    pickPackDispatchReport,
    markOrderOnTheWay,
    returnsRefundsReport,
    recordDeliveryIssue,
    registerOrderClaim,
    saveOrderPreparationChecklist,
    support360Report,
    supportCenterReport,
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
    customerLoyaltyActionReport,
    customerProfitabilityReport,
    whatsappCampaignAssistantReport,
    postSaleExperienceReport,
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
    auditEvents: visibleAuditEvents,
    AuditTrailPanel,
    BarChart3,
    canViewReports,
    Clock3,
    CreditCard,
    DollarSign,
    Download,
    EmptyAdminState,
    channelCostCenterReport,
    customerProfitabilityReport,
    exportReport,
    exportExecutiveBiCsv,
    exportSunatComplianceCsv,
    formatCurrency,
    formatOrderDate,
    generateReportSnapshot: generateReportSnapshotAsync,
    isGeneratingReport,
    OrderCalendarPanel,
    paymentSummary,
    PaymentSummaryPanel,
    Pressable,
    profitMargin,
    reportEndDate,
    reportGeneratedAt,
    ReportProductsPanel,
    reportSnapshot,
    reportSnapshotSource,
    executiveBiReport,
    sunatComplianceReport,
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

  const financialReconciliationModuleProps = {
    canManagePayments: canUseFinancialReconciliation && (adminRole === 'owner' || adminRole === 'cashier'),
    canViewFinance: canUseFinancialReconciliation && canAccessTab('finance'),
    EmptyAdminState,
    exportDigitalPaymentLedgerCsv,
    isGlobalStoreScope,
    advancedReport: advancedFinancialReconciliationReport,
    ledgerReport: digitalPaymentLedgerReport,
    ordersById: visibleOrdersById,
    selectedStoreLabel,
    styles,
    updateOrderPaymentStatus,
  } satisfies FinancialReconciliationModuleProps;

  const renderDashboard = () => <DashboardModule {...dashboardModuleProps} />;

  const renderPos = () => (
    <PosModule
      activeCashShift={activeCashShift}
      canSell={canAccessTab('pos')}
      cashierEmail={adminSession?.email}
      currentStoreId={effectiveStoreId}
      orders={visibleOrders}
      products={visibleProducts}
      remoteConfig={activeAdminRemoteConfig}
      setOrders={setOrders}
      setProducts={setProducts}
      setStockMovements={setStockMovements}
      onRecordAudit={recordAdminAudit}
    />
  );

  const renderProducts = () => <ProductsContainer {...productsModuleProps} />;

  const renderPurchases = () => <PurchasesModule {...purchasesModuleProps} />;

  const renderOrders = () => <OrdersContainer {...ordersModuleProps} />;

  const renderCustomers = () => <CustomersModule {...customersModuleProps} />;

  const renderPromotions = () => (
    <PromotionsModule
      AdminField={AdminField}
      advancedPromotionReport={advancedPromotionReport}
      adminCategories={adminCategories}
      canManagePromotions={canUseAdvancedPromotions}
      categoryDraft={categoryDraft}
      comboDraft={comboDraft}
      customerMarketingSummaries={customerMarketingSummaries}
      EmptyAdminState={EmptyAdminState}
      loading={<AdminLoadingState />}
      openSegmentCampaign={openSegmentCampaign}
      campaignAttributionReport={campaignAttributionReport}
      products={visibleProducts}
      promotionExperimentReport={promotionExperimentReport}
      promotionMarginGuard={promotionMarginGuard}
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
      approvalRequests={approvalRequests}
      canManageTeam={canManageTeam}
      currentAdminEmail={adminSession?.email}
      EmptyAdminState={EmptyAdminState}
      goalsBonusesReport={goalsBonusesReport}
      removeTeamMember={removeTeamMember}
      resolveApprovalRequest={resolveApprovalRequest}
      securityGovernanceReport={adminSecurityGovernanceReport}
      setTeamDraftEmail={setTeamDraftEmail}
      setTeamDraftRole={setTeamDraftRole}
      setTeamDraftStoreId={setTeamDraftStoreId}
      styles={styles}
      storeOptions={storeOptions}
      teamDraftEmail={teamDraftEmail}
      teamDraftRole={teamDraftRole}
      teamDraftStoreId={teamDraftStoreId}
      teamMembers={visibleTeamMembers}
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
      canManageBackups={canUseBackupRecoveryDrill}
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

  const renderFinance = () => <FinancialReconciliationModule {...financialReconciliationModuleProps} />;

  if (!isLoggedIn) {
    return renderLogin();
  }

  return (
    <AdminDomainStoresProvider value={adminDomainStores}>
      <AdminDataProvider
        value={{
          activeTab,
          canUseGlobalStoreScope,
          effectiveStoreId,
          isLoading,
          isGlobalStoreScope,
          observability: adminObservability,
          offlineMode: adminOfflineMode,
          orderCount: visibleOrders.length,
          outboxCount: outboxEntries.length,
          productCount: visibleProducts.length,
          selectedStoreId,
          setActiveTab,
          setSelectedStoreId,
          storeOptions,
        }}
      >
        <AdminSessionProvider
          value={{
            adminRole,
            adminSession,
            canAccessTab,
            inactivityLabel: inactivityStatus.label,
            isLoading,
            isSessionExpired: sessionExpiryStatus.isExpired,
            onLogout: handleLogout,
            sessionExpiryLabel: sessionExpiryStatus.label,
          }}
        >
          <AdminShell
            markActivity={markAdminActivity}
            renderers={{
              backup: renderBackupCenter,
              customers: renderCustomers,
              dashboard: renderDashboard,
              finance: renderFinance,
              orders: renderOrders,
              pos: renderPos,
              products: renderProducts,
              purchases: renderPurchases,
              promotions: renderPromotions,
              reports: renderReports,
              team: renderTeam,
            }}
          >
            <ProductModal
              canEditPrice={canEditProductPrice}
              canEditStock={canEditProductStock}
              canEditVisibility={canEditProductVisibility}
              categories={adminCategories}
              draft={productDraft}
              isUploadingImage={isUploadingProductImage}
              locked={Boolean(productDraftLockWarning)}
              lockWarning={productDraftLockWarning}
              onChange={updateDraft}
              onClose={closeProductModal}
              onPickImage={pickProductImage}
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
              reason={strongConfirmationReason}
              request={strongConfirmation}
              onChangeInput={setStrongConfirmationInput}
              onChangeReason={setStrongConfirmationReason}
              onClose={closeStrongConfirmation}
              onConfirm={confirmStrongAction}
            />
          </AdminShell>
        </AdminSessionProvider>
      </AdminDataProvider>
    </AdminDomainStoresProvider>
  );
}

export default function AdminApp() {
  return (
    <AppErrorBoundary
      appSurface="admin"
      fallbackMessage="Ya registramos el error para revision. Intenta cargar el panel nuevamente."
      fallbackTitle="El panel necesita recargarse"
      screen="admin-root"
      onError={recordAdminBoundaryError}
    >
      <AdminAppContent />
    </AppErrorBoundary>
  );
}
