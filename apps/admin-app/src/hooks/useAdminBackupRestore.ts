import { useEffect, useMemo, useState } from 'react';
import { Alert } from 'react-native';
import type { Dispatch, SetStateAction } from 'react';

import {
  type AdminBackupPayload,
  type AdminBackupRecoveryDrillReport,
  type AdminBackupValidation,
  type AdminOrder,
  type AuditEntityType,
  type AuditEvent,
  type CashClosure,
  type Category,
  type CustomerProfile,
  type Product,
  type StockMovement,
  type StoredAdminBackupRecord,
  createAdminBackupFileName,
  createAdminBackupJson,
  createAdminBackupPayload,
  createCatalogRestorePreview,
  createStockMovementsCsv,
  ensureAutomaticAdminBackup,
  exportTextFile,
  parseAdminBackupJson,
  restoreLocalAdminBackupPayload,
  runAdminBackupRecoveryDrill,
  saveStoredAdminBackup,
} from '@appmayda/shared/admin';
import { deleteProductById, saveProductRecord, saveProducts } from '@appmayda/shared/catalog';

import type { ProductDraft, StrongConfirmationRequest } from '../types/admin';
import { buildCriticalApprovalRequirement, buildStrongConfirmationPhrase } from '@appmayda/shared/admin';

type RecordAdminAudit = (
  action: string,
  entityType: AuditEntityType,
  entityId: string,
  detail: string,
  riskLevel?: AuditEvent['riskLevel'],
  metadata?: AuditEvent['metadata'],
) => Promise<void>;

type UseAdminBackupRestoreParams = {
  adminCategories: Category[];
  auditEvents: AuditEvent[];
  backupImportDraft: string;
  backupValidation: AdminBackupValidation | null;
  canManageBackups: boolean;
  cashClosures: CashClosure[];
  customerProfiles: Record<string, CustomerProfile>;
  deviceId?: string;
  onRecordAudit: RecordAdminAudit;
  orders: AdminOrder[];
  products: Product[];
  requestStrongConfirmation: (request: StrongConfirmationRequest) => void;
  setAdminCategories: Dispatch<SetStateAction<Category[]>>;
  setAuditEvents: Dispatch<SetStateAction<AuditEvent[]>>;
  setBackupImportDraft: Dispatch<SetStateAction<string>>;
  setBackupRecords: Dispatch<SetStateAction<StoredAdminBackupRecord[]>>;
  setBackupValidation: Dispatch<SetStateAction<AdminBackupValidation | null>>;
  setCashClosures: Dispatch<SetStateAction<CashClosure[]>>;
  setCustomerProfiles: Dispatch<SetStateAction<Record<string, CustomerProfile>>>;
  setOrders: Dispatch<SetStateAction<AdminOrder[]>>;
  setProductDraft: Dispatch<SetStateAction<ProductDraft | null>>;
  setProducts: Dispatch<SetStateAction<Product[]>>;
  setSelectedProductIds: Dispatch<SetStateAction<string[]>>;
  setStockMovements: Dispatch<SetStateAction<StockMovement[]>>;
  stockMovements: StockMovement[];
};

const createExportTimestamp = () => new Date().toISOString().replace(/[:.]/g, '-');

export function useAdminBackupRestore({
  adminCategories,
  auditEvents,
  backupImportDraft,
  backupValidation,
  canManageBackups,
  cashClosures,
  customerProfiles,
  deviceId,
  onRecordAudit,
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
}: UseAdminBackupRestoreParams) {
  const [backupRecoveryDrill, setBackupRecoveryDrill] = useState<AdminBackupRecoveryDrillReport | null>(null);
  const backupRestorePreview = useMemo(
    () => (backupValidation?.payload ? createCatalogRestorePreview(backupValidation.payload, products) : null),
    [backupValidation, products],
  );

  useEffect(() => {
    setBackupRecoveryDrill(null);
  }, [backupImportDraft]);

  const createCurrentBackupPayload = () =>
    createAdminBackupPayload({
      auditEvents,
      cashClosures,
      categories: adminCategories,
      customerProfiles,
      orders,
      products,
      stockMovements,
    });

  const persistBackupRecord = async (reason: string) => {
    const record = await saveStoredAdminBackup({
      auditEvents,
      cashClosures,
      categories: adminCategories,
      customerProfiles,
      deviceId,
      orders,
      products,
      reason,
      stockMovements,
    });

    setBackupRecords((current) => [record, ...current.filter((item) => item.id !== record.id)].slice(0, 10));
    return record;
  };

  const ensureDailyAutomaticBackup = async (records: StoredAdminBackupRecord[]) => {
    if (!canManageBackups) {
      return null;
    }

    const record = await ensureAutomaticAdminBackup({
      auditEvents,
      cashClosures,
      categories: adminCategories,
      customerProfiles,
      deviceId,
      orders,
      products,
      records,
      stockMovements,
    });

    if (!record) {
      return null;
    }

    setBackupRecords((current) => [record, ...current.filter((item) => item.id !== record.id)].slice(0, 10));
    await onRecordAudit(
      'backup_auto_created',
      'report',
      'backup',
      `Snapshot diario: ${record.summary.products} productos, ${record.summary.orders} pedidos`,
    );
    return record;
  };

  const exportFullBackup = async () => {
    if (!canManageBackups) {
      Alert.alert('Accion no permitida', 'Solo el dueno puede exportar respaldos completos.');
      return;
    }

    const payload = createCurrentBackupPayload();
    const fileName = createAdminBackupFileName(payload.createdAt);
    const backupJson = createAdminBackupJson(payload);

    try {
      await exportTextFile({
        content: backupJson,
        dialogTitle: 'Compartir respaldo Mayda',
        fileName,
        mimeType: 'application/json',
        uti: 'public.json',
      });
      await persistBackupRecord('manual_full_export');
      await onRecordAudit(
        'backup_full_exported',
        'report',
        'backup',
        `${fileName}: ${payload.summary.products} productos, ${payload.summary.orders} pedidos`,
      );
    } catch {
      await persistBackupRecord('manual_full_export_fallback').catch(() => undefined);
      await onRecordAudit('backup_full_exported', 'report', 'backup', `${fileName}: data preparada`);
      Alert.alert('Respaldo preparado', 'No se pudo abrir el archivo automaticamente, pero el respaldo quedo registrado localmente.');
    }
  };

  const createRecoveryPoint = async () => {
    if (!canManageBackups) {
      Alert.alert('Accion no permitida', 'Solo el dueno puede crear puntos de recuperacion.');
      return;
    }

    try {
      const record = await persistBackupRecord('manual_recovery_point');
      await onRecordAudit(
        'backup_recovery_point_created',
        'report',
        'backup',
        `${record.summary.products} productos, ${record.summary.orders} pedidos, ${record.summary.cashClosures} cierres`,
      );
      Alert.alert('Punto de recuperacion guardado', 'La copia quedo disponible en backups recientes.');
    } catch {
      Alert.alert('No se pudo crear respaldo', 'Intenta liberar espacio o exporta un respaldo manual.');
    }
  };

  const exportStockMovementsHistory = async () => {
    if (!canManageBackups) {
      Alert.alert('Accion no permitida', 'Solo el dueno puede exportar movimientos de stock.');
      return;
    }

    const csv = createStockMovementsCsv(stockMovements);

    try {
      await exportTextFile({
        content: csv,
        dialogTitle: 'Compartir movimientos de stock',
        fileName: `appmayda-movimientos-stock-${createExportTimestamp()}.csv`,
        mimeType: 'text/csv',
        uti: 'public.comma-separated-values-text',
      });
    } catch {
      Alert.alert('No se pudo exportar', 'Intenta nuevamente o revisa permisos para compartir archivos.');
    } finally {
      await onRecordAudit('stock_movements_exported', 'stock', 'history', `${stockMovements.length} movimientos`);
    }
  };

  const validateBackupDraft = () => {
    const validation = parseAdminBackupJson(backupImportDraft);

    setBackupValidation(validation);
    setBackupRecoveryDrill(null);

    if (!validation.valid) {
      Alert.alert('Respaldo invalido', validation.errors.slice(0, 3).join('\n'));
    }

    return validation;
  };

  const loadStoredBackupIntoDraft = (record: StoredAdminBackupRecord) => {
    const json = createAdminBackupJson(record.backup);
    const validation = parseAdminBackupJson(json);

    setBackupImportDraft(json);
    setBackupValidation(validation);
    setBackupRecoveryDrill(null);
  };

  const runRecoveryDrill = async () => {
    const validation = validateBackupDraft();

    if (!validation.payload) {
      setBackupRecoveryDrill({
        canRestore: false,
        checkedAt: new Date().toISOString(),
        criticalReadiness: [],
        datasets: [],
        errors: validation.errors.map((message) => ({ dataset: 'backup', message, severity: 'error' })),
        summary: validation.summary ?? {
          auditEvents: 0,
          cashClosures: 0,
          categories: 0,
          customerProfiles: 0,
          orders: 0,
          products: 0,
          stockMovements: 0,
        },
        warnings: [],
      });
      return null;
    }

    const report = runAdminBackupRecoveryDrill({
      backup: validation.payload,
      currentState: {
        auditEvents,
        cashClosures,
        categories: adminCategories,
        customerProfiles,
        orders,
        products,
        stockMovements,
      },
    });

    setBackupRecoveryDrill(report);
    await onRecordAudit(
      'backup_recovery_drill_run',
      'report',
      'backup',
      report.canRestore
        ? `${report.summary.products} productos, ${report.summary.orders} pedidos simulados`
        : `${report.errors.length} errores detectados en simulacro`,
      report.canRestore ? 'normal' : 'high',
      {
        backupCreatedAt: report.payloadCreatedAt ?? null,
        errors: report.errors.length,
        warnings: report.warnings.length,
      },
    );

    if (!report.canRestore) {
      Alert.alert('Simulacro con errores', report.errors.slice(0, 3).map((error) => error.message).join('\n'));
    }

    return report;
  };

  const restoreCatalogFromBackup = async (payload: AdminBackupPayload) => {
    const preview = createCatalogRestorePreview(payload, products);
    const backupProductIds = new Set(payload.products.map((product) => product.id));
    const productsToRemove = products.filter((product) => !backupProductIds.has(product.id));
    let syncBaseProducts = products;

    await persistBackupRecord('automatic_before_catalog_restore');

    for (const product of payload.products) {
      try {
        const savedRecord = await saveProductRecord(syncBaseProducts, product);
        syncBaseProducts = savedRecord.products;
      } catch {
        // Local restore remains the source of recovery even if a remote product queues or fails.
      }
    }

    for (const product of productsToRemove) {
      await deleteProductById(product.id).catch(() => undefined);
    }

    await saveProducts(payload.products, { syncRemote: false });
    setProducts(payload.products);
    setSelectedProductIds([]);
    setProductDraft(null);
    await onRecordAudit(
      'catalog_restored_from_backup',
      'product',
      'catalog',
      `${preview.restoredProducts} productos restaurados, ${preview.removedProducts} removidos`,
      'high',
      {
        backupCreatedAt: payload.createdAt,
        createdProducts: preview.createdProducts,
        removedProducts: preview.removedProducts,
        updatedProducts: preview.updatedProducts,
      },
    );
    Alert.alert('Catalogo restaurado', `${preview.restoredProducts} productos restaurados desde respaldo validado.`);
  };

  const restoreFullLocalBackup = async (payload: AdminBackupPayload) => {
    await persistBackupRecord('automatic_before_full_restore');
    await restoreLocalAdminBackupPayload(payload);
    setAdminCategories(payload.categories);
    setAuditEvents(payload.auditEvents);
    setCashClosures(payload.cashClosures);
    setCustomerProfiles(payload.customerProfiles);
    setOrders(payload.orders);
    setProducts(payload.products);
    setSelectedProductIds([]);
    setStockMovements(payload.stockMovements);
    setProductDraft(null);
    await onRecordAudit(
      'full_backup_restored_locally',
      'report',
      'backup',
      `${payload.summary.products} productos, ${payload.summary.orders} pedidos, ${payload.summary.cashClosures} cierres`,
      'high',
      {
        backupCreatedAt: payload.createdAt,
        restoredAuditEvents: payload.summary.auditEvents,
        restoredCustomers: payload.summary.customerProfiles,
        restoredStockMovements: payload.summary.stockMovements,
      },
    );
    Alert.alert('Datos locales restaurados', 'Se restauro la copia local del admin. Sincroniza y revisa conciliacion antes de operar.');
  };

  const requestCatalogRestore = () => {
    if (!canManageBackups) {
      Alert.alert('Accion no permitida', 'Solo el dueno puede restaurar catalogo.');
      return;
    }

    const validation = validateBackupDraft();

    if (!validation.valid || !validation.payload) {
      return;
    }

    const payload = validation.payload;
    const preview = createCatalogRestorePreview(payload, products);
    const approval = buildCriticalApprovalRequirement({
      action: 'backup_restore',
      targetLabel: `Catalogo: ${preview.restoredProducts} productos desde ${payload.createdAt}`,
    });

    requestStrongConfirmation({
      action: 'restore_catalog',
      approvalRequirement: approval,
      detail: `${preview.restoredProducts} productos desde ${payload.createdAt}`,
      entityId: 'catalog',
      entityType: 'product',
      message: `${approval.message}\n\nSe reemplazara el catalogo actual. Se actualizaran ${preview.updatedProducts}, se crearan ${preview.createdProducts} y se quitaran ${preview.removedProducts} productos que no esten en el respaldo.`,
      minimumReasonLength: approval.minimumReasonLength,
      onConfirm: () => restoreCatalogFromBackup(payload),
      phrase: buildStrongConfirmationPhrase('restore_catalog', `${preview.restoredProducts} PRODUCTOS`),
      reasonLabel: 'Motivo de restauracion',
      reasonRequired: approval.requiresReason,
      requiresOwnerApproval: approval.requiresOwner,
      title: 'Restaurar catalogo',
    });
  };

  const requestFullLocalRestore = () => {
    if (!canManageBackups) {
      Alert.alert('Accion no permitida', 'Solo el dueno puede restaurar respaldos completos.');
      return;
    }

    const validation = validateBackupDraft();

    if (!validation.valid || !validation.payload) {
      return;
    }

    const payload = validation.payload;
    const approval = buildCriticalApprovalRequirement({
      action: 'backup_restore',
      targetLabel: `Respaldo completo: ${payload.summary.products} productos, ${payload.summary.orders} pedidos`,
    });

    requestStrongConfirmation({
      action: 'restore_full_backup',
      approvalRequirement: approval,
      detail: `${payload.summary.products} productos, ${payload.summary.orders} pedidos, ${payload.summary.cashClosures} cierres`,
      entityId: 'backup',
      entityType: 'report',
      message: `${approval.message}\n\nSe reemplazaran los datos locales del admin con el respaldo validado. La base remota no se sobrescribe desde esta accion.`,
      minimumReasonLength: approval.minimumReasonLength,
      onConfirm: () => restoreFullLocalBackup(payload),
      phrase: buildStrongConfirmationPhrase('restore_full_backup', `${payload.summary.products} PRODUCTOS`),
      reasonLabel: 'Motivo de restauracion',
      reasonRequired: approval.requiresReason,
      requiresOwnerApproval: approval.requiresOwner,
      title: 'Restaurar respaldo completo',
    });
  };

  return {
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
  };
}
