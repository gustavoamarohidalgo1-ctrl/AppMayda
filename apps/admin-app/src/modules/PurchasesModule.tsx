import { Pressable, ScrollView, Text, View } from 'react-native';
import {
  ClipboardList,
  History,
  Minus,
  PackageCheck,
  PackagePlus,
  TrendingDown,
  TrendingUp,
  Truck,
} from 'lucide-react-native';

import { SectionHeader } from '@appmayda/shared/components/ui';
import type { Product, PurchaseEntry } from '@appmayda/shared/admin';
import {
  buildProductSupplierSummaries,
  formatCurrency,
  getPurchaseCostComparison,
  getPurchaseEntriesForProduct,
} from '@appmayda/shared/admin';

import { AdminField, EmptyAdminState } from '../components/common/AdminCommon';
import { formatOrderDate } from '../components/orders/orderPresentation';
import { styles } from '../styles/adminStyles';
import type { PurchaseDraft } from '../types/admin';

export type PurchasesModuleProps = {
  canManagePurchases: boolean;
  draft: PurchaseDraft;
  entries: PurchaseEntry[];
  onChangeDraft: (field: keyof PurchaseDraft, value: string) => void;
  onCreatePending: () => void;
  onReceiveDraft: () => void;
  onReceiveEntry: (entryId: string) => void;
  onSelectProduct: (productId: string) => void;
  products: Product[];
  selectedProductId: string | null;
};

const getStatusLabel = (status: PurchaseEntry['status']) => (status === 'pending' ? 'Pendiente' : 'Recibida');

function CostComparisonLine({ entry }: { entry: PurchaseEntry }) {
  const comparison = getPurchaseCostComparison(entry);
  const icon =
    comparison.direction === 'up'
      ? <TrendingUp color="#b42318" size={14} strokeWidth={2.5} />
      : comparison.direction === 'down'
        ? <TrendingDown color="#0f766e" size={14} strokeWidth={2.5} />
        : <Minus color="#64748b" size={14} strokeWidth={2.5} />;
  const movement =
    comparison.direction === 'flat'
      ? 'sin variacion'
      : `${comparison.direction === 'up' ? '+' : '-'}${formatCurrency(Math.abs(comparison.difference))}`;

  return (
    <View style={styles.purchaseCostLine}>
      {icon}
      <Text style={styles.purchaseCostText}>
        Costo anterior {formatCurrency(comparison.previousUnitCost)} · nuevo {formatCurrency(comparison.unitCost)} · {movement}
      </Text>
    </View>
  );
}

function PurchaseEntryLine({
  entry,
  onReceive,
}: {
  entry: PurchaseEntry;
  onReceive: (entryId: string) => void;
}) {
  const isPending = entry.status === 'pending';

  return (
    <View style={styles.purchaseLine}>
      <View style={styles.purchaseLineHeader}>
        <Text numberOfLines={1} style={styles.purchaseLineTitle}>
          {entry.productName}
        </Text>
        <View style={[styles.purchaseStatusPill, isPending ? styles.purchaseStatusPending : styles.purchaseStatusReceived]}>
          <Text style={[styles.purchaseStatusText, isPending ? styles.purchaseStatusTextPending : styles.purchaseStatusTextReceived]}>
            {getStatusLabel(entry.status)}
          </Text>
        </View>
      </View>
      <Text style={styles.purchaseLineMeta}>
        {entry.supplierName} · {entry.quantity} und. · {formatCurrency(entry.quantity * entry.unitCost)}
      </Text>
      <Text style={styles.purchaseLineMeta}>
        {isPending
          ? `Creada ${formatOrderDate(entry.createdAt)}${entry.expectedAt ? ` · esperada ${entry.expectedAt}` : ''}`
          : `Recibida ${formatOrderDate(entry.receivedAt ?? entry.createdAt)}`}
      </Text>
      <CostComparisonLine entry={entry} />
      {entry.note ? <Text style={styles.purchaseLineMeta}>{entry.note}</Text> : null}
      {isPending ? (
        <Pressable style={styles.primaryButton} onPress={() => onReceive(entry.id)}>
          <PackageCheck color="#ffffff" size={16} strokeWidth={2.6} />
          <Text style={styles.primaryButtonText}>Marcar recibida</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

export function PurchasesModule({
  canManagePurchases,
  draft,
  entries,
  onChangeDraft,
  onCreatePending,
  onReceiveDraft,
  onReceiveEntry,
  onSelectProduct,
  products,
  selectedProductId,
}: PurchasesModuleProps) {
  const pendingEntries = entries.filter((entry) => entry.status === 'pending');
  const receivedEntries = entries.filter((entry) => entry.status === 'received');
  const pendingTotal = pendingEntries.reduce((total, entry) => total + entry.quantity * entry.unitCost, 0);
  const supplierSummaries = buildProductSupplierSummaries(products, entries)
    .filter((summary) => summary.pendingCount > 0 || summary.receivedCount > 0)
    .sort((first, second) => second.pendingCount - first.pendingCount || first.productName.localeCompare(second.productName));
  const selectedProduct = products.find((product) => product.id === selectedProductId) ?? null;
  const selectedHistory = selectedProductId ? getPurchaseEntriesForProduct(entries, selectedProductId).slice(0, 10) : [];
  const activeProducts = products.filter((product) => product.active).slice(0, 16);

  if (!canManagePurchases) {
    return <EmptyAdminState title="Acceso limitado" text="Tu rol no puede registrar compras ni proveedores." />;
  }

  return (
    <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
      <SectionHeader
        title="Compras"
        caption={`${pendingEntries.length} pendientes · ${receivedEntries.length} recibidas`}
        containerStyle={styles.sectionHeader}
        titleStyle={styles.sectionTitle}
        captionStyle={styles.sectionCaption}
      />

      <View style={styles.purchaseHeroPanel}>
        <View style={styles.analyticsHeader}>
          <View>
            <Text style={styles.controlKicker}>Proveedores</Text>
            <Text style={styles.controlTitle}>Ordenes de compra</Text>
          </View>
          <Truck color="#0f172a" size={22} strokeWidth={2.5} />
        </View>
        <View style={styles.purchaseStatsRow}>
          <View style={styles.purchaseStatBox}>
            <Text style={styles.purchaseStatLabel}>Pendientes</Text>
            <Text style={styles.purchaseStatValue}>{pendingEntries.length}</Text>
          </View>
          <View style={styles.purchaseStatBox}>
            <Text style={styles.purchaseStatLabel}>Monto pendiente</Text>
            <Text style={styles.purchaseStatValue}>{formatCurrency(pendingTotal)}</Text>
          </View>
          <View style={styles.purchaseStatBox}>
            <Text style={styles.purchaseStatLabel}>Proveedores</Text>
            <Text style={styles.purchaseStatValue}>
              {new Set(entries.map((entry) => entry.supplierName)).size}
            </Text>
          </View>
        </View>
      </View>

      <View style={styles.purchaseFormPanel}>
        <View style={styles.analyticsHeader}>
          <View>
            <Text style={styles.controlKicker}>Nueva orden</Text>
            <Text style={styles.controlTitle}>Producto y proveedor</Text>
          </View>
          <PackagePlus color="#0f766e" size={22} strokeWidth={2.5} />
        </View>

        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.purchaseProductRow}>
          {activeProducts.map((product) => {
            const isActive = draft.productId === product.id;

            return (
              <Pressable
                key={`purchase-product-${product.id}`}
                style={[styles.purchaseProductChip, isActive && styles.purchaseProductChipActive]}
                onPress={() => onSelectProduct(product.id)}
              >
                <Text numberOfLines={1} style={[styles.purchaseProductChipText, isActive && styles.purchaseProductChipTextActive]}>
                  {product.name}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>

        <AdminField label="Proveedor" value={draft.supplierName} onChangeText={(value) => onChangeDraft('supplierName', value)} />
        <View style={styles.twoColumns}>
          <AdminField
            keyboardType="number-pad"
            label="Cantidad"
            value={draft.quantity}
            onChangeText={(value) => onChangeDraft('quantity', value)}
          />
          <AdminField
            keyboardType="decimal-pad"
            label="Costo unitario"
            value={draft.unitCost}
            onChangeText={(value) => onChangeDraft('unitCost', value)}
          />
        </View>
        <AdminField
          label="Fecha esperada"
          placeholder="2026-05-30"
          value={draft.expectedAt}
          onChangeText={(value) => onChangeDraft('expectedAt', value)}
        />
        <AdminField
          label="Nota"
          multiline
          value={draft.note}
          onChangeText={(value) => onChangeDraft('note', value)}
        />

        <View style={styles.purchaseActionsRow}>
          <Pressable style={styles.secondaryAction} onPress={onCreatePending}>
            <ClipboardList color="#0f172a" size={15} strokeWidth={2.5} />
            <Text style={styles.secondaryActionText}>Registrar pendiente</Text>
          </Pressable>
          <Pressable style={styles.primaryButton} onPress={onReceiveDraft}>
            <PackageCheck color="#ffffff" size={16} strokeWidth={2.6} />
            <Text style={styles.primaryButtonText}>Recibir ahora</Text>
          </Pressable>
        </View>
      </View>

      <View style={styles.purchaseListPanel}>
        <View style={styles.analyticsHeader}>
          <View>
            <Text style={styles.controlKicker}>Pendientes</Text>
            <Text style={styles.controlTitle}>Por recibir</Text>
          </View>
          <ClipboardList color="#b45309" size={21} strokeWidth={2.5} />
        </View>
        {pendingEntries.length === 0 ? (
          <Text style={styles.emptyInlineText}>No hay ordenes de compra pendientes.</Text>
        ) : (
          pendingEntries.map((entry) => (
            <PurchaseEntryLine key={`pending-${entry.id}`} entry={entry} onReceive={onReceiveEntry} />
          ))
        )}
      </View>

      <View style={styles.purchaseListPanel}>
        <View style={styles.analyticsHeader}>
          <View>
            <Text style={styles.controlKicker}>Directorio</Text>
            <Text style={styles.controlTitle}>Proveedor por producto</Text>
          </View>
          <Truck color="#2563eb" size={21} strokeWidth={2.5} />
        </View>
        {supplierSummaries.length === 0 ? (
          <Text style={styles.emptyInlineText}>Aun no hay proveedores asociados a productos.</Text>
        ) : (
          <View style={styles.supplierGrid}>
            {supplierSummaries.slice(0, 10).map((summary) => (
              <View key={`supplier-${summary.productId}`} style={styles.supplierLine}>
                <View style={styles.supplierCopy}>
                  <Text numberOfLines={1} style={styles.supplierName}>
                    {summary.productName}
                  </Text>
                  <Text style={styles.supplierMeta}>
                    {summary.supplierName} · ultimo costo {formatCurrency(summary.lastUnitCost ?? 0)} · pendientes {summary.pendingCount}
                  </Text>
                </View>
                <View style={styles.supplierActions}>
                  <Pressable style={styles.secondaryAction} onPress={() => onSelectProduct(summary.productId)}>
                    <Text style={styles.secondaryActionText}>Usar</Text>
                  </Pressable>
                  <Pressable style={styles.secondaryAction} onPress={() => onSelectProduct(summary.productId)}>
                    <History color="#0f172a" size={14} strokeWidth={2.5} />
                  </Pressable>
                </View>
              </View>
            ))}
          </View>
        )}
      </View>

      <View style={styles.purchaseListPanel}>
        <View style={styles.analyticsHeader}>
          <View>
            <Text style={styles.controlKicker}>Historial</Text>
            <Text style={styles.controlTitle}>{selectedProduct?.name ?? 'Selecciona un producto'}</Text>
          </View>
          <History color="#0f172a" size={21} strokeWidth={2.5} />
        </View>
        {selectedHistory.length === 0 ? (
          <Text style={styles.emptyInlineText}>No hay compras registradas para este producto.</Text>
        ) : (
          selectedHistory.map((entry) => (
            <PurchaseEntryLine key={`history-${entry.id}`} entry={entry} onReceive={onReceiveEntry} />
          ))
        )}
      </View>
    </ScrollView>
  );
}
