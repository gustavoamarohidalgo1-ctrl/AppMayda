import { Pressable, ScrollView, Text, View } from 'react-native';
import {
  AlertTriangle,
  BarChart3,
  ClipboardList,
  CircleDollarSign,
  History,
  Minus,
  PackageCheck,
  PackagePlus,
  TrendingDown,
  TrendingUp,
  Truck,
} from 'lucide-react-native';

import { SectionHeader } from '@appmayda/shared/components/ui';
import type { IntelligentPurchasingReport, OwnerReplenishmentDecision, OwnerReplenishmentReport, ProcureToPayReport, Product, PurchaseEntry, SmartPurchasePlan, Supplier360Report, SupplierPayableReport } from '@appmayda/shared/admin';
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
  intelligentPurchasingReport: IntelligentPurchasingReport;
  onChangeDraft: (field: keyof PurchaseDraft, value: string) => void;
  onApproveRecommendation: (decision: OwnerReplenishmentDecision) => void | Promise<void>;
  onCreatePending: () => void;
  onReceiveDraft: () => void;
  onReceiveEntry: (entryId: string) => void;
  onSelectProduct: (productId: string) => void;
  ownerReplenishmentReport: OwnerReplenishmentReport;
  products: Product[];
  procureToPayReport: ProcureToPayReport;
  smartPurchasePlan: SmartPurchasePlan;
  supplier360Report: Supplier360Report;
  supplierPayableReport: SupplierPayableReport;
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

function SmartPurchasePanel({
  onSelectProduct,
  plan,
}: {
  onSelectProduct: (productId: string) => void;
  plan: SmartPurchasePlan;
}) {
  return (
    <View style={styles.purchaseHeroPanel}>
      <View style={styles.analyticsHeader}>
        <View>
          <Text style={styles.controlKicker}>Recomendador de compras</Text>
          <Text style={styles.controlTitle}>Ventas recientes, stock y proveedor</Text>
        </View>
        <BarChart3 color="#0f172a" size={22} strokeWidth={2.5} />
      </View>

      <View style={styles.purchaseStatsRow}>
        <View style={styles.purchaseStatBox}>
          <Text style={styles.purchaseStatLabel}>Sugerencias</Text>
          <Text style={styles.purchaseStatValue}>{plan.summary.suggestionCount}</Text>
        </View>
        <View style={styles.purchaseStatBox}>
          <Text style={styles.purchaseStatLabel}>Demanda semanal</Text>
          <Text style={styles.purchaseStatValue}>{plan.summary.projectedWeeklyDemand}</Text>
        </View>
        <View style={styles.purchaseStatBox}>
          <Text style={styles.purchaseStatLabel}>Margen</Text>
          <Text style={styles.purchaseStatValue}>{plan.summary.marginAlertCount}</Text>
        </View>
      </View>

      {plan.lines.length === 0 ? (
        <Text style={styles.emptyInlineText}>No hay compras urgentes en este alcance.</Text>
      ) : (
        <View style={styles.diagnosticsList}>
          {plan.lines.slice(0, 6).map((line) => (
            <View key={`smart-purchase-${line.productId}`} style={styles.reportLine}>
              <View style={styles.reportCopy}>
                <Text numberOfLines={1} style={styles.reportName}>{line.productName}</Text>
                <Text style={styles.reportMeta}>
                  sugerido {line.suggestedQuantity} · semanal {line.projectedWeeklyDemand} · pendiente {line.pendingPurchaseQuantity}
                </Text>
                <Text style={styles.reportMeta}>
                  {line.recommendedSupplier} · costo {line.lastUnitCost ? formatCurrency(line.lastUnitCost) : 'sin historial'} · margen {Math.round(line.marginRate * 100)}%
                </Text>
              </View>
              <View style={styles.reportAmounts}>
                {line.marginRisk ? <AlertTriangle color="#b42318" size={15} strokeWidth={2.5} /> : null}
                <Pressable style={styles.secondaryAction} onPress={() => onSelectProduct(line.productId)}>
                  <Text style={styles.secondaryActionText}>Usar</Text>
                </Pressable>
              </View>
            </View>
          ))}
        </View>
      )}
    </View>
  );
}

function IntelligentPurchasingPanel({ report }: { report: IntelligentPurchasingReport }) {
  const timingLabel: Record<IntelligentPurchasingReport['lines'][number]['preferredPaymentTiming'], string> = {
    after_receipt: 'contra recep.',
    now: 'pagar ahora',
    split_payment: 'pago parcial',
  };

  return (
    <View style={styles.purchaseHeroPanel} testID="admin-intelligent-purchasing-center">
      <View style={styles.analyticsHeader}>
        <View>
          <Text style={styles.controlKicker}>Centro de compras inteligente</Text>
          <Text style={styles.controlTitle}>Forecast, caja y proveedor</Text>
        </View>
        <PackagePlus color={report.summary.criticalCount > 0 ? '#b42318' : '#0f172a'} size={22} strokeWidth={2.5} />
      </View>

      <View style={styles.purchaseStatsRow}>
        <View style={styles.purchaseStatBox}>
          <Text style={styles.purchaseStatLabel}>Criticas</Text>
          <Text style={styles.purchaseStatValue}>{report.summary.criticalCount}</Text>
        </View>
        <View style={styles.purchaseStatBox}>
          <Text style={styles.purchaseStatLabel}>Plan</Text>
          <Text style={styles.purchaseStatValue}>{report.summary.plannedCount}</Text>
        </View>
        <View style={styles.purchaseStatBox}>
          <Text style={styles.purchaseStatLabel}>Unid.</Text>
          <Text style={styles.purchaseStatValue}>{report.summary.recommendedQuantity}</Text>
        </View>
        <View style={styles.purchaseStatBox}>
          <Text style={styles.purchaseStatLabel}>Caja</Text>
          <Text style={styles.purchaseStatValue}>{formatCurrency(report.summary.cashCommitment)}</Text>
        </View>
        <View style={styles.purchaseStatBox}>
          <Text style={styles.purchaseStatLabel}>Deuda</Text>
          <Text style={styles.purchaseStatValue}>{formatCurrency(report.summary.payableDebtAmount)}</Text>
        </View>
      </View>

      {report.lines.length > 0 ? (
        <View style={styles.diagnosticsList}>
          {report.lines.slice(0, 7).map((line) => (
            <View key={`intelligent-purchase-${line.productId}`} style={styles.reportLine}>
              <View style={styles.reportCopy}>
                <Text numberOfLines={1} style={styles.reportName}>{line.productName}</Text>
                <Text style={styles.reportMeta}>
                  comprar {line.recommendedQuantity} · forecast {line.forecastDemand} · disponible {line.availableStock} · caja {formatCurrency(line.cashCommitment)}
                </Text>
                <Text style={styles.reportMeta}>
                  {line.recommendedSupplierName} · proveedor {line.supplierRisk} · deuda {line.payableRisk} · {timingLabel[line.preferredPaymentTiming]}
                </Text>
                <Text style={styles.reportMeta}>{line.reason}</Text>
              </View>
              <Text style={line.urgency === 'critical' ? styles.reportWarning : styles.reportProfit}>
                {line.urgency}
              </Text>
            </View>
          ))}
        </View>
      ) : (
        <Text style={styles.emptyInlineText}>Forecast, caja y proveedores no recomiendan compras nuevas por ahora.</Text>
      )}
    </View>
  );
}

function OwnerReplenishmentPanel({
  onApproveRecommendation,
  report,
}: {
  onApproveRecommendation: (decision: OwnerReplenishmentDecision) => void | Promise<void>;
  report: OwnerReplenishmentReport;
}) {
  const statusLabel: Record<OwnerReplenishmentReport['decisions'][number]['status'], string> = {
    approved: 'aprobado',
    blocked: 'bloqueado',
    review: 'revisar',
  };
  const formatPercent = (value: number) => `${Math.round(value * 100)}%`;

  return (
    <View style={styles.purchaseHeroPanel} testID="admin-owner-replenishment-rules">
      <View style={styles.analyticsHeader}>
        <View>
          <Text style={styles.controlKicker}>Reposicion con reglas del dueno</Text>
          <Text style={styles.controlTitle}>Sugerir o bloquear compras</Text>
        </View>
        <ClipboardList color={report.summary.blockedCount > 0 ? '#b42318' : '#0f766e'} size={22} strokeWidth={2.5} />
      </View>

      <View style={styles.purchaseStatsRow}>
        <View style={styles.purchaseStatBox}>
          <Text style={styles.purchaseStatLabel}>Aprobadas</Text>
          <Text style={styles.purchaseStatValue}>{report.summary.approvedCount}</Text>
        </View>
        <View style={styles.purchaseStatBox}>
          <Text style={styles.purchaseStatLabel}>Bloqueadas</Text>
          <Text style={styles.purchaseStatValue}>{report.summary.blockedCount}</Text>
        </View>
        <View style={styles.purchaseStatBox}>
          <Text style={styles.purchaseStatLabel}>Revision</Text>
          <Text style={styles.purchaseStatValue}>{report.summary.reviewCount}</Text>
        </View>
        <View style={styles.purchaseStatBox}>
          <Text style={styles.purchaseStatLabel}>Unid.</Text>
          <Text style={styles.purchaseStatValue}>{report.summary.suggestedQuantity}</Text>
        </View>
        <View style={styles.purchaseStatBox}>
          <Text style={styles.purchaseStatLabel}>Caja</Text>
          <Text style={styles.purchaseStatValue}>{formatCurrency(report.summary.cashCommitment)}</Text>
        </View>
      </View>

      {report.decisions.length > 0 ? (
        <View style={styles.diagnosticsList}>
          {report.decisions.slice(0, 7).map((decision) => (
            <View key={`owner-replenishment-${decision.productId}`} style={styles.reportLine}>
              <View style={styles.reportCopy}>
                <Text numberOfLines={1} style={styles.reportName}>{decision.productName}</Text>
                <Text style={styles.reportMeta}>
                  comprar {decision.suggestedQuantity} · disponible {decision.availableStock} · minimo {decision.minStockTarget} · margen {formatPercent(decision.marginRate)}
                </Text>
                <Text style={styles.reportMeta}>
                  {decision.supplierName} · caja {formatCurrency(decision.cashCommitment)} · {decision.recommendation}
                </Text>
              </View>
              <View style={styles.reportAmounts}>
                <Text style={decision.status === 'blocked' ? styles.reportWarning : styles.reportRevenue}>
                  {statusLabel[decision.status]}
                </Text>
                {decision.status !== 'blocked' ? (
                  <Pressable style={styles.secondaryAction} onPress={() => onApproveRecommendation(decision)}>
                    <ClipboardList color="#0f172a" size={14} strokeWidth={2.5} />
                    <Text style={styles.secondaryActionText}>Aprobar OC</Text>
                  </Pressable>
                ) : null}
              </View>
            </View>
          ))}
        </View>
      ) : (
        <Text style={styles.emptyInlineText}>Las reglas del dueno no sugieren reposicion en este momento.</Text>
      )}

      <View style={styles.alertRunbook}>
        {report.rules.filter((rule) => rule.active).slice(0, 4).map((rule) => (
          <Text key={rule.id} style={styles.alertRunbookStep}>{rule.label}</Text>
        ))}
      </View>
    </View>
  );
}

function SupplierPayablesPanel({ report }: { report: SupplierPayableReport }) {
  const statusLabel: Record<SupplierPayableReport['invoices'][number]['status'], string> = {
    due_soon: 'Por vencer',
    overdue: 'Vencida',
    paid: 'Pagada',
    pending: 'Pendiente',
  };
  const paymentStatusLabel: Record<SupplierPayableReport['invoices'][number]['paymentStatus'], string> = {
    paid: 'pagada',
    partial: 'pago parcial',
    unpaid: 'sin pago',
  };

  return (
    <View style={styles.purchaseHeroPanel}>
      <View style={styles.analyticsHeader}>
        <View>
          <Text style={styles.controlKicker}>Cuentas por pagar</Text>
          <Text style={styles.controlTitle}>Proveedores y facturas</Text>
        </View>
        <CircleDollarSign color="#0f172a" size={22} strokeWidth={2.5} />
      </View>

      <View style={styles.purchaseStatsRow}>
        <View style={styles.purchaseStatBox}>
          <Text style={styles.purchaseStatLabel}>Pendiente</Text>
          <Text style={styles.purchaseStatValue}>{formatCurrency(report.summary.pendingAmount)}</Text>
        </View>
        <View style={styles.purchaseStatBox}>
          <Text style={styles.purchaseStatLabel}>Vencido</Text>
          <Text style={styles.purchaseStatValue}>{formatCurrency(report.summary.overdueAmount)}</Text>
        </View>
        <View style={styles.purchaseStatBox}>
          <Text style={styles.purchaseStatLabel}>Por vencer</Text>
          <Text style={styles.purchaseStatValue}>{formatCurrency(report.summary.dueSoonAmount)}</Text>
        </View>
        <View style={styles.purchaseStatBox}>
          <Text style={styles.purchaseStatLabel}>Parciales</Text>
          <Text style={styles.purchaseStatValue}>{report.summary.partialInvoiceCount}</Text>
        </View>
        <View style={styles.purchaseStatBox}>
          <Text style={styles.purchaseStatLabel}>Caja comp.</Text>
          <Text style={styles.purchaseStatValue}>{formatCurrency(report.summary.committedCashFlowAmount)}</Text>
        </View>
      </View>

      {report.invoices.filter((invoice) => invoice.status !== 'paid').length > 0 ? (
        <View style={styles.diagnosticsList}>
          {report.invoices.filter((invoice) => invoice.status !== 'paid').slice(0, 6).map((invoice) => (
            <View key={`payable-${invoice.id}`} style={styles.reportLine}>
              <View style={styles.reportCopy}>
                <Text numberOfLines={1} style={styles.reportName}>{invoice.supplierName}</Text>
                <Text style={styles.reportMeta}>
                  {invoice.productName} · {invoice.quantity} und. · {statusLabel[invoice.status]} · {paymentStatusLabel[invoice.paymentStatus]}
                </Text>
                <Text style={styles.reportMeta}>
                  pagado {formatCurrency(invoice.paidAmount)} · saldo {formatCurrency(invoice.remainingAmount)} · {invoice.expectedAt ? `vence ${invoice.expectedAt}` : 'sin fecha de vencimiento'}
                </Text>
              </View>
              <Text style={invoice.status === 'overdue' ? styles.reportWarning : styles.reportRevenue}>
                {formatCurrency(invoice.remainingAmount)}
              </Text>
            </View>
          ))}
        </View>
      ) : (
        <Text style={styles.emptyInlineText}>No hay facturas pendientes de proveedor.</Text>
      )}

      {report.suppliers.length > 0 ? (
        <View style={styles.alertRunbook}>
          {report.suppliers.slice(0, 4).map((supplier) => (
            <Text key={`supplier-ranking-${supplier.supplierName}`} style={styles.alertRunbookStep}>
              {supplier.supplierName}: deuda {formatCurrency(supplier.pendingAmount)} · parcial {formatCurrency(supplier.partialPaidAmount)} · vence {supplier.nextDueAt ?? 's/f'}
            </Text>
          ))}
        </View>
      ) : null}
    </View>
  );
}

function ProcureToPayPanel({ report }: { report: ProcureToPayReport }) {
  const stageLabel: Record<ProcureToPayReport['lines'][number]['stage'], string> = {
    approval: 'Aprobacion',
    payment: 'Pago',
    purchase_order: 'OC',
    receiving: 'Recepcion',
    return_credit: 'Credito',
    supplier_invoice: 'Factura',
    variance: 'Diferencia',
  };

  return (
    <View style={styles.purchaseHeroPanel} testID="admin-procure-to-pay">
      <View style={styles.analyticsHeader}>
        <View>
          <Text style={styles.controlKicker}>Procure-to-pay</Text>
          <Text style={styles.controlTitle}>Solicitud a proveedor pagado</Text>
        </View>
        <ClipboardList color={report.summary.approvalPendingCount > 0 ? '#b42318' : '#0f172a'} size={22} strokeWidth={2.5} />
      </View>

      <View style={styles.purchaseStatsRow}>
        <View style={styles.purchaseStatBox}>
          <Text style={styles.purchaseStatLabel}>OC</Text>
          <Text style={styles.purchaseStatValue}>{report.summary.purchaseOrderCount}</Text>
        </View>
        <View style={styles.purchaseStatBox}>
          <Text style={styles.purchaseStatLabel}>Aprobar</Text>
          <Text style={styles.purchaseStatValue}>{report.summary.approvalPendingCount}</Text>
        </View>
        <View style={styles.purchaseStatBox}>
          <Text style={styles.purchaseStatLabel}>Recepcion</Text>
          <Text style={styles.purchaseStatValue}>{report.summary.receivingPendingCount}</Text>
        </View>
        <View style={styles.purchaseStatBox}>
          <Text style={styles.purchaseStatLabel}>Factura</Text>
          <Text style={styles.purchaseStatValue}>{report.summary.invoiceMissingCount}</Text>
        </View>
        <View style={styles.purchaseStatBox}>
          <Text style={styles.purchaseStatLabel}>Saldo</Text>
          <Text style={styles.purchaseStatValue}>{formatCurrency(report.summary.paymentPendingAmount)}</Text>
        </View>
      </View>

      {report.lines.length > 0 ? (
        <View style={styles.diagnosticsList}>
          {report.lines.slice(0, 6).map((line) => (
            <View key={line.id} style={styles.reportLine}>
              <View style={styles.reportCopy}>
                <Text numberOfLines={1} style={styles.reportName}>{line.title}</Text>
                <Text style={styles.reportMeta}>{line.supplierName} · {line.detail}</Text>
                <Text style={styles.reportMeta}>{line.nextAction}</Text>
              </View>
              <View style={styles.reportAmounts}>
                <Text style={line.risk === 'red' ? styles.reportWarning : styles.reportRevenue}>
                  {stageLabel[line.stage]}
                </Text>
                <Text style={styles.reportProfit}>{formatCurrency(line.remainingAmount)}</Text>
              </View>
            </View>
          ))}
        </View>
      ) : (
        <Text style={styles.emptyInlineText}>Sin compras para recorrer el ciclo procure-to-pay.</Text>
      )}
    </View>
  );
}

function Supplier360Panel({ report }: { report: Supplier360Report }) {
  const formatPercent = (value: number) => `${Math.round(value * 100)}%`;
  const getSupplierRecommendation = (supplier: Supplier360Report['suppliers'][number]) => {
    if (supplier.risk === 'red') {
      return supplier.alternativeSupplierName
        ? `Reducir compra y cotizar con ${supplier.alternativeSupplierName}.`
        : 'Bloquear nuevas compras grandes hasta resolver deuda, diferencias o cumplimiento.';
    }

    if (supplier.risk === 'yellow') {
      return supplier.priceTrend === 'up'
        ? 'Negociar costo antes de reponer y comparar alternativa.'
        : 'Comprar solo lo urgente y hacer seguimiento de entrega/deuda.';
    }

    return 'Proveedor apto para reposicion recurrente.';
  };

  return (
    <View style={styles.purchaseHeroPanel} testID="admin-supplier-360">
      <View style={styles.analyticsHeader}>
        <View>
          <Text style={styles.controlKicker}>Ranking de proveedores</Text>
          <Text style={styles.controlTitle}>Precios, cumplimiento y alternativas</Text>
        </View>
        <Truck color={report.summary.redRiskCount > 0 ? '#b42318' : '#0f172a'} size={22} strokeWidth={2.5} />
      </View>

      <View style={styles.purchaseStatsRow}>
        <View style={styles.purchaseStatBox}>
          <Text style={styles.purchaseStatLabel}>Proveedores</Text>
          <Text style={styles.purchaseStatValue}>{report.summary.supplierCount}</Text>
        </View>
        <View style={styles.purchaseStatBox}>
          <Text style={styles.purchaseStatLabel}>Cumplim.</Text>
          <Text style={styles.purchaseStatValue}>{formatPercent(report.summary.averageDeliveryComplianceRate)}</Text>
        </View>
        <View style={styles.purchaseStatBox}>
          <Text style={styles.purchaseStatLabel}>Deuda</Text>
          <Text style={styles.purchaseStatValue}>{formatCurrency(report.summary.debtAmount)}</Text>
        </View>
        <View style={styles.purchaseStatBox}>
          <Text style={styles.purchaseStatLabel}>Dif.</Text>
          <Text style={styles.purchaseStatValue}>{formatCurrency(report.summary.differenceAmount)}</Text>
        </View>
      </View>

      {report.suppliers.length > 0 ? (
        <View style={styles.diagnosticsList}>
          {report.suppliers.slice(0, 6).map((supplier, index) => (
            <View key={`supplier-360-${supplier.supplierName}`} style={styles.reportLine}>
              <View style={styles.reportCopy}>
                <Text numberOfLines={1} style={styles.reportName}>#{index + 1} · {supplier.supplierName}</Text>
                <Text style={styles.reportMeta}>
                  {supplier.productCount} producto(s) · entrega {formatPercent(supplier.deliveryComplianceRate)} · lead {supplier.averageLeadTimeDays}d · tendencia {supplier.priceTrend}
                </Text>
                <Text style={styles.reportMeta}>
                  deuda {formatCurrency(supplier.debtAmount)} · dif. {formatCurrency(supplier.differenceAmount)}{supplier.alternativeSupplierName ? ` · alt. ${supplier.alternativeSupplierName}` : ''}
                </Text>
                <Text style={styles.reportMeta}>{getSupplierRecommendation(supplier)}</Text>
              </View>
              <View style={styles.reportAmounts}>
                <Text style={supplier.risk === 'red' ? styles.reportWarning : styles.reportRevenue}>
                  {supplier.risk}
                </Text>
                <Text style={styles.reportProfit}>{supplier.rankingScore}</Text>
              </View>
            </View>
          ))}
        </View>
      ) : (
        <Text style={styles.emptyInlineText}>Aun no hay historial suficiente para evaluar proveedores.</Text>
      )}
    </View>
  );
}

export function PurchasesModule({
  canManagePurchases,
  draft,
  entries,
  intelligentPurchasingReport,
  onChangeDraft,
  onApproveRecommendation,
  onCreatePending,
  onReceiveDraft,
  onReceiveEntry,
  onSelectProduct,
  ownerReplenishmentReport,
  products,
  procureToPayReport,
  smartPurchasePlan,
  supplier360Report,
  supplierPayableReport,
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

      <SmartPurchasePanel plan={smartPurchasePlan} onSelectProduct={onSelectProduct} />

      <IntelligentPurchasingPanel report={intelligentPurchasingReport} />

      <OwnerReplenishmentPanel report={ownerReplenishmentReport} onApproveRecommendation={onApproveRecommendation} />

      <SupplierPayablesPanel report={supplierPayableReport} />

      <ProcureToPayPanel report={procureToPayReport} />

      <Supplier360Panel report={supplier360Report} />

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
        <View style={styles.twoColumns}>
          <AdminField
            keyboardType="decimal-pad"
            label="Pago parcial"
            value={draft.paidAmount}
            onChangeText={(value) => onChangeDraft('paidAmount', value)}
          />
          <AdminField
            label="Nota pago"
            value={draft.paymentNote}
            onChangeText={(value) => onChangeDraft('paymentNote', value)}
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
