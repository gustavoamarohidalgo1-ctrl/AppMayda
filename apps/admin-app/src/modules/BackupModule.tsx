import type { ComponentProps, ComponentType, Dispatch, SetStateAction } from 'react';
import { Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import {
  Boxes,
  CheckCircle2,
  ClipboardList,
  Clock3,
  Download,
  LockKeyhole,
  Package,
  ReceiptText,
  RefreshCw,
  ShieldCheck,
  ShoppingBag,
  Users,
} from 'lucide-react-native';

import { AdminMetricGrid } from '@appmayda/shared/admin';
import type { StoredAdminBackupRecord } from '@appmayda/shared/admin';
import type { AdminOrder } from '@appmayda/shared/admin';
import type { CashClosure } from '@appmayda/shared/admin';
import type { CustomerProfile } from '@appmayda/shared/admin';
import type { StockMovement } from '@appmayda/shared/admin';
import type { Product } from '@appmayda/shared/admin';
import type { AdminBackupRecoveryDrillReport } from '@appmayda/shared/admin';
import type { AdminBackupValidation } from '@appmayda/shared/admin';
import type { AdminStyles } from '../types/admin';

type AdminFieldComponent = ComponentType<ComponentProps<typeof TextInput> & { label: string }>;
type BackupRestorePreview = {
  createdProducts: number;
  removedProducts: number;
  restoredProducts: number;
  updatedProducts: number;
};

export type BackupModuleProps = {
  AdminField: AdminFieldComponent;
  backupImportDraft: string;
  backupRecords: StoredAdminBackupRecord[];
  backupRecoveryDrill: AdminBackupRecoveryDrillReport | null;
  backupRestorePreview: BackupRestorePreview | null;
  backupValidation: AdminBackupValidation | null;
  canManageBackups: boolean;
  cashClosures: CashClosure[];
  createRecoveryPoint: () => void;
  customerProfiles: Record<string, CustomerProfile>;
  EmptyAdminState: ComponentType<{ text: string; title: string }>;
  exportFullBackup: () => void;
  exportStockMovementsHistory: () => void;
  formatOrderDate: (value: string) => string;
  loadStoredBackupIntoDraft: (record: StoredAdminBackupRecord) => void;
  orders: AdminOrder[];
  products: Product[];
  requestCatalogRestore: () => void;
  requestFullLocalRestore: () => void;
  runRecoveryDrill: () => void;
  setBackupImportDraft: Dispatch<SetStateAction<string>>;
  setBackupValidation: Dispatch<SetStateAction<AdminBackupValidation | null>>;
  stockMovements: StockMovement[];
  styles: AdminStyles;
  validateBackupDraft: () => AdminBackupValidation;
};

export function BackupModule({
  AdminField,
  backupImportDraft,
  backupRecords,
  backupRecoveryDrill,
  backupRestorePreview,
  backupValidation,
  canManageBackups,
  cashClosures,
  createRecoveryPoint,
  customerProfiles,
  EmptyAdminState,
  exportFullBackup,
  exportStockMovementsHistory,
  formatOrderDate,
  loadStoredBackupIntoDraft,
  orders,
  products,
  requestCatalogRestore,
  requestFullLocalRestore,
  runRecoveryDrill,
  setBackupImportDraft,
  setBackupValidation,
  stockMovements,
  styles,
  validateBackupDraft,
}: BackupModuleProps) {
  if (!canManageBackups) {
    return <EmptyAdminState title="Acceso limitado" text="Solo el dueno puede exportar o restaurar respaldos." />;
  }

  return (
    <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
      <View style={styles.sectionHeader}>
        <View>
          <Text style={styles.sectionTitle}>Centro de respaldo</Text>
          <Text style={styles.sectionCaption}>Exporta datos, guarda copias y recupera catalogo.</Text>
        </View>
        <ReceiptText color="#0f766e" size={22} strokeWidth={2.5} />
      </View>

      <AdminMetricGrid
        items={[
          { icon: <Package color="#0f766e" size={20} />, label: 'Productos', value: String(products.length) },
          { icon: <ShoppingBag color="#2563eb" size={20} />, label: 'Pedidos', value: String(orders.length) },
          {
            icon: <Users color="#b45309" size={20} />,
            label: 'Clientes',
            value: String(Object.keys(customerProfiles).length),
          },
          { icon: <Boxes color="#0f172a" size={20} />, label: 'Movimientos', value: String(stockMovements.length) },
          { icon: <ReceiptText color="#7c3aed" size={20} />, label: 'Cierres', value: String(cashClosures.length) },
        ]}
      />

      <View style={styles.analyticsPanel}>
        <View style={styles.analyticsHeader}>
          <View>
            <Text style={styles.controlKicker}>Respaldo completo</Text>
            <Text style={styles.controlTitle}>Datos criticos del negocio</Text>
          </View>
          <Download color="#0f172a" size={21} strokeWidth={2.5} />
        </View>
        <Text style={styles.backupPanelText}>
          Incluye productos, pedidos, clientes, cierres de caja, movimientos de stock y auditoria reciente.
        </Text>
        <View style={styles.backupActionRow}>
          <Pressable style={styles.primaryButton} onPress={exportFullBackup}>
            <Download color="#ffffff" size={17} strokeWidth={2.7} />
            <Text style={styles.primaryButtonText}>Exportar respaldo</Text>
          </Pressable>
          <Pressable style={styles.secondaryButton} onPress={createRecoveryPoint}>
            <CheckCircle2 color="#0f172a" size={17} strokeWidth={2.5} />
            <Text style={styles.secondaryButtonText}>Guardar punto</Text>
          </Pressable>
          <Pressable style={styles.secondaryButton} onPress={exportStockMovementsHistory}>
            <Boxes color="#0f172a" size={17} strokeWidth={2.5} />
            <Text style={styles.secondaryButtonText}>Movimientos CSV</Text>
          </Pressable>
        </View>
      </View>

      <View style={styles.analyticsPanel}>
        <View style={styles.analyticsHeader}>
          <View>
            <Text style={styles.controlKicker}>Restauracion</Text>
            <Text style={styles.controlTitle}>Recuperacion desde backup validado</Text>
          </View>
          <LockKeyhole color="#0f172a" size={21} strokeWidth={2.5} />
        </View>
        <AdminField
          label="Pega aqui el JSON del respaldo"
          multiline
          placeholder="{ ... }"
          value={backupImportDraft}
          onChangeText={(value) => {
            setBackupImportDraft(value);
            setBackupValidation(null);
          }}
        />
        <View style={styles.backupActionRow}>
          <Pressable style={styles.secondaryButton} onPress={validateBackupDraft}>
            <CheckCircle2 color="#0f172a" size={17} strokeWidth={2.5} />
            <Text style={styles.secondaryButtonText}>Validar respaldo</Text>
          </Pressable>
          <Pressable style={styles.secondaryButton} onPress={runRecoveryDrill}>
            <ShieldCheck color="#0f172a" size={17} strokeWidth={2.5} />
            <Text style={styles.secondaryButtonText}>Simular</Text>
          </Pressable>
          <Pressable
            disabled={!backupValidation?.valid}
            style={[styles.dangerAction, !backupValidation?.valid && styles.secondaryActionDisabled]}
            onPress={requestCatalogRestore}
          >
            <RefreshCw color="#b42318" size={15} strokeWidth={2.5} />
            <Text style={styles.dangerActionText}>Restaurar catalogo</Text>
          </Pressable>
          <Pressable
            disabled={!backupValidation?.valid}
            style={[styles.dangerAction, !backupValidation?.valid && styles.secondaryActionDisabled]}
            onPress={requestFullLocalRestore}
          >
            <RefreshCw color="#b42318" size={15} strokeWidth={2.5} />
            <Text style={styles.dangerActionText}>Restaurar todo local</Text>
          </Pressable>
        </View>
        {backupValidation ? (
          <View style={[styles.backupValidationPanel, backupValidation.valid ? styles.backupValidationOk : styles.backupValidationError]}>
            <Text style={styles.backupValidationTitle}>
              {backupValidation.valid ? 'Respaldo valido' : 'Respaldo con errores'}
            </Text>
            {backupValidation.valid && backupValidation.summary ? (
              <Text style={styles.backupValidationText}>
                {backupValidation.summary.products} productos, {backupValidation.summary.orders} pedidos, {backupValidation.summary.cashClosures} cierres, {backupValidation.summary.stockMovements} movimientos.
              </Text>
            ) : (
              backupValidation.errors.slice(0, 4).map((error) => (
                <Text key={error} style={styles.backupValidationText}>{error}</Text>
              ))
            )}
            {backupRestorePreview ? (
              <Text style={styles.backupValidationText}>
                Restauracion: {backupRestorePreview.updatedProducts} actualizados, {backupRestorePreview.createdProducts} nuevos, {backupRestorePreview.removedProducts} removidos.
              </Text>
            ) : null}
          </View>
        ) : null}
        {backupRecoveryDrill ? (
          <View
            style={[
              styles.backupValidationPanel,
              backupRecoveryDrill.canRestore ? styles.backupValidationOk : styles.backupValidationError,
            ]}
          >
            <Text style={styles.backupValidationTitle}>
              {backupRecoveryDrill.canRestore ? 'Simulacro aprobado' : 'Simulacro bloqueado'}
            </Text>
            <Text style={styles.backupValidationText}>
              {backupRecoveryDrill.summary.products} productos, {backupRecoveryDrill.summary.orders} pedidos, {backupRecoveryDrill.summary.cashClosures} cierres. Errores: {backupRecoveryDrill.errors.length}. Alertas: {backupRecoveryDrill.warnings.length}.
            </Text>
            {backupRecoveryDrill.datasets.slice(0, 4).map((dataset) => (
              <Text key={dataset.dataset} style={styles.backupValidationText}>
                {dataset.dataset}: backup {dataset.backupCount}, actual {dataset.currentCount}, crear {dataset.willCreate}, actualizar {dataset.willUpdate}, remover {dataset.willRemove}
              </Text>
            ))}
            {[...backupRecoveryDrill.errors, ...backupRecoveryDrill.warnings].slice(0, 4).map((issue) => (
              <Text key={`${issue.dataset}-${issue.message}`} style={styles.backupValidationText}>
                {issue.dataset}: {issue.message}
              </Text>
            ))}
          </View>
        ) : null}
      </View>

      <View style={styles.analyticsPanel}>
        <View style={styles.analyticsHeader}>
          <View>
            <Text style={styles.controlKicker}>Copias locales</Text>
            <Text style={styles.controlTitle}>Backups automaticos recientes</Text>
          </View>
          <Clock3 color="#0f172a" size={21} strokeWidth={2.5} />
        </View>
        {backupRecords.length > 0 ? (
          backupRecords.map((record) => (
            <View key={record.id} style={styles.backupRecordLine}>
              <View style={styles.backupRecordCopy}>
                <Text style={styles.backupRecordTitle}>{record.reason.replace(/_/g, ' ')}</Text>
                <Text style={styles.backupRecordText}>
                  {formatOrderDate(record.createdAt)} · {record.summary.products} productos · {record.summary.orders} pedidos · {record.summary.cashClosures} cierres
                </Text>
              </View>
              <Pressable style={styles.backupRecordButton} onPress={() => loadStoredBackupIntoDraft(record)}>
                <Text style={styles.backupRecordButtonText}>Cargar</Text>
              </Pressable>
            </View>
          ))
        ) : (
          <EmptyAdminState title="Sin copias locales" text="Se guardaran automaticamente antes de importar CSV o restaurar catalogo." />
        )}
      </View>

      <View style={styles.analyticsPanel}>
        <View style={styles.analyticsHeader}>
          <View>
            <Text style={styles.controlKicker}>Guia de recuperacion</Text>
            <Text style={styles.controlTitle}>Paso a paso</Text>
          </View>
          <ClipboardList color="#0f172a" size={21} strokeWidth={2.5} />
        </View>
        {[
          'Exporta un respaldo completo antes de cambios grandes.',
          'Si una importacion falla, carga el backup automatico mas reciente.',
          'Valida el JSON pegado y revisa cuantos productos se crean, actualizan o remueven.',
          'Restaura catalogo o copia local completa solo con confirmacion fuerte.',
          'Despues de restaurar, revisa stock bajo, caja y conciliacion antes de operar.',
          'Descarga movimientos CSV si soporte necesita reconstruir historial de stock.',
        ].map((step, index) => (
          <View key={step} style={styles.backupGuideStep}>
            <Text style={styles.backupGuideNumber}>{index + 1}</Text>
            <Text style={styles.backupGuideText}>{step}</Text>
          </View>
        ))}
      </View>
    </ScrollView>
  );
}
