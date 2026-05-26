import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect } from 'react';
import { Alert } from 'react-native';
import type { Dispatch, SetStateAction } from 'react';

import {
  type AdminLoginLockState,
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
  type StockMovement,
  type StoredAdminBackupRecord,
  canRoleAccessTab,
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
  loadAppErrorEvents,
  loadAuditEvents,
  loadCashClosures,
  loadCustomerProfiles,
  loadOperatingExpenses,
  loadOrderClaims,
  loadOrderPreparations,
  loadPurchaseEntries,
  loadStoredAdminBackups,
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
  resolveOutboxConflictEntry,
} from '@appmayda/shared/sync';

import type { RealtimeStatus } from '../types/admin';

type UseAdminDataBootstrapParams = {
  activeTab: AdminTab;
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
  setResolvingOutboxId: Dispatch<SetStateAction<string | null>>;
  setSessionClock: Dispatch<SetStateAction<Date>>;
  setStockMovements: Dispatch<SetStateAction<StockMovement[]>>;
  setSyncEvents: Dispatch<SetStateAction<SyncEvent[]>>;
  setTeamMembers: Dispatch<SetStateAction<AdminTeamMember[]>>;
  useSupabaseAuth: boolean;
};

export function useAdminDataBootstrap({
  activeTab,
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
}: UseAdminDataBootstrapParams) {
  const loadAdminData = async () => {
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
      storedBackupRecords,
      storedAppErrorEvents,
      storedMargin,
    ] = await Promise.all([
      loadCategories(),
      loadProducts({ includePrivateFields: true }),
      loadAdminOrders(),
      loadAdminOrderStatusHistory(),
      loadAdminOrderCourierHistory(),
      loadAdminOrderPaymentHistory(),
      loadOrderClaims(),
      loadOrderPreparations(),
      loadAdminTeamMembers(),
      loadStockMovements(),
      loadAuditEvents(),
      loadPromotions(),
      loadPurchaseEntries(),
      loadSyncEvents(),
      loadOutboxEntries(),
      loadCustomerProfiles(),
      loadCashClosures(),
      loadOperatingExpenses(),
      loadRemoteProductSnapshots().catch(() => []),
      loadStoredAdminBackups(),
      loadAppErrorEvents(),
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
    setBackupRecords(storedBackupRecords);
    setAppErrorEvents(storedAppErrorEvents);

    if (storedMargin) {
      setProfitMargin(storedMargin);
    }

    setIsLoading(false);
  };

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
  }, []);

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
    if (isLoggedIn && !canRoleAccessTab(adminRole, activeTab)) {
      setActiveTab(getDefaultTabForRole(adminRole));
    }
  }, [activeTab, adminRole, isLoggedIn, setActiveTab]);

  useEffect(() => {
    if (!isLoggedIn || isOffline) {
      return;
    }

    processOutboxQueue()
      .then(() => Promise.all([loadSyncEvents(), loadOutboxEntries()]))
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
      const [
        nextOrders,
        nextOrderStatusHistory,
        nextOrderCourierHistory,
        nextOrderPaymentHistory,
        nextSyncEvents,
        nextOutboxEntries,
      ] = await Promise.all([
        loadAdminOrders(),
        loadAdminOrderStatusHistory(),
        loadAdminOrderCourierHistory(),
        loadAdminOrderPaymentHistory(),
        loadSyncEvents(),
        loadOutboxEntries(),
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
      const [nextProducts, nextRemoteSnapshots] = await Promise.all([
        loadProducts({ includePrivateFields: true }),
        loadRemoteProductSnapshots().catch(() => []),
      ]);

      if (isActive) {
        setProducts(nextProducts);
        setRemoteProductSnapshots(nextRemoteSnapshots);
      }
    };

    subscribeAdminRealtime({
      onOrdersChanged: () => {
        refreshOrdersFromRealtime().catch(() => setRealtimeStatus('error'));
      },
      onProductsChanged: () => {
        refreshProductsFromRealtime().catch(() => setRealtimeStatus('error'));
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
    isLoggedIn,
    isOffline,
    setOrderCourierHistory,
    setOrderPaymentHistory,
    setOrders,
    setOrderStatusHistory,
    setOutboxEntries,
    setProducts,
    setRealtimeStatus,
    setRemoteProductSnapshots,
    setSyncEvents,
  ]);

  const retryQueuedOrdersNow = async () => {
    if (isRetryingSync) {
      return;
    }

    setIsRetryingSync(true);

    try {
      await flushQueuedOrders();
      const outboxResult = await processOutboxQueue();
      const [
        nextOrders,
        nextOrderStatusHistory,
        nextOrderCourierHistory,
        nextOrderPaymentHistory,
        nextSyncEvents,
        nextOutboxEntries,
      ] = await Promise.all([
        loadAdminOrders(),
        loadAdminOrderStatusHistory(),
        loadAdminOrderCourierHistory(),
        loadAdminOrderPaymentHistory(),
        loadSyncEvents(),
        loadOutboxEntries(),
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
      setSyncEvents(await loadSyncEvents());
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
      const [nextProducts, nextRemoteSnapshots, nextMovements, nextOutboxEntries] = await Promise.all([
        loadProducts({ includePrivateFields: true }),
        loadRemoteProductSnapshots().catch(() => []),
        loadStockMovements(),
        loadOutboxEntries(),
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
        await resolveOutboxConflictEntry(entry.id, resolution);

        if (resolution === 'retry') {
          await processOutboxQueue(3);
        }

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
          loadSyncEvents(),
          loadOutboxEntries(),
          loadAdminOrders(),
          loadAdminOrderStatusHistory(),
          loadAdminOrderCourierHistory(),
          loadAdminOrderPaymentHistory(),
          loadProducts({ includePrivateFields: true }),
          loadRemoteProductSnapshots().catch(() => []),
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
      Alert.alert(
        resolution === 'discard' ? 'Descartar conflicto' : 'Usar version local',
        resolution === 'discard'
          ? 'La accion saldra del outbox y no se volvera a sincronizar.'
          : 'Se mantendra el cambio local y se quitara este conflicto del outbox.',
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
