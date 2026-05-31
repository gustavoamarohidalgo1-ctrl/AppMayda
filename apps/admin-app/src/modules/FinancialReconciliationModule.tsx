import { useMemo, useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import {
  AlertTriangle,
  BadgeCheck,
  CircleDollarSign,
  Download,
  Receipt,
  RotateCcw,
  XCircle,
} from 'lucide-react-native';

import {
  AdminMetricGrid,
  formatCurrency,
  type AdminOrder,
  type AdvancedFinancialReconciliationReport,
  type AdvancedFinancialReconciliationStatus,
  type DigitalPaymentLedgerEntry,
  type DigitalPaymentLedgerReport,
  type DigitalPaymentLedgerStatus,
  type PaymentStatus,
} from '@appmayda/shared/admin';
import { SectionHeader } from '@appmayda/shared/components/ui';
import type { AdminStyles } from '../types/admin';
import { formatOrderDate } from '../components/orders/orderPresentation';

type LedgerFilter = 'all' | DigitalPaymentLedgerStatus | 'issues';

export type FinancialReconciliationModuleProps = {
  advancedReport: AdvancedFinancialReconciliationReport;
  canManagePayments: boolean;
  canViewFinance: boolean;
  EmptyAdminState: React.ComponentType<{ text: string; title: string }>;
  exportDigitalPaymentLedgerCsv: () => void;
  isGlobalStoreScope: boolean;
  ledgerReport: DigitalPaymentLedgerReport;
  ordersById: Record<string, AdminOrder>;
  selectedStoreLabel: string;
  styles: AdminStyles;
  updateOrderPaymentStatus: (orderId: string, paymentStatus: PaymentStatus, note?: string) => Promise<void>;
};

const filterLabels: Array<{ label: string; value: LedgerFilter }> = [
  { label: 'Todos', value: 'all' },
  { label: 'Pendientes', value: 'pending' },
  { label: 'Revision', value: 'review_required' },
  { label: 'Aprobados', value: 'approved' },
  { label: 'Rechazados', value: 'rejected' },
  { label: 'Reembolsos', value: 'refunded' },
  { label: 'Alertas', value: 'issues' },
];

const toPaymentStatus = (status: DigitalPaymentLedgerStatus): PaymentStatus =>
  status === 'approved' ? 'verified' : status;

const statusLabel: Record<DigitalPaymentLedgerStatus, string> = {
  approved: 'Aprobado',
  pending: 'Pendiente',
  refunded: 'Reembolsado',
  rejected: 'Rechazado',
  review_required: 'Revision',
};

const advancedStatusLabel: Record<AdvancedFinancialReconciliationStatus, string> = {
  conciliated: 'Conciliado',
  duplicated: 'Duplicado',
  missing: 'Faltante',
  observed: 'Observado',
  pending: 'Pendiente',
};

export function FinancialReconciliationModule({
  advancedReport,
  canManagePayments,
  canViewFinance,
  EmptyAdminState,
  exportDigitalPaymentLedgerCsv,
  isGlobalStoreScope,
  ledgerReport,
  ordersById,
  selectedStoreLabel,
  styles,
  updateOrderPaymentStatus,
}: FinancialReconciliationModuleProps) {
  const [filter, setFilter] = useState<LedgerFilter>('all');
  const filteredEntries = useMemo(
    () =>
      ledgerReport.entries.filter((entry) => {
        if (filter === 'all') {
          return true;
        }

        if (filter === 'issues') {
          return entry.issues.length > 0;
        }

        return entry.status === filter;
      }),
    [filter, ledgerReport.entries],
  );
  const methodTotals = useMemo(
    () =>
      ledgerReport.entries.reduce<Record<DigitalPaymentLedgerEntry['method'], {
        approved: number;
        expected: number;
        pending: number;
        received: number;
        refunded: number;
        rejected: number;
      }>>(
        (summary, entry) => {
          summary[entry.method].expected += entry.expectedAmount;
          summary[entry.method].received += entry.receivedAmount;

          if (entry.status === 'approved') {
            summary[entry.method].approved += entry.receivedAmount;
          } else if (entry.status === 'pending' || entry.status === 'review_required') {
            summary[entry.method].pending += entry.expectedAmount;
          } else if (entry.status === 'refunded') {
            summary[entry.method].refunded += entry.refundAmount;
          } else if (entry.status === 'rejected') {
            summary[entry.method].rejected += entry.expectedAmount;
          }

          return summary;
        },
        {
          Plin: { approved: 0, expected: 0, pending: 0, received: 0, refunded: 0, rejected: 0 },
          Yape: { approved: 0, expected: 0, pending: 0, received: 0, refunded: 0, rejected: 0 },
        },
      ),
    [ledgerReport.entries],
  );

  if (!canViewFinance) {
    return <EmptyAdminState title="Acceso limitado" text="Solo caja, contabilidad y dueno pueden conciliar pagos." />;
  }

  const requestLedgerStatus = async (
    entry: DigitalPaymentLedgerEntry,
    status: DigitalPaymentLedgerStatus,
  ) => {
    if (!canManagePayments) {
      return;
    }

    await updateOrderPaymentStatus(
      entry.orderId,
      toPaymentStatus(status),
      `Conciliacion financiera ${statusLabel[status].toLowerCase()}`,
    );
  };

  return (
    <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
      <SectionHeader
        title="Conciliacion"
        caption={`${selectedStoreLabel} · pagos digitales`}
        containerStyle={styles.sectionHeader}
        titleStyle={styles.sectionTitle}
        captionStyle={styles.sectionCaption}
        action={(
          <Pressable style={styles.iconActionButton} onPress={exportDigitalPaymentLedgerCsv}>
            <Download color="#ffffff" size={20} strokeWidth={2.5} />
          </Pressable>
        )}
      />

      <AdminMetricGrid
        items={[
          {
            icon: <CircleDollarSign color="#0f766e" size={20} />,
            label: 'Esperado',
            value: formatCurrency(ledgerReport.summary.expectedAmount),
          },
          {
            icon: <BadgeCheck color="#2563eb" size={20} />,
            label: 'Recibido',
            value: formatCurrency(ledgerReport.summary.receivedAmount),
          },
          {
            icon: <AlertTriangle color={Math.abs(ledgerReport.summary.variance) > 0 ? '#b42318' : '#0f766e'} size={20} />,
            label: 'Diferencia',
            value: formatCurrency(ledgerReport.summary.variance),
          },
          {
            icon: <Receipt color="#b45309" size={20} />,
            label: 'Por revisar',
            value: String(ledgerReport.summary.pending + ledgerReport.summary.reviewRequired),
          },
          {
            icon: <XCircle color="#b42318" size={20} />,
            label: 'Duplicados',
            value: String(ledgerReport.summary.duplicateCount),
          },
          {
            icon: <RotateCcw color="#7c3aed" size={20} />,
            label: 'Reembolsos',
            value: formatCurrency(ledgerReport.summary.refundAmount),
          },
        ]}
      />

      <View style={styles.analyticsPanel} testID="admin-advanced-financial-reconciliation">
        <View style={styles.analyticsHeader}>
          <View>
            <Text style={styles.controlKicker}>Conciliacion 360</Text>
            <Text style={styles.controlTitle}>Pedidos, caja, pagos, compras y gastos</Text>
          </View>
          <CircleDollarSign color={advancedReport.summary.observedCount + advancedReport.summary.missingCount + advancedReport.summary.duplicatedCount > 0 ? '#b42318' : '#0f766e'} size={22} strokeWidth={2.5} />
        </View>

        <AdminMetricGrid
          items={[
            { icon: <BadgeCheck color="#0f766e" size={20} />, label: 'Conciliado', value: String(advancedReport.summary.conciliatedCount) },
            { icon: <Receipt color="#2563eb" size={20} />, label: 'Pendiente', value: String(advancedReport.summary.pendingCount) },
            { icon: <AlertTriangle color="#b45309" size={20} />, label: 'Observado', value: String(advancedReport.summary.observedCount) },
            { icon: <XCircle color="#b42318" size={20} />, label: 'Faltante', value: String(advancedReport.summary.missingCount) },
            { icon: <XCircle color="#b42318" size={20} />, label: 'Duplicado', value: String(advancedReport.summary.duplicatedCount) },
            { icon: <RotateCcw color="#7c3aed" size={20} />, label: 'Outflows', value: formatCurrency(advancedReport.summary.expenseTotal + advancedReport.summary.purchaseTotal) },
          ]}
        />

        {advancedReport.dailySummaries.length > 0 ? (
          <View style={styles.diagnosticsList}>
            {advancedReport.dailySummaries.slice(0, 5).map((summary) => (
              <View key={`advanced-day-${summary.storeId}-${summary.businessDate}`} style={styles.reportLine}>
                <View style={styles.reportCopy}>
                  <Text style={styles.reportName}>{summary.businessDate} · {summary.storeId}</Text>
                  <Text style={styles.reportMeta}>
                    ventas {formatCurrency(summary.orderSales)} · digital {formatCurrency(summary.digitalReceived)} · caja dif. {formatCurrency(summary.cashDifference)}
                  </Text>
                  <Text style={styles.reportMeta}>
                    gastos {formatCurrency(summary.expenseTotal)} · compras {formatCurrency(summary.purchaseTotal)} · neto {formatCurrency(summary.netAfterOutflows)}
                  </Text>
                </View>
                <Text style={summary.status === 'conciliated' ? styles.reportProfit : styles.reportWarning}>
                  {advancedStatusLabel[summary.status]}
                </Text>
              </View>
            ))}
          </View>
        ) : (
          <Text style={styles.emptyInlineText}>Aun no hay dias conciliables en este alcance.</Text>
        )}

        {advancedReport.lines.some((line) => line.status !== 'conciliated') ? (
          <View style={styles.alertRunbook}>
            {advancedReport.lines
              .filter((line) => line.status !== 'conciliated')
              .slice(0, 4)
              .map((line) => (
                <Text key={`advanced-line-${line.id}`} style={styles.alertRunbookStep}>
                  {advancedStatusLabel[line.status]} · {line.title}: {line.detail}
                </Text>
              ))}
          </View>
        ) : null}
      </View>

      <View style={styles.paymentFilterPanel}>
        <View style={styles.controlHeader}>
          <View>
            <Text style={styles.controlKicker}>Cierre por metodo</Text>
            <Text style={styles.controlTitle}>Yape y Plin</Text>
          </View>
          <Receipt color="#0f172a" size={22} strokeWidth={2.4} />
        </View>
        <View style={styles.controlGrid}>
          {(['Yape', 'Plin'] as const).map((method) => (
            <View key={`finance-method-${method}`} style={styles.controlItem}>
              <Text style={styles.controlLabel}>{method}</Text>
              <Text style={styles.controlValue}>{formatCurrency(methodTotals[method].received)}</Text>
              <Text style={styles.diagnosticsError}>
                aprobado {formatCurrency(methodTotals[method].approved)} · pendiente {formatCurrency(methodTotals[method].pending)}
              </Text>
              <Text style={styles.diagnosticsError}>
                rechazado {formatCurrency(methodTotals[method].rejected)} · reembolso {formatCurrency(methodTotals[method].refunded)}
              </Text>
            </View>
          ))}
        </View>
      </View>

      <View style={styles.analyticsPanel}>
        <View style={styles.analyticsHeader}>
          <View>
            <Text style={styles.controlKicker}>Diario</Text>
            <Text style={styles.controlTitle}>{isGlobalStoreScope ? 'Por tienda y dia' : 'Por dia'}</Text>
          </View>
        </View>
        {ledgerReport.dailySummaries.length === 0 ? (
          <Text style={styles.emptyInlineText}>Aun no hay pagos digitales en este alcance.</Text>
        ) : (
          ledgerReport.dailySummaries.slice(0, 8).map((summary) => (
            <View key={`${summary.storeId}-${summary.day}`} style={styles.reportLine}>
              <View style={styles.reportCopy}>
                <Text style={styles.reportName}>
                  {summary.day}{isGlobalStoreScope ? ` · ${summary.storeId}` : ''}
                </Text>
                <Text style={styles.reportMeta}>
                  {summary.methods.Yape.count} Yape · {summary.methods.Plin.count} Plin · {summary.issueCount} alertas
                </Text>
              </View>
              <View style={styles.reportAmounts}>
                <Text style={styles.reportRevenue}>{formatCurrency(summary.receivedAmount)}</Text>
                <Text style={Math.abs(summary.variance) > 0 ? styles.reportWarning : styles.reportProfit}>
                  dif. {formatCurrency(summary.variance)}
                </Text>
              </View>
            </View>
          ))
        )}
      </View>

      <View style={styles.analyticsPanel}>
        <View style={styles.analyticsHeader}>
          <View>
            <Text style={styles.controlKicker}>Ledger</Text>
            <Text style={styles.controlTitle}>Operaciones</Text>
          </View>
        </View>
        <View style={styles.filterWrap}>
          {filterLabels.map((item) => {
            const active = filter === item.value;

            return (
              <Pressable
                key={item.value}
                style={[styles.filterChip, active && styles.filterChipActive]}
                onPress={() => setFilter(item.value)}
              >
                <Text style={[styles.filterChipText, active && styles.filterChipTextActive]}>{item.label}</Text>
              </Pressable>
            );
          })}
        </View>

        {filteredEntries.length === 0 ? (
          <EmptyAdminState title="Sin operaciones" text="No hay pagos digitales con este filtro." />
        ) : (
          filteredEntries.slice(0, 40).map((entry) => (
            <LedgerEntryCard
              key={entry.id}
              canManagePayments={canManagePayments}
              entry={entry}
              order={ordersById[entry.orderId]}
              styles={styles}
              onSetStatus={requestLedgerStatus}
            />
          ))
        )}
      </View>
    </ScrollView>
  );
}

function LedgerEntryCard({
  canManagePayments,
  entry,
  order,
  onSetStatus,
  styles,
}: {
  canManagePayments: boolean;
  entry: DigitalPaymentLedgerEntry;
  order?: AdminOrder;
  onSetStatus: (entry: DigitalPaymentLedgerEntry, status: DigitalPaymentLedgerStatus) => void;
  styles: AdminStyles;
}) {
  const variance = entry.expectedAmount - entry.receivedAmount;

  return (
    <View style={styles.diagnosticsLine}>
      <View style={styles.diagnosticsCopy}>
        <Text style={styles.diagnosticsEntity}>
          {entry.orderId} · {entry.method} · {statusLabel[entry.status]}
        </Text>
        <Text style={styles.diagnosticsError}>
          {order?.customerName ?? 'Cliente'} · {formatOrderDate(order?.createdAt ?? entry.submittedAt ?? '')}
        </Text>
        <Text style={styles.diagnosticsError}>
          esperado {formatCurrency(entry.expectedAmount)} · recibido {formatCurrency(entry.receivedAmount)} · dif. {formatCurrency(variance)}
        </Text>
        <Text style={styles.diagnosticsError}>
          op. {entry.operationNumber ?? 'sin numero'} · {entry.proofPath ? 'comprobante adjunto' : 'sin comprobante'}
        </Text>
        {entry.issues.length > 0 ? (
          <View style={styles.alertRunbook}>
            {entry.issues.slice(0, 3).map((issue) => (
              <Text key={issue.id} style={styles.alertRunbookStep}>{issue.detail}</Text>
            ))}
          </View>
        ) : null}
      </View>
      <View style={styles.paymentActionStack}>
        {entry.status !== 'approved' ? (
          <Pressable
            disabled={!canManagePayments}
            style={[styles.backupRecordButton, !canManagePayments && styles.notificationActionButtonDisabled]}
            onPress={() => onSetStatus(entry, 'approved')}
          >
            <Text style={styles.backupRecordButtonText}>Aprobar</Text>
          </Pressable>
        ) : null}
        {entry.status !== 'review_required' ? (
          <Pressable
            disabled={!canManagePayments}
            style={[styles.backupRecordButton, !canManagePayments && styles.notificationActionButtonDisabled]}
            onPress={() => onSetStatus(entry, 'review_required')}
          >
            <Text style={styles.backupRecordButtonText}>Revision</Text>
          </Pressable>
        ) : null}
        {entry.status !== 'rejected' ? (
          <Pressable
            disabled={!canManagePayments}
            style={[styles.backupRecordButton, !canManagePayments && styles.notificationActionButtonDisabled]}
            onPress={() => onSetStatus(entry, 'rejected')}
          >
            <Text style={styles.backupRecordButtonText}>Rechazar</Text>
          </Pressable>
        ) : null}
        {entry.status !== 'refunded' ? (
          <Pressable
            disabled={!canManagePayments}
            style={[styles.backupRecordButton, !canManagePayments && styles.notificationActionButtonDisabled]}
            onPress={() => onSetStatus(entry, 'refunded')}
          >
            <Text style={styles.backupRecordButtonText}>Reembolso</Text>
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}
