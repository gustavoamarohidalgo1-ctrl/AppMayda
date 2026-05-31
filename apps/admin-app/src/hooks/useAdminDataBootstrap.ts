import AsyncStorage from '@react-native-async-storage/async-storage';
import { useCallback, useEffect, useRef } from 'react';
import { Alert } from 'react-native';
import type { Dispatch, SetStateAction } from 'react';

import {
  type AdminLoginLockState,
  type AdminPermissionOverride,
  type AdminPresence,
  type AdminRecordLock,
  type AdminRemoteConfig,
  type AdminOrder,
  type AdminOrderCourierHistoryEvent,
  type AdminOrderPaymentHistoryEvent,
  type AdminOrderStatusHistoryEvent,
  type AdminRole,
  type AdminSession,
  type AdminTab,
  type AdminTeamMember,
  type AppErrorEvent,
  type AuditEvent,
  type CashClosure,
  type Category,
  type CustomerProfile,
  type OperatingExpense,
  type OrderClaim,
  type OrderPreparationRecord,
  type Product,
  type PurchaseEntry,
  type RemoteProductSnapshot,
  type ReportSnapshot,
  type StockMovement,
  type StoredAdminBackupRecord,
  canAdminAccessTabWithOverrides,
  clearAdminLoginLock,
  flushQueuedOrders,
  getDefaultTabForRole,
  loadAdminDeviceId,
  loadAdminOrderCourierHistory,
  loadAdminOrderPaymentHistory,
  loadAdminOrders,
  loadAdminOrderStatusHistory,
  loadAdminSession,
  loadAdminTeamMembers,
  loadAdminPermissionOverrides,
  loadAdminPresences,
  loadAdminRecordLocks,
  loadAdminRemoteConfigs,
  loadAppErrorEvents,
  loadAuditEvents,
  loadCashClosures,
  loadCustomerProfiles,
  loadOperatingExpenses,
  loadOrderClaims,
  loadOrderPreparations,
  loadPurchaseEntries,
  loadStoredAdminBackups,
  loadReportSnapshots,
  loadStockMovements,
  signOutAdmin,
  subscribeAdminRealtime,
} from '@appmayda/shared/admin';
import { loadCategories, loadProducts, loadPromotions, loadRemoteProductSnapshots } from '@appmayda/shared/catalog';
import type { PromotionSettings } from '@appmayda/shared/catalog';
import {
  type OutboxConflictResolution,
  type OutboxEntry,
  type SyncEvent,
  loadOutboxEntries,
  loadSyncEvents,
  processOutboxQueue,
  readJsonStorage,
  resolveOutboxEntry,
} from '@appmayda/shared/sync';

import type { RealtimeStatus } from '../types/admin';
import {
  getAdminDomainsForTab,
  shouldRefreshAdminDomainForTab,
  type AdminDomainKey,
} from '../stores/AdminDomainStores';
import { adminQueryClient, getAdminQueryDomainStaleMs } from '../services/adminQueryClient';

type UseAdminDataBootstrapParams = {
  activeTab: AdminTab;
  adminEmail?: string;
  adminPermissionOverrides: AdminPermissionOverride[];
  adminRole: AdminRole;
  isLoggedIn: boolean;
  isOffline: boolean;
  isReconcilingInventory: boolean;
  isRetryingSync: boolean;
  loginLockStorageKey: string;
  reportMarginStorageKey: string;
  sessionExpiryStatus: { isExpired: boolean };
  setActiveTab: Dispatch<SetStateAction<AdminTab>>;
  setAdminCategories: Dispatch<SetStateAction<Category[]>>;
  setAdminDeviceId: Dispatch<SetStateAction<string>>;
  setAdminPermissionOverrides: Dispatch<SetStateAction<AdminPermissionOverride[]>>;
  setAdminPresences: Dispatch<SetStateAction<AdminPresence[]>>;
  setAdminRecordLocks: Dispatch<SetStateAction<AdminRecordLock[]>>;
  setAdminRemoteConfigs: Dispatch<SetStateAction<AdminRemoteConfig[]>>;
  setAdminSession: Dispatch<SetStateAction<AdminSession | null>>;
  setAppErrorEvents: Dispatch<SetStateAction<AppErrorEvent[]>>;
  setAuditEvents: Dispatch<SetStateAction<AuditEvent[]>>;
  setBackupRecords: Dispatch<SetStateAction<StoredAdminBackupRecord[]>>;
  setCashClosures: Dispatch<SetStateAction<CashClosure[]>>;
  setCustomerProfiles: Dispatch<SetStateAction<Record<string, CustomerProfile>>>;
  setIsLoading: Dispatch<SetStateAction<boolean>>;
  setIsLoggedIn: Dispatch<SetStateAction<boolean>>;
  setIsReconcilingInventory: Dispatch<SetStateAction<boolean>>;
  setIsRetryingSync: Dispatch<SetStateAction<boolean>>;
  setLoginLockState: Dispatch<SetStateAction<AdminLoginLockState>>;
  setOrderCourierHistory: Dispatch<SetStateAction<AdminOrderCourierHistoryEvent[]>>;
  setOrderPaymentHistory: Dispatch<SetStateAction<AdminOrderPaymentHistoryEvent[]>>;
  setOrders: Dispatch<SetStateAction<AdminOrder[]>>;
  setOrderClaims: Dispatch<SetStateAction<OrderClaim[]>>;
  setOrderPreparations: Dispatch<SetStateAction<OrderPreparationRecord[]>>;
  setOrderStatusHistory: Dispatch<SetStateAction<AdminOrderStatusHistoryEvent[]>>;
  setOperatingExpenses: Dispatch<SetStateAction<OperatingExpense[]>>;
  setOutboxEntries: Dispatch<SetStateAction<OutboxEntry[]>>;
  setProducts: Dispatch<SetStateAction<Product[]>>;
  setProfitMargin: Dispatch<SetStateAction<string>>;
  setPromotions: Dispatch<SetStateAction<PromotionSettings | null>>;
  setPurchaseEntries: Dispatch<SetStateAction<PurchaseEntry[]>>;
  setRealtimeStatus: Dispatch<SetStateAction<RealtimeStatus>>;
  setRemoteProductSnapshots: Dispatch<SetStateAction<RemoteProductSnapshot[]>>;
  setReportSnapshots: Dispatch<SetStateAction<ReportSnapshot[]>>;
  setResolvingOutboxId: Dispatch<SetStateAction<string | null>>;
  setSessionClock: Dispatch<SetStateAction<Date>>;
  setStockMovements: Dispatch<SetStateAction<StockMovement[]>>;
  setSyncEvents: Dispatch<SetStateAction<SyncEvent[]>>;
  setTeamMembers: Dispatch<SetStateAction<AdminTeamMember[]>>;
  onApprovalsChanged?: () => Promise<unknown> | unknown;
  useSupabaseAuth: boolean;
};

const loadAdminQuery = <T,>(
  domain: AdminDomainKey,
  key: readonly unknown[],
  queryFn: () => Promise<T>,
  force = false,
) =>
  adminQueryClient.fetchQuery({
    domain,
    force,
    key,
    queryFn,
    staleMs: getAdminQueryDomainStaleMs(domain),
  });

const invalidateAdminDomains = (domains: AdminDomainKey[]) => {
  domains.forEach((domain) => adminQueryClient.invalidateDomain(domain));
};

export function useAdminDataBootstrap({
  activeTab,
  adminEmail,
  adminPermissionOverrides,
  adminRole,
  isLoggedIn,
  isOffline,
  isReconcilingInventory,
  isRetryingSync,
  loginLockStorageKey,
  reportMarginStorageKey,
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
  onApprovalsChanged,
  useSupabaseAuth,
}: UseAdminDataBootstrapParams) {
  const loadAdminData = useCallback(async () => {
    setIsLoading(true);
    const [
      storedCategories,
      storedProducts,
      storedOrders,
      storedOrderStatusHistory,
      storedOrderCourierHistory,
      storedOrderPaymentHistory,
      storedOrderClaims,
      storedOrderPreparations,
      storedTeamMembers,
      storedAdminPermissionOverrides,
      storedAdminPresences,
      storedAdminRecordLocks,
      storedAdminRemoteConfigs,
      storedMovements,
      storedAuditEvents,
      storedPromotions,
      storedPurchaseEntries,
      storedSyncEvents,
      storedOutboxEntries,
      storedCustomerProfiles,
      storedCashClosures,
      storedOperatingExpenses,
      storedRemoteSnapshots,
      storedReportSnapshots,
      storedBackupRecords,
      storedAppErrorEvents,
      storedMargin,
    ] = await Promise.all([
      loadAdminQuery('products', ['categories'], loadCategories),
      loadAdminQuery('products', ['products', 'private'], () => loadProducts({ includePrivateFields: true })),
      loadAdminQuery('orders', ['orders'], loadAdminOrders),
      loadAdminQuery('orders', ['orders', 'status-history'], loadAdminOrderStatusHistory),
      loadAdminQuery('orders', ['orders', 'courier-history'], loadAdminOrderCourierHistory),
      loadAdminQuery('orders', ['orders', 'payment-history'], loadAdminOrderPaymentHistory),
      loadAdminQuery('orders', ['orders', 'claims'], loadOrderClaims),
      loadAdminQuery('orders', ['orders', 'preparations'], loadOrderPreparations),
      loadAdminQuery('team', ['team', 'members'], loadAdminTeamMembers),
      loadAdminQuery('team', ['team', 'permission-overrides'], loadAdminPermissionOverrides),
      loadAdminQuery('team', ['team', 'presences'], loadAdminPresences),
      loadAdminQuery('team', ['team', 'record-locks'], loadAdminRecordLocks),
      loadAdminQuery('ops', ['ops', 'remote-configs'], loadAdminRemoteConfigs),
      loadAdminQuery('products', ['products', 'stock-movements'], loadStockMovements),
      loadAdminQuery('reports', ['reports', 'audit-events'], loadAuditEvents),
      loadAdminQuery('products', ['products', 'promotions'], loadPromotions),
      loadAdminQuery('finance', ['finance', 'purchase-entries'], loadPurchaseEntries),
      loadAdminQuery('sync', ['sync', 'events'], loadSyncEvents),
      loadAdminQuery('sync', ['sync', 'outbox'], loadOutboxEntries),
      loadAdminQuery('customers', ['customers', 'profiles'], loadCustomerProfiles),
      loadAdminQuery('finance', ['finance', 'cash-closures'], loadCashClosures),
      loadAdminQuery('finance', ['finance', 'operating-expenses'], loadOperatingExpenses),
      loadAdminQuery('products', ['products', 'remote-snapshots'], () => loadRemoteProductSnapshots().catch(() => [])),
      loadAdminQuery('reports', ['reports', 'snapshots'], loadReportSnapshots),
      loadAdminQuery('backup', ['backup', 'records'], loadStoredAdminBackups),
      loadAdminQuery('reports', ['reports', 'app-errors'], loadAppErrorEvents),
      AsyncStorage.getItem(reportMarginStorageKey),
    ]);

    setAdminCategories(storedCategories);
    setProducts(storedProducts);
    setOrders(storedOrders);
    setOrderStatusHistory(storedOrderStatusHistory);
    setOrderCourierHistory(storedOrderCourierHistory);
    setOrderPaymentHistory(storedOrderPaymentHistory);
    setOrderClaims(storedOrderClaims);
    setOrderPreparations(storedOrderPreparations);
    setTeamMembers(storedTeamMembers);
    setAdminPermissionOverrides(storedAdminPermissionOverrides);
    setAdminPresences(storedAdminPresences);
    setAdminRecordLocks(storedAdminRecordLocks);
    setAdminRemoteConfigs(storedAdminRemoteConfigs);
    setStockMovements(storedMovements);
    setAuditEvents(storedAuditEvents);
    setPromotions(storedPromotions);
    setPurchaseEntries(storedPurchaseEntries);
    setSyncEvents(storedSyncEvents);
    setOutboxEntries(storedOutboxEntries);
    setCustomerProfiles(storedCustomerProfiles);
    setCashClosures(storedCashClosures);
    setOperatingExpenses(storedOperatingExpenses);
    setRemoteProductSnapshots(storedRemoteSnapshots);
    setReportSnapshots(storedReportSnapshots);
    setBackupRecords(storedBackupRecords);
    setAppErrorEvents(storedAppErrorEvents);

    if (storedMargin) {
      setProfitMargin(storedMargin);
    }

    setIsLoading(false);
  }, [
    reportMarginStorageKey,
    setAdminCategories,
    setAdminPermissionOverrides,
    setAdminPresences,
    setAdminRecordLocks,
    setAdminRemoteConfigs,
    setAppErrorEvents,
    setAuditEvents,
    setBackupRecords,
    setCashClosures,
    setCustomerProfiles,
    setIsLoading,
    setOperatingExpenses,
    setOrderClaims,
    setOrderCourierHistory,
    setOrderPaymentHistory,
    setOrderPreparations,
    setOrders,
    setOrderStatusHistory,
    setOutboxEntries,
    setProducts,
    setProfitMargin,
    setPromotions,
    setPurchaseEntries,
    setRemoteProductSnapshots,
    setReportSnapshots,
    setStockMovements,
    setSyncEvents,
    setTeamMembers,
  ]);
  const previousActiveTabRef = useRef(activeTab);
  const refreshActiveTabDomains = useCallback(async (tab: AdminTab) => {
    const domains = new Set(getAdminDomainsForTab(tab));
    const tasks: Array<Promise<unknown>> = [];

    if (domains.has('orders')) {
      tasks.push(
        Promise.all([
          loadAdminQuery('orders', ['orders'], loadAdminOrders),
          loadAdminQuery('orders', ['orders', 'status-history'], loadAdminOrderStatusHistory),
          loadAdminQuery('orders', ['orders', 'courier-history'], loadAdminOrderCourierHistory),
          loadAdminQuery('orders', ['orders', 'payment-history'], loadAdminOrderPaymentHistory),
          loadAdminQuery('orders', ['orders', 'claims'], loadOrderClaims),
          loadAdminQuery('orders', ['orders', 'preparations'], loadOrderPreparations),
        ]).then(([
          nextOrders,
          nextOrderStatusHistory,
          nextOrderCourierHistory,
          nextOrderPaymentHistory,
          nextOrderClaims,
          nextOrderPreparations,
        ]) => {
          setOrders(nextOrders);
          setOrderStatusHistory(nextOrderStatusHistory);
          setOrderCourierHistory(nextOrderCourierHistory);
          setOrderPaymentHistory(nextOrderPaymentHistory);
          setOrderClaims(nextOrderClaims);
          setOrderPreparations(nextOrderPreparations);
        }),
      );
    }

    if (domains.has('products')) {
      tasks.push(
        Promise.all([
          loadAdminQuery('products', ['categories'], loadCategories),
          loadAdminQuery('products', ['products', 'private'], () => loadProducts({ includePrivateFields: true })),
          loadAdminQuery('products', ['products', 'remote-snapshots'], () => loadRemoteProductSnapshots().catch(() => [])),
          loadAdminQuery('products', ['products', 'stock-movements'], loadStockMovements),
          loadAdminQuery('finance', ['finance', 'purchase-entries'], loadPurchaseEntries),
          loadAdminQuery('products', ['products', 'promotions'], loadPromotions),
        ]).then(([
          nextCategories,
          nextProducts,
          nextRemoteSnapshots,
          nextMovements,
          nextPurchaseEntries,
          nextPromotions,
        ]) => {
          setAdminCategories(nextCategories);
          setProducts(nextProducts);
          setRemoteProductSnapshots(nextRemoteSnapshots);
          setStockMovements(nextMovements);
          setPurchaseEntries(nextPurchaseEntries);
          setPromotions(nextPromotions);
        }),
      );
    }

    if (domains.has('finance')) {
      tasks.push(
        Promise.all([
          loadAdminQuery('finance', ['finance', 'cash-closures'], loadCashClosures),
          loadAdminQuery('finance', ['finance', 'operating-expenses'], loadOperatingExpenses),
          loadAdminQuery('finance', ['finance', 'purchase-entries'], loadPurchaseEntries),
        ]).then(([nextCashClosures, nextOperatingExpenses, nextPurchaseEntries]) => {
          setCashClosures(nextCashClosures);
          setOperatingExpenses(nextOperatingExpenses);
          setPurchaseEntries(nextPurchaseEntries);
        }),
      );
    }

    if (domains.has('customers')) {
      tasks.push(loadAdminQuery('customers', ['customers', 'profiles'], loadCustomerProfiles).then(setCustomerProfiles));
    }

    if (domains.has('sync')) {
      tasks.push(
        Promise.all([
          loadAdminQuery('sync', ['sync', 'events'], loadSyncEvents),
          loadAdminQuery('sync', ['sync', 'outbox'], loadOutboxEntries),
          loadAdminQuery('reports', ['reports', 'audit-events'], loadAuditEvents),
        ]).then(([nextSyncEvents, nextOutboxEntries, nextAuditEvents]) => {
          setSyncEvents(nextSyncEvents);
          setOutboxEntries(nextOutboxEntries);
          setAuditEvents(nextAuditEvents);
        }),
      );
    }

    if (domains.has('team')) {
      tasks.push(
        Promise.all([
          loadAdminQuery('team', ['team', 'members'], loadAdminTeamMembers),
          loadAdminQuery('team', ['team', 'permission-overrides'], loadAdminPermissionOverrides),
          loadAdminQuery('team', ['team', 'presences'], loadAdminPresences),
          loadAdminQuery('team', ['team', 'record-locks'], loadAdminRecordLocks),
        ]).then(([nextTeamMembers, nextPermissionOverrides, nextPresences, nextLocks]) => {
          setTeamMembers(nextTeamMembers);
          setAdminPermissionOverrides(nextPermissionOverrides);
          setAdminPresences(nextPresences);
          setAdminRecordLocks(nextLocks);
        }),
      );

      if (onApprovalsChanged) {
        tasks.push(Promise.resolve(onApprovalsChanged()));
      }
    }

    if (domains.has('ops')) {
      tasks.push(loadAdminQuery('ops', ['ops', 'remote-configs'], loadAdminRemoteConfigs).then(setAdminRemoteConfigs));
    }

    if (domains.has('reports')) {
      tasks.push(
        Promise.all([
          loadAdminQuery('reports', ['reports', 'snapshots'], loadReportSnapshots),
          loadAdminQuery('reports', ['reports', 'audit-events'], loadAuditEvents),
          loadAdminQuery('reports', ['reports', 'app-errors'], loadAppErrorEvents),
        ]).then(([nextSnapshots, nextAuditEvents, nextAppErrorEvents]) => {
          setReportSnapshots(nextSnapshots);
          setAuditEvents(nextAuditEvents);
          setAppErrorEvents(nextAppErrorEvents);
        }),
      );
    }

    if (domains.has('backup')) {
      tasks.push(loadAdminQuery('backup', ['backup', 'records'], loadStoredAdminBackups).then(setBackupRecords));
    }

    await Promise.all(tasks);
  }, [
    setAdminCategories,
    setAdminPermissionOverrides,
    setAdminPresences,
    setAdminRecordLocks,
    setAdminRemoteConfigs,
    setAppErrorEvents,
    setAuditEvents,
    setBackupRecords,
    setCashClosures,
    setCustomerProfiles,
    setOperatingExpenses,
    setOrderClaims,
    setOrderCourierHistory,
    setOrderPaymentHistory,
    setOrderPreparations,
    setOrders,
    setOrderStatusHistory,
    setOutboxEntries,
    setProducts,
    setPromotions,
    setPurchaseEntries,
    setRemoteProductSnapshots,
    setReportSnapshots,
    setStockMovements,
    setSyncEvents,
    setTeamMembers,
    onApprovalsChanged,
  ]);

  useEffect(() => {
    const bootAdmin = async () => {
      const [storedLoginLockState, deviceId] = await Promise.all([
        readJsonStorage<AdminLoginLockState>(loginLockStorageKey, clearAdminLoginLock()),
        loadAdminDeviceId(),
      ]);

      setLoginLockState(storedLoginLockState);
      setAdminDeviceId(deviceId);

      if (useSupabaseAuth) {
        const session = await loadAdminSession();

        if (session) {
          setAdminSession(session);
          setIsLoggedIn(true);
          await loadAdminData();
          return;
        }

        setIsLoading(false);
        return;
      }

      const localSession = await loadAdminSession();

      if (localSession) {
        setAdminSession(localSession);
        setIsLoggedIn(true);
      }

      await loadAdminData();
    };

    bootAdmin();
  }, [
    loadAdminData,
    loginLockStorageKey,
    setAdminDeviceId,
    setAdminSession,
    setIsLoading,
    setIsLoggedIn,
    setLoginLockState,
    useSupabaseAuth,
  ]);

  useEffect(() => {
    const timer = setInterval(() => {
      setSessionClock(new Date());
    }, 60000);

    return () => clearInterval(timer);
  }, [setSessionClock]);

  useEffect(() => {
    if (!isLoggedIn || !sessionExpiryStatus.isExpired) {
      return;
    }

    signOutAdmin()
      .then(() => {
        setAdminSession(null);
        setIsLoggedIn(false);
        Alert.alert('Sesion vencida', 'Vuelve a iniciar sesion para continuar en el panel administrador.');
      })
      .catch(() => undefined);
  }, [isLoggedIn, sessionExpiryStatus.isExpired, setAdminSession, setIsLoggedIn]);

  useEffect(() => {
    const canAccessCurrentTab = canAdminAccessTabWithOverrides({
      overrides: adminPermissionOverrides,
      role: adminRole,
      tab: activeTab,
      userEmail: adminEmail,
    });

    if (isLoggedIn && !canAccessCurrentTab) {
      const defaultTab = getDefaultTabForRole(adminRole);
      const canAccessDefaultTab = canAdminAccessTabWithOverrides({
        overrides: adminPermissionOverrides,
        role: adminRole,
        tab: defaultTab,
        userEmail: adminEmail,
      });

      setActiveTab(canAccessDefaultTab ? defaultTab : 'dashboard');
    }
  }, [activeTab, adminEmail, adminPermissionOverrides, adminRole, isLoggedIn, setActiveTab]);

  useEffect(() => {
    if (!isLoggedIn || isOffline) {
      previousActiveTabRef.current = activeTab;
      return;
    }

    if (previousActiveTabRef.current === activeTab) {
      return;
    }

    previousActiveTabRef.current = activeTab;
    refreshActiveTabDomains(activeTab).catch(() => undefined);
  }, [activeTab, isLoggedIn, isOffline, refreshActiveTabDomains]);

  useEffect(() => {
    if (!isLoggedIn || isOffline) {
      return;
    }

    processOutboxQueue()
      .then(() => {
        invalidateAdminDomains(['sync']);
        return Promise.all([
          loadAdminQuery('sync', ['sync', 'events'], loadSyncEvents, true),
          loadAdminQuery('sync', ['sync', 'outbox'], loadOutboxEntries, true),
        ]);
      })
      .then(([nextSyncEvents, nextOutboxEntries]) => {
        setSyncEvents(nextSyncEvents);
        setOutboxEntries(nextOutboxEntries);
      })
      .catch(() => undefined);
  }, [isLoggedIn, isOffline, setOutboxEntries, setSyncEvents]);

  useEffect(() => {
    if (!isLoggedIn || isOffline) {
      setRealtimeStatus('disabled');
      return undefined;
    }

    let isActive = true;
    let unsubscribe: (() => void) | undefined;

    const refreshOrdersFromRealtime = async () => {
      invalidateAdminDomains(['orders', 'sync']);
      const [
        nextOrders,
        nextOrderStatusHistory,
        nextOrderCourierHistory,
        nextOrderPaymentHistory,
        nextSyncEvents,
        nextOutboxEntries,
      ] = await Promise.all([
        loadAdminQuery('orders', ['orders'], loadAdminOrders, true),
        loadAdminQuery('orders', ['orders', 'status-history'], loadAdminOrderStatusHistory, true),
        loadAdminQuery('orders', ['orders', 'courier-history'], loadAdminOrderCourierHistory, true),
        loadAdminQuery('orders', ['orders', 'payment-history'], loadAdminOrderPaymentHistory, true),
        loadAdminQuery('sync', ['sync', 'events'], loadSyncEvents, true),
        loadAdminQuery('sync', ['sync', 'outbox'], loadOutboxEntries, true),
      ]);

      if (!isActive) {
        return;
      }

      setOrders(nextOrders);
      setOrderStatusHistory(nextOrderStatusHistory);
      setOrderCourierHistory(nextOrderCourierHistory);
      setOrderPaymentHistory(nextOrderPaymentHistory);
      setSyncEvents(nextSyncEvents);
      setOutboxEntries(nextOutboxEntries);
    };

    const refreshProductsFromRealtime = async () => {
      invalidateAdminDomains(['products']);
      const [nextProducts, nextRemoteSnapshots] = await Promise.all([
        loadAdminQuery('products', ['products', 'private'], () => loadProducts({ includePrivateFields: true }), true),
        loadAdminQuery('products', ['products', 'remote-snapshots'], () => loadRemoteProductSnapshots().catch(() => []), true),
      ]);

      if (isActive) {
        setProducts(nextProducts);
        setRemoteProductSnapshots(nextRemoteSnapshots);
      }
    };

    const refreshClaimsFromRealtime = async () => {
      invalidateAdminDomains(['orders']);
      const [nextClaims, nextPreparations] = await Promise.all([
        loadAdminQuery('orders', ['orders', 'claims'], loadOrderClaims, true),
        loadAdminQuery('orders', ['orders', 'preparations'], loadOrderPreparations, true),
      ]);

      if (isActive) {
        setOrderClaims(nextClaims);
        setOrderPreparations(nextPreparations);
      }
    };

    const refreshFinanceFromRealtime = async () => {
      invalidateAdminDomains(['finance', 'sync']);
      const [nextCashClosures, nextOperatingExpenses, nextPurchaseEntries, nextSyncEvents, nextOutboxEntries] = await Promise.all([
        loadAdminQuery('finance', ['finance', 'cash-closures'], loadCashClosures, true),
        loadAdminQuery('finance', ['finance', 'operating-expenses'], loadOperatingExpenses, true),
        loadAdminQuery('finance', ['finance', 'purchase-entries'], loadPurchaseEntries, true),
        loadAdminQuery('sync', ['sync', 'events'], loadSyncEvents, true),
        loadAdminQuery('sync', ['sync', 'outbox'], loadOutboxEntries, true),
      ]);

      if (isActive) {
        setCashClosures(nextCashClosures);
        setOperatingExpenses(nextOperatingExpenses);
        setPurchaseEntries(nextPurchaseEntries);
        setSyncEvents(nextSyncEvents);
        setOutboxEntries(nextOutboxEntries);
      }
    };

    const refreshInventoryFromRealtime = async () => {
      invalidateAdminDomains(['products', 'finance']);
      const [nextProducts, nextRemoteSnapshots, nextMovements, nextPurchaseEntries] = await Promise.all([
        loadAdminQuery('products', ['products', 'private'], () => loadProducts({ includePrivateFields: true }), true),
        loadAdminQuery('products', ['products', 'remote-snapshots'], () => loadRemoteProductSnapshots().catch(() => []), true),
        loadAdminQuery('products', ['products', 'stock-movements'], loadStockMovements, true),
        loadAdminQuery('finance', ['finance', 'purchase-entries'], loadPurchaseEntries, true),
      ]);

      if (isActive) {
        setProducts(nextProducts);
        setRemoteProductSnapshots(nextRemoteSnapshots);
        setStockMovements(nextMovements);
        setPurchaseEntries(nextPurchaseEntries);
      }
    };

    const refreshPermissionsFromRealtime = async () => {
      invalidateAdminDomains(['team']);
      const [nextTeamMembers, nextPermissionOverrides] = await Promise.all([
        loadAdminQuery('team', ['team', 'members'], loadAdminTeamMembers, true),
        loadAdminQuery('team', ['team', 'permission-overrides'], loadAdminPermissionOverrides, true),
      ]);

      if (isActive) {
        setTeamMembers(nextTeamMembers);
        setAdminPermissionOverrides(nextPermissionOverrides);
      }
    };

    const refreshPresenceFromRealtime = async () => {
      invalidateAdminDomains(['team']);
      const [nextPresences, nextLocks] = await Promise.all([
        loadAdminQuery('team', ['team', 'presences'], loadAdminPresences, true),
        loadAdminQuery('team', ['team', 'record-locks'], loadAdminRecordLocks, true),
      ]);

      if (isActive) {
        setAdminPresences(nextPresences);
        setAdminRecordLocks(nextLocks);
      }
    };

    const refreshConfigFromRealtime = async () => {
      invalidateAdminDomains(['ops']);
      const nextConfigs = await loadAdminQuery('ops', ['ops', 'remote-configs'], loadAdminRemoteConfigs, true);

      if (isActive) {
        setAdminRemoteConfigs(nextConfigs);
      }
    };

    const refreshSnapshotsFromRealtime = async () => {
      invalidateAdminDomains(['reports']);
      const nextSnapshots = await loadAdminQuery('reports', ['reports', 'snapshots'], loadReportSnapshots, true);

      if (isActive) {
        setReportSnapshots(nextSnapshots);
      }
    };

    const refreshSyncFromRealtime = async () => {
      invalidateAdminDomains(['sync', 'reports']);
      const [nextSyncEvents, nextOutboxEntries, nextAuditEvents] = await Promise.all([
        loadAdminQuery('sync', ['sync', 'events'], loadSyncEvents, true),
        loadAdminQuery('sync', ['sync', 'outbox'], loadOutboxEntries, true),
        loadAdminQuery('reports', ['reports', 'audit-events'], loadAuditEvents, true),
      ]);

      if (isActive) {
        setSyncEvents(nextSyncEvents);
        setOutboxEntries(nextOutboxEntries);
        setAuditEvents(nextAuditEvents);
      }
    };

    subscribeAdminRealtime({
      onApprovalsChanged: () => {
        if (shouldRefreshAdminDomainForTab('team', activeTab)) {
          Promise.resolve(onApprovalsChanged?.()).catch(() => setRealtimeStatus('error'));
        }
      },
      onClaimsChanged: () => {
        if (shouldRefreshAdminDomainForTab('orders', activeTab)) {
          refreshClaimsFromRealtime().catch(() => setRealtimeStatus('error'));
        }
      },
      onFinanceChanged: () => {
        if (shouldRefreshAdminDomainForTab('finance', activeTab)) {
          refreshFinanceFromRealtime().catch(() => setRealtimeStatus('error'));
        }
      },
      onInventoryChanged: () => {
        if (shouldRefreshAdminDomainForTab('products', activeTab)) {
          refreshInventoryFromRealtime().catch(() => setRealtimeStatus('error'));
        }
      },
      onOrdersChanged: () => {
        if (shouldRefreshAdminDomainForTab('orders', activeTab)) {
          refreshOrdersFromRealtime().catch(() => setRealtimeStatus('error'));
        }
      },
      onPermissionsChanged: () => {
        if (shouldRefreshAdminDomainForTab('team', activeTab)) {
          refreshPermissionsFromRealtime().catch(() => setRealtimeStatus('error'));
        }
      },
      onPresenceChanged: () => {
        if (shouldRefreshAdminDomainForTab('team', activeTab)) {
          refreshPresenceFromRealtime().catch(() => setRealtimeStatus('error'));
        }
      },
      onProductsChanged: () => {
        if (shouldRefreshAdminDomainForTab('products', activeTab)) {
          refreshProductsFromRealtime().catch(() => setRealtimeStatus('error'));
        }
      },
      onConfigChanged: () => {
        if (shouldRefreshAdminDomainForTab('ops', activeTab)) {
          refreshConfigFromRealtime().catch(() => setRealtimeStatus('error'));
        }
      },
      onReportsChanged: () => {
        if (shouldRefreshAdminDomainForTab('reports', activeTab)) {
          refreshSnapshotsFromRealtime().catch(() => setRealtimeStatus('error'));
        }
      },
      onSyncChanged: () => {
        if (shouldRefreshAdminDomainForTab('sync', activeTab)) {
          refreshSyncFromRealtime().catch(() => setRealtimeStatus('error'));
        }
      },
      onStatusChange: (status) => {
        if (isActive) {
          setRealtimeStatus(status);
        }
      },
    })
      .then((nextUnsubscribe) => {
        if (isActive) {
          unsubscribe = nextUnsubscribe;
          return;
        }

        nextUnsubscribe();
      })
      .catch(() => {
        if (isActive) {
          setRealtimeStatus('error');
        }
      });

    return () => {
      isActive = false;
      unsubscribe?.();
    };
  }, [
    activeTab,
    isLoggedIn,
    isOffline,
    setOrderCourierHistory,
    setOrderClaims,
    setOrderPaymentHistory,
    setOrderPreparations,
    setOrders,
    setOrderStatusHistory,
    setOutboxEntries,
    setProducts,
    setAdminPresences,
    setAdminRecordLocks,
    setAdminRemoteConfigs,
    setRealtimeStatus,
    setRemoteProductSnapshots,
    setReportSnapshots,
    setAdminPermissionOverrides,
    setAuditEvents,
    setCashClosures,
    setOperatingExpenses,
    setPurchaseEntries,
    setStockMovements,
    setSyncEvents,
    setTeamMembers,
    onApprovalsChanged,
  ]);

  const retryQueuedOrdersNow = async () => {
    if (isRetryingSync) {
      return;
    }

    setIsRetryingSync(true);

    try {
      await flushQueuedOrders();
      const outboxResult = await processOutboxQueue();
      invalidateAdminDomains(['orders', 'sync']);
      const [
        nextOrders,
        nextOrderStatusHistory,
        nextOrderCourierHistory,
        nextOrderPaymentHistory,
        nextSyncEvents,
        nextOutboxEntries,
      ] = await Promise.all([
        loadAdminQuery('orders', ['orders'], loadAdminOrders, true),
        loadAdminQuery('orders', ['orders', 'status-history'], loadAdminOrderStatusHistory, true),
        loadAdminQuery('orders', ['orders', 'courier-history'], loadAdminOrderCourierHistory, true),
        loadAdminQuery('orders', ['orders', 'payment-history'], loadAdminOrderPaymentHistory, true),
        loadAdminQuery('sync', ['sync', 'events'], loadSyncEvents, true),
        loadAdminQuery('sync', ['sync', 'outbox'], loadOutboxEntries, true),
      ]);
      setOrders(nextOrders);
      setOrderStatusHistory(nextOrderStatusHistory);
      setOrderCourierHistory(nextOrderCourierHistory);
      setOrderPaymentHistory(nextOrderPaymentHistory);
      setSyncEvents(nextSyncEvents);
      setOutboxEntries(nextOutboxEntries);

      const pendingOrderCount = nextOrders.filter((order) =>
        order.syncStatus === 'queued' || order.syncStatus === 'syncing' || order.syncStatus === 'failed',
      ).length;
      const pendingOutboxCount =
        outboxResult.summary.conflictCount +
        outboxResult.summary.failedCount +
        outboxResult.summary.queuedCount +
        outboxResult.summary.syncingCount;
      const pendingCount = pendingOrderCount + pendingOutboxCount;

      Alert.alert(
        pendingCount > 0 ? 'Sincronizacion pendiente' : 'Sincronizacion lista',
        pendingCount > 0
          ? `${pendingCount} accion${pendingCount === 1 ? '' : 'es'} aun requiere revision.`
          : 'No quedan pedidos pendientes por sincronizar.',
      );
    } catch (error) {
      invalidateAdminDomains(['sync']);
      setSyncEvents(await loadAdminQuery('sync', ['sync', 'events'], loadSyncEvents, true));
      Alert.alert('No se pudo reintentar', error instanceof Error ? error.message : 'Revisa la conexion e intenta nuevamente.');
    } finally {
      setIsRetryingSync(false);
    }
  };

  const refreshInventoryReconciliation = async () => {
    if (isReconcilingInventory) {
      return;
    }

    setIsReconcilingInventory(true);

    try {
      invalidateAdminDomains(['products', 'sync']);
      const [nextProducts, nextRemoteSnapshots, nextMovements, nextOutboxEntries] = await Promise.all([
        loadAdminQuery('products', ['products', 'private'], () => loadProducts({ includePrivateFields: true }), true),
        loadAdminQuery('products', ['products', 'remote-snapshots'], () => loadRemoteProductSnapshots().catch(() => []), true),
        loadAdminQuery('products', ['products', 'stock-movements'], loadStockMovements, true),
        loadAdminQuery('sync', ['sync', 'outbox'], loadOutboxEntries, true),
      ]);
      setProducts(nextProducts);
      setRemoteProductSnapshots(nextRemoteSnapshots);
      setStockMovements(nextMovements);
      setOutboxEntries(nextOutboxEntries);
    } catch (error) {
      Alert.alert('No se pudo conciliar', error instanceof Error ? error.message : 'Revisa la conexion e intenta nuevamente.');
    } finally {
      setIsReconcilingInventory(false);
    }
  };

  const handleOutboxConflictResolution = async (
    entry: OutboxEntry,
    resolution: OutboxConflictResolution,
  ) => {
    const runResolution = async () => {
      setResolvingOutboxId(entry.id);

      try {
        await resolveOutboxEntry(entry.id, resolution);

        if (resolution === 'retry') {
          await processOutboxQueue(3);
        }

        invalidateAdminDomains(['sync', 'orders', 'products']);
        const [
          nextSyncEvents,
          nextOutboxEntries,
          nextOrders,
          nextOrderStatusHistory,
          nextOrderCourierHistory,
          nextOrderPaymentHistory,
          nextProducts,
          nextRemoteSnapshots,
        ] = await Promise.all([
          loadAdminQuery('sync', ['sync', 'events'], loadSyncEvents, true),
          loadAdminQuery('sync', ['sync', 'outbox'], loadOutboxEntries, true),
          loadAdminQuery('orders', ['orders'], loadAdminOrders, true),
          loadAdminQuery('orders', ['orders', 'status-history'], loadAdminOrderStatusHistory, true),
          loadAdminQuery('orders', ['orders', 'courier-history'], loadAdminOrderCourierHistory, true),
          loadAdminQuery('orders', ['orders', 'payment-history'], loadAdminOrderPaymentHistory, true),
          loadAdminQuery('products', ['products', 'private'], () => loadProducts({ includePrivateFields: true }), true),
          loadAdminQuery('products', ['products', 'remote-snapshots'], () => loadRemoteProductSnapshots().catch(() => []), true),
        ]);
        setSyncEvents(nextSyncEvents);
        setOutboxEntries(nextOutboxEntries);
        setOrders(nextOrders);
        setOrderStatusHistory(nextOrderStatusHistory);
        setOrderCourierHistory(nextOrderCourierHistory);
        setOrderPaymentHistory(nextOrderPaymentHistory);
        setProducts(nextProducts);
        setRemoteProductSnapshots(nextRemoteSnapshots);
      } catch (error) {
        Alert.alert('No se pudo resolver', error instanceof Error ? error.message : 'Intenta nuevamente.');
      } finally {
        setResolvingOutboxId(null);
      }
    };

    if (resolution === 'discard' || resolution === 'use_local') {
      const isConflictEntry = entry.status === 'conflict';
      const confirmationTitle =
        resolution === 'discard'
          ? isConflictEntry ? 'Descartar conflicto' : 'Descartar accion'
          : 'Usar version local';
      const confirmationMessage =
        resolution === 'discard'
          ? isConflictEntry
            ? 'La accion saldra del outbox y no se volvera a sincronizar.'
            : 'La accion saldra de la cola y no se volvera a sincronizar.'
          : 'Se mantendra el cambio local y se quitara este conflicto del outbox.';

      Alert.alert(
        confirmationTitle,
        confirmationMessage,
        [
          { text: 'Cancelar', style: 'cancel' },
          {
            text: resolution === 'discard' ? 'Descartar' : 'Usar local',
            style: resolution === 'discard' ? 'destructive' : 'default',
            onPress: runResolution,
          },
        ],
      );
      return;
    }

    await runResolution();
  };

  return {
    handleOutboxConflictResolution,
    loadAdminData,
    refreshInventoryReconciliation,
    retryQueuedOrdersNow,
  };
}
