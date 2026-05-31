import { useMemo, useState, type Dispatch, type SetStateAction } from 'react';
import { Alert, Linking, Pressable, ScrollView, Text, View } from 'react-native';
import {
  AlertTriangle,
  BadgeCheck,
  BarChart3,
  Bell,
  ClipboardList,
  Clock3,
  CreditCard,
  DollarSign,
  LayoutDashboard,
  MessageCircle,
  Package,
  PackagePlus,
  RefreshCcw,
  ReceiptText,
  Search,
  ShoppingBag,
  TrendingUp,
  Truck,
  WifiOff,
  Users,
} from 'lucide-react-native';

import {
  AdminMetricGrid,
  BUSINESS_NAME,
  buildAdminCommandPalette,
  buildAdminGlobalSearchReport,
  buildCourierRoutePlan,
  canRoleChangeOrderStatus,
  formatCurrency,
  getLatestOperationalAlertAcknowledgement,
  isOperationalAlertClosed,
  SearchBar,
} from '@appmayda/shared/admin';
import { SectionHeader } from '@appmayda/shared/components/ui';
import { OutboxConflictPanel, OutboxQueuePanel, SyncCenterPanel } from '@appmayda/shared/sync';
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
  AdminOrderStatusHistoryEvent,
  AdminTeamMember,
  CustomerCrmInsight,
  InventoryBatchExpiryReport,
  InternalNotification,
  InternalNotificationCenter,
  OrderClaim,
  OrderPreparationRecord,
  OperationalAlertAcknowledgement,
  OperationalAlertAcknowledgementStatus,
  OperationalAlertHistoryItem,
  OperationalIncident,
  OperationalIncidentCenter,
  OperationalHealthRun,
  OperationalHealthSummary,
  OperationsCommandCenter,
  MultiStoreOperationsReport,
  OfflineFirstReport,
  OperationalNotification,
  OperationalAnomalyReport,
  ActionComplianceReport,
  AdminCommandPaletteItem,
  AdminPresenceCenter,
  AdminRemoteConfigSummary,
  BusinessHealthScoreReport,
  DailyEmergencyModeReport,
  DeceptiveProductsReport,
  DangerousDiscountControlReport,
  DecisionCashProjectionReport,
  DependencyRiskReport,
  DormantProductsReport,
  HiddenLossCenterReport,
  LikelyReorderCustomerReport,
  OperationalEventLedgerReport,
  OperationalComplianceMonitorReport,
  PostMortemReport,
  PrivacyRetentionCleanupSummary,
  PrivacyRetentionPolicy,
  Product,
  OrderStatus,
  PaymentMethod,
  PaymentReconciliationIssue,
  PaymentReconciliationReport,
  PendingDecisionCenterReport,
  ProductTrafficLightReport,
  PromotionResultControlReport,
  RecurringClaimsReport,
  RiskyOrderDetectorReport,
  SensitiveChangeAuditReport,
  ProjectedCashFlowReport,
  ReportSnapshotHistory,
  SmartDayCloseReport,
  SmartPricingControlReport,
  SupplierEarlyWarningReport,
  SupplierProductComparatorReport,
  TeamActionRankingReport,
  OperatingExpense,
  OperatingExpenseDraft,
  AccountingMonthlyReport,
  DemandForecastReport,
  LossShrinkageReport,
  OperationalDecisionSimulationReport,
  OperationalSlaLine,
  OperationalSlaReport,
  OperationalTaskLine,
  OperationalTasksReport,
  OwnerDecisionBookReport,
  OwnerDailyAssistantReport,
  OwnerWeeklySummaryReport,
  PurchaseEntry,
  ProductMarginHistoryReport,
  ProfitableComboSuggestionReport,
  RoleOperationsReport,
  SaveOperationalAlertAcknowledgementInput,
  StaffPlanningReport,
  StoreRiskMapReport,
  StockoutPredictionReport,
  TomorrowAgendaReport,
  TrappedCashMapReport,
  TodayActionCenterReport,
  TodayActionLine,
  VipCustomerPanelReport,
  WeeklyCashPredictionReport,
  UnifiedAccountingLedgerReport,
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

const getTodayActionIcon = (domain: TodayActionLine['domain']) => {
  if (domain === 'orders') {
    return <Clock3 color="#b45309" size={19} strokeWidth={2.6} />;
  }

  if (domain === 'payments') {
    return <CreditCard color="#2563eb" size={19} strokeWidth={2.6} />;
  }

  if (domain === 'expiry' || domain === 'stock') {
    return <Package color="#b42318" size={19} strokeWidth={2.6} />;
  }

  if (domain === 'purchases') {
    return <PackagePlus color="#0f766e" size={19} strokeWidth={2.6} />;
  }

  return <MessageCircle color="#7c3aed" size={19} strokeWidth={2.6} />;
};

const getCommandPaletteIcon = (item: AdminCommandPaletteItem) => {
  if (item.kind === 'entity') {
    if (item.targetTab === 'orders') {
      return <Clock3 color="#b45309" size={18} strokeWidth={2.5} />;
    }

    if (item.targetTab === 'products') {
      return <Package color="#b42318" size={18} strokeWidth={2.5} />;
    }

    if (item.targetTab === 'customers') {
      return <MessageCircle color="#7c3aed" size={18} strokeWidth={2.5} />;
    }

    return <Search color="#0f172a" size={18} strokeWidth={2.5} />;
  }

  if (item.action === 'create_product') {
    return <PackagePlus color="#b42318" size={18} strokeWidth={2.5} />;
  }

  if (item.action === 'close_cash') {
    return <ReceiptText color="#2563eb" size={18} strokeWidth={2.5} />;
  }

  if (item.action === 'generate_snapshot' || item.action === 'export_orders') {
    return <BarChart3 color="#0f766e" size={18} strokeWidth={2.5} />;
  }

  if (item.action === 'open_conflict_center' || item.action === 'sync_pending') {
    return <WifiOff color="#b42318" size={18} strokeWidth={2.5} />;
  }

  return <Search color="#0f172a" size={18} strokeWidth={2.5} />;
};

const getDashboardToneColor = (tone: 'green' | 'red' | 'yellow') =>
  tone === 'red' ? '#b42318' : tone === 'yellow' ? '#b45309' : '#0f766e';

const getPendingDecisionIcon = (domain: PendingDecisionCenterReport['decisions'][number]['domain']) => {
  if (domain === 'purchase' || domain === 'batch' || domain === 'price') {
    return <Package color="#b42318" size={18} strokeWidth={2.5} />;
  }

  if (domain === 'payment' || domain === 'return' || domain === 'loss') {
    return <DollarSign color="#2563eb" size={18} strokeWidth={2.5} />;
  }

  return <ShoppingBag color="#7c3aed" size={18} strokeWidth={2.5} />;
};

function DailyEmergencyModePanel({
  onOpenAction,
  report,
}: {
  onOpenAction: (action: DailyEmergencyModeReport['firstAction']) => void;
  report: DailyEmergencyModeReport;
}) {
  const toneColor = getDashboardToneColor(report.overallTone);

  return (
    <View style={styles.analyticsPanel} testID="admin-daily-emergency-mode">
      <View style={styles.analyticsHeader}>
        <View>
          <Text style={styles.controlKicker}>Modo emergencia del dia</Text>
          <Text style={styles.controlTitle}>{report.headline}</Text>
        </View>
        <AlertTriangle color={toneColor} size={22} strokeWidth={2.5} />
      </View>

      <AdminMetricGrid
        items={[
          { icon: <DollarSign color="#b42318" size={20} />, label: 'Caja dif.', value: formatCurrency(report.summary.cashDifference) },
          { icon: <Clock3 color="#b45309" size={20} />, label: 'Atrasados', value: String(report.summary.delayedOrderCount) },
          { icon: <CreditCard color="#2563eb" size={20} />, label: 'Pagos', value: String(report.summary.paymentIssueCount) },
          { icon: <Package color="#b42318" size={20} />, label: 'Stock', value: String(report.summary.stockCriticalCount) },
          { icon: <Truck color="#0f766e" size={20} />, label: 'Listos', value: String(report.summary.readyDeliveryCount) },
          { icon: <AlertTriangle color={toneColor} size={20} />, label: 'Frentes', value: String(report.summary.emergencyCount) },
        ]}
      />

      <View style={styles.reportLine}>
        <View style={styles.reportCopy}>
          <Text numberOfLines={1} style={styles.reportName}>Atiende primero: {report.firstAction.title}</Text>
          <Text style={styles.reportMeta}>{report.firstAction.detail}</Text>
          <Text style={styles.reportMeta}>
            {report.firstAction.responsible ? `responsable ${report.firstAction.responsible}` : 'Sin responsable directo asignado'}
          </Text>
        </View>
        <Pressable style={styles.backupRecordButton} onPress={() => onOpenAction(report.firstAction)}>
          <Text style={styles.backupRecordButtonText}>{report.firstAction.actionLabel}</Text>
        </Pressable>
      </View>

      {report.actions.length > 1 ? (
        <View style={styles.alertRunbook}>
          {report.actions.slice(1, 4).map((action) => (
            <Text key={action.id} style={styles.alertRunbookStep}>
              {action.title}: {action.detail}
            </Text>
          ))}
        </View>
      ) : null}
    </View>
  );
}

function BusinessHealthScorePanel({ report }: { report: BusinessHealthScoreReport }) {
  const toneColor = getDashboardToneColor(report.tone);

  return (
    <View style={styles.analyticsPanel} testID="admin-business-health-score">
      <View style={styles.analyticsHeader}>
        <View>
          <Text style={styles.controlKicker}>Score de salud del negocio</Text>
          <Text style={styles.controlTitle}>{report.headline}</Text>
        </View>
        <View style={styles.heroMetricPill}>
          <Text style={styles.heroMetricLabel}>Salud</Text>
          <Text style={[styles.heroMetricValue, { color: toneColor }]}>{report.score}</Text>
        </View>
      </View>

      <AdminMetricGrid
        items={report.signals.map((signal) => ({
          icon: <BarChart3 color={getDashboardToneColor(signal.tone)} size={20} />,
          label: signal.label,
          value: String(signal.score),
        }))}
      />

      <View style={styles.diagnosticsList}>
        {report.signals
          .filter((signal) => signal.tone !== 'green')
          .slice(0, 4)
          .map((signal) => (
            <View key={`business-health-${signal.key}`} style={styles.diagnosticsLine}>
              <View style={styles.diagnosticsCopy}>
                <Text style={styles.diagnosticsEntity}>{signal.label} · {signal.score}/100</Text>
                <Text style={styles.diagnosticsError}>{signal.detail}</Text>
              </View>
              <Text style={signal.tone === 'red' ? styles.reportWarning : styles.reportRevenue}>{signal.tone}</Text>
            </View>
          ))}
        {report.summary.criticalSignalCount === 0 && report.summary.warningSignalCount === 0 ? (
          <Text style={styles.emptyInlineText}>Todas las senales principales estan en verde.</Text>
        ) : null}
      </View>
    </View>
  );
}

function OwnerDailyAssistantPanel({
  onOpenDecision,
  report,
}: {
  onOpenDecision: (decision: OwnerDailyAssistantReport['nextDecision']) => void;
  report: OwnerDailyAssistantReport;
}) {
  const toneColor = report.riskTone === 'red' ? '#b42318' : report.riskTone === 'yellow' ? '#b45309' : '#0f766e';

  return (
    <View style={styles.analyticsPanel} testID="admin-owner-daily-assistant">
      <View style={styles.analyticsHeader}>
        <View>
          <Text style={styles.controlKicker}>Asistente diario del dueno</Text>
          <Text style={styles.controlTitle}>{report.headline}</Text>
        </View>
        <BadgeCheck color={toneColor} size={22} strokeWidth={2.5} />
      </View>

      <AdminMetricGrid
        items={report.metrics.map((metric) => ({
          icon: <BarChart3 color={metric.tone === 'red' ? '#b42318' : metric.tone === 'yellow' ? '#b45309' : '#0f766e'} size={20} />,
          label: metric.label,
          value: metric.value,
        }))}
      />

      <View style={styles.alertRunbook}>
        {report.summaryLines.map((line) => (
          <Text key={line} style={styles.alertRunbookStep}>{line}</Text>
        ))}
      </View>

      <View style={styles.reportLine}>
        <View style={styles.reportCopy}>
          <Text style={styles.reportName}>{report.nextDecision.title}</Text>
          <Text style={styles.reportMeta}>{report.nextDecision.detail}</Text>
        </View>
        <Pressable style={styles.backupRecordButton} onPress={() => onOpenDecision(report.nextDecision)}>
          <Text style={styles.backupRecordButtonText}>{report.nextDecision.actionLabel}</Text>
        </Pressable>
      </View>
    </View>
  );
}

function StockoutPredictionPanel({
  onOpenProduct,
  report,
}: {
  onOpenProduct: (productName: string) => void;
  report: StockoutPredictionReport;
}) {
  return (
    <View style={styles.analyticsPanel} testID="admin-stockout-prediction">
      <View style={styles.analyticsHeader}>
        <View>
          <Text style={styles.controlKicker}>Prediccion de quiebre</Text>
          <Text style={styles.controlTitle}>Cuantos dias quedan al ritmo actual</Text>
        </View>
        <Package color={report.summary.criticalCount > 0 ? '#b42318' : '#0f766e'} size={22} strokeWidth={2.5} />
      </View>

      <AdminMetricGrid
        items={[
          { icon: <AlertTriangle color="#b42318" size={20} />, label: 'Criticos', value: String(report.summary.criticalCount) },
          { icon: <Clock3 color="#b45309" size={20} />, label: 'Pronosticados', value: String(report.summary.forecastedCount) },
          { icon: <PackagePlus color="#0f766e" size={20} />, label: 'Comprar', value: String(report.summary.recommendedPurchaseQuantity) },
        ]}
      />

      {report.lines.length > 0 ? (
        <View style={styles.diagnosticsList}>
          {report.lines.slice(0, 5).map((line) => (
            <View key={`stockout-${line.productId}`} style={styles.reportLine}>
              <View style={styles.reportCopy}>
                <Text numberOfLines={1} style={styles.reportName}>{line.productName}</Text>
                <Text style={styles.reportMeta}>{line.detail}</Text>
                <Text style={styles.reportMeta}>
                  sugerido +{line.recommendedPurchaseQuantity}{line.recommendedSupplierName ? ` · ${line.recommendedSupplierName}` : ''}
                </Text>
              </View>
              <Pressable style={styles.backupRecordButton} onPress={() => onOpenProduct(line.productName)}>
                <Text style={line.risk === 'critical' ? styles.reportWarning : styles.reportRevenue}>{line.daysLabel}</Text>
              </Pressable>
            </View>
          ))}
        </View>
      ) : (
        <Text style={styles.emptyInlineText}>Sin quiebres proyectados en el horizonte actual.</Text>
      )}
    </View>
  );
}

function PendingDecisionCenterPanel({
  onOpenDecision,
  report,
}: {
  onOpenDecision: (decision: PendingDecisionCenterReport['decisions'][number]) => void;
  report: PendingDecisionCenterReport;
}) {
  return (
    <View style={styles.analyticsPanel} testID="admin-pending-decision-center">
      <View style={styles.analyticsHeader}>
        <View>
          <Text style={styles.controlKicker}>Centro de decisiones pendientes</Text>
          <Text style={styles.controlTitle}>Compras, precios, devoluciones, lotes y pagos</Text>
        </View>
        <ClipboardList color={report.summary.highRiskCount > 0 ? '#b42318' : '#0f766e'} size={22} strokeWidth={2.5} />
      </View>

      <AdminMetricGrid
        items={[
          { icon: <ClipboardList color="#0f172a" size={20} />, label: 'Pendientes', value: String(report.summary.decisionCount) },
          { icon: <AlertTriangle color="#b42318" size={20} />, label: 'Riesgo alto', value: String(report.summary.highRiskCount) },
          { icon: <BadgeCheck color="#b45309" size={20} />, label: 'Aprobar', value: String(report.summary.approvalRequiredCount) },
          { icon: <Clock3 color="#b45309" size={20} />, label: 'Revision', value: String(report.summary.reviewCount) },
          { icon: <AlertTriangle color="#b42318" size={20} />, label: 'Bloq.', value: String(report.summary.blockedCount) },
          { icon: <DollarSign color="#2563eb" size={20} />, label: 'Impacto', value: formatCurrency(report.summary.impactAmount) },
        ]}
      />

      {report.decisions.length > 0 ? (
        <View style={styles.diagnosticsList}>
          {report.decisions.slice(0, 7).map((decision) => (
            <View key={decision.id} style={styles.reportLine}>
              <View style={styles.reportCopy}>
                <Text numberOfLines={1} style={styles.reportName}>{decision.title}</Text>
                <Text style={styles.reportMeta}>
                  {decision.domain} · {decision.status} · impacto {formatCurrency(decision.impactAmount)}
                </Text>
                <Text style={styles.reportMeta}>{decision.detail}</Text>
              </View>
              <View style={styles.reportAmounts}>
                {getPendingDecisionIcon(decision.domain)}
                <Pressable style={styles.backupRecordButton} onPress={() => onOpenDecision(decision)}>
                  <Text style={styles.backupRecordButtonText}>{decision.actionLabel}</Text>
                </Pressable>
              </View>
            </View>
          ))}
        </View>
      ) : (
        <Text style={styles.emptyInlineText}>No hay aprobaciones ni bloqueos esperando al dueno.</Text>
      )}
    </View>
  );
}

function SmartDayClosePanel({
  onCloseDay,
  report,
}: {
  onCloseDay: () => void;
  report: SmartDayCloseReport;
}) {
  const toneColor = getDashboardToneColor(report.tone);

  return (
    <View style={styles.analyticsPanel} testID="admin-smart-day-close">
      <View style={styles.analyticsHeader}>
        <View>
          <Text style={styles.controlKicker}>Cierre inteligente del dia</Text>
          <Text style={styles.controlTitle}>{report.recommendation}</Text>
        </View>
        <BadgeCheck color={toneColor} size={22} strokeWidth={2.5} />
      </View>

      <AdminMetricGrid
        items={[
          { icon: <DollarSign color={toneColor} size={20} />, label: 'Caja dif.', value: formatCurrency(report.summary.cashDifference) },
          { icon: <CreditCard color="#2563eb" size={20} />, label: 'Pagos', value: String(report.summary.paymentIssueCount) },
          { icon: <Clock3 color="#b45309" size={20} />, label: 'Sin entregar', value: String(report.summary.unresolvedOrderCount) },
          { icon: <Package color="#0f766e" size={20} />, label: 'Recibidas', value: String(report.summary.purchaseReceivedCount) },
          { icon: <AlertTriangle color="#b42318" size={20} />, label: 'Alertas', value: String(report.summary.alertCount) },
        ]}
      />

      <View style={styles.diagnosticsList}>
        {report.lines.map((line) => (
          <View key={line.id} style={styles.reportLine}>
            <View style={styles.reportCopy}>
              <Text numberOfLines={1} style={styles.reportName}>{line.label} · {line.value}</Text>
              <Text style={styles.reportMeta}>{line.detail}</Text>
              <Text style={styles.reportMeta}>{line.action}</Text>
            </View>
            <Text style={line.tone === 'red' ? styles.reportWarning : styles.reportRevenue}>{line.tone}</Text>
          </View>
        ))}
      </View>

      <Pressable style={styles.secondaryAction} onPress={onCloseDay}>
        <BadgeCheck color="#0f172a" size={17} strokeWidth={2.5} />
        <Text style={styles.secondaryActionText}>{report.shouldClose ? 'Cerrar dia' : 'Revisar antes de cerrar'}</Text>
      </Pressable>
    </View>
  );
}

function TomorrowAgendaPanel({
  onOpenCustomers,
  onOpenOrders,
  onOpenProducts,
  onOpenPurchases,
  report,
}: {
  onOpenCustomers: () => void;
  onOpenOrders: () => void;
  onOpenProducts: () => void;
  onOpenPurchases: () => void;
  report: TomorrowAgendaReport;
}) {
  const openAgendaItem = (area: TomorrowAgendaReport['items'][number]['ownerArea']) => {
    if (area === 'customers') {
      onOpenCustomers();
      return;
    }

    if (area === 'products') {
      onOpenProducts();
      return;
    }

    if (area === 'purchases') {
      onOpenPurchases();
      return;
    }

    onOpenOrders();
  };

  return (
    <View style={styles.analyticsPanel} testID="admin-tomorrow-agenda">
      <View style={styles.analyticsHeader}>
        <View>
          <Text style={styles.controlKicker}>Agenda automatica de manana</Text>
          <Text style={styles.controlTitle}>Compras, clientes, pagos, rutas y responsables</Text>
        </View>
        <Clock3 color={report.items.some((item) => item.tone === 'red') ? '#b42318' : '#0f766e'} size={22} strokeWidth={2.5} />
      </View>

      <AdminMetricGrid
        items={[
          { icon: <PackagePlus color="#b42318" size={20} />, label: 'Compras', value: String(report.summary.urgentPurchaseCount) },
          { icon: <MessageCircle color="#7c3aed" size={20} />, label: 'Clientes', value: String(report.summary.customerContactCount) },
          { icon: <ShoppingBag color="#0f766e" size={20} />, label: 'Promos', value: String(report.summary.promotionProductCount) },
          { icon: <CreditCard color="#2563eb" size={20} />, label: 'Pagos', value: String(report.summary.paymentConciliationCount) },
          { icon: <Truck color="#b45309" size={20} />, label: 'Rutas', value: String(report.summary.earlyRouteCount) },
          { icon: <BadgeCheck color="#0f172a" size={20} />, label: 'Resp.', value: String(report.summary.responsibleCount) },
        ]}
      />

      <View style={styles.diagnosticsList}>
        {report.items.slice(0, 7).map((item) => (
          <View key={item.id} style={styles.reportLine}>
            <View style={styles.reportCopy}>
              <Text numberOfLines={1} style={styles.reportName}>{item.title}</Text>
              <Text style={styles.reportMeta}>{item.detail}</Text>
              <Text style={styles.reportMeta}>{item.responsible ? `responsable ${item.responsible}` : item.ownerArea}</Text>
            </View>
            <Pressable style={styles.backupRecordButton} onPress={() => openAgendaItem(item.ownerArea)}>
              <Text style={styles.backupRecordButtonText}>{item.actionLabel}</Text>
            </Pressable>
          </View>
        ))}
      </View>
    </View>
  );
}

function ProductTrafficLightPanel({
  onOpenProduct,
  report,
}: {
  onOpenProduct: (productName: string) => void;
  report: ProductTrafficLightReport;
}) {
  return (
    <View style={styles.analyticsPanel} testID="admin-product-traffic-light">
      <View style={styles.analyticsHeader}>
        <View>
          <Text style={styles.controlKicker}>Semaforo por producto</Text>
          <Text style={styles.controlTitle}>Sano, vender, subir precio, bloquear o reponer</Text>
        </View>
        <Package color={report.summary.block_sale + report.summary.restock_now > 0 ? '#b42318' : '#0f766e'} size={22} strokeWidth={2.5} />
      </View>

      <AdminMetricGrid
        items={[
          { icon: <BadgeCheck color="#0f766e" size={20} />, label: 'Sanos', value: String(report.summary.healthy) },
          { icon: <PackagePlus color="#b42318" size={20} />, label: 'Reponer', value: String(report.summary.restock_now) },
          { icon: <DollarSign color="#b45309" size={20} />, label: 'Subir precio', value: String(report.summary.raise_price) },
          { icon: <ShoppingBag color="#7c3aed" size={20} />, label: 'Vender', value: String(report.summary.sell_fast) },
          { icon: <AlertTriangle color="#b42318" size={20} />, label: 'Bloquear', value: String(report.summary.block_sale) },
          { icon: <Package color="#64748b" size={20} />, label: 'Liquidar', value: String(report.summary.liquidate) },
        ]}
      />

      <View style={styles.diagnosticsList}>
        {report.lines.filter((line) => line.status !== 'healthy').slice(0, 7).map((line) => (
          <View key={`traffic-${line.productId}`} style={styles.reportLine}>
            <View style={styles.reportCopy}>
              <Text numberOfLines={1} style={styles.reportName}>{line.productName} · {line.status.replace(/_/g, ' ')}</Text>
              <Text style={styles.reportMeta}>{line.detail}</Text>
            </View>
            <Pressable style={styles.backupRecordButton} onPress={() => onOpenProduct(line.productName)}>
              <Text style={styles.backupRecordButtonText}>{line.actionLabel}</Text>
            </Pressable>
          </View>
        ))}
      </View>
    </View>
  );
}

function TrappedCashMapPanel({ report }: { report: TrappedCashMapReport }) {
  return (
    <View style={styles.analyticsPanel} testID="admin-trapped-cash-map">
      <View style={styles.analyticsHeader}>
        <View>
          <Text style={styles.controlKicker}>Mapa de dinero inmovilizado</Text>
          <Text style={styles.controlTitle}>Stock lento, vencimientos, margen y proveedores</Text>
        </View>
        <DollarSign color={report.summary.totalTrappedCash > 0 ? '#b45309' : '#0f766e'} size={22} strokeWidth={2.5} />
      </View>

      <AdminMetricGrid
        items={[
          { icon: <DollarSign color="#b45309" size={20} />, label: 'Total', value: formatCurrency(report.summary.totalTrappedCash) },
          { icon: <Package color="#64748b" size={20} />, label: 'Stock lento', value: formatCurrency(report.summary.slowStockAmount) },
          { icon: <AlertTriangle color="#b42318" size={20} />, label: 'Vence', value: formatCurrency(report.summary.expiringBatchAmount) },
          { icon: <TrendingUp color="#2563eb" size={20} />, label: 'Margen', value: formatCurrency(report.summary.lowMarginAmount) },
          { icon: <Truck color="#0f766e" size={20} />, label: 'Prov.', value: formatCurrency(report.summary.supplierAmount) },
        ]}
      />

      <View style={styles.diagnosticsList}>
        {report.lines.slice(0, 7).map((line) => (
          <View key={line.id} style={styles.reportLine}>
            <View style={styles.reportCopy}>
              <Text numberOfLines={1} style={styles.reportName}>{line.label}</Text>
              <Text style={styles.reportMeta}>{line.kind.replace(/_/g, ' ')} · {line.detail}</Text>
              <Text style={styles.reportMeta}>{line.action}</Text>
            </View>
            <Text style={line.tone === 'red' ? styles.reportWarning : styles.reportRevenue}>{formatCurrency(line.amount)}</Text>
          </View>
        ))}
      </View>
    </View>
  );
}

function DeceptiveProductsPanel({ report }: { report: DeceptiveProductsReport }) {
  return (
    <View style={styles.analyticsPanel} testID="admin-deceptive-products">
      <View style={styles.analyticsHeader}>
        <View>
          <Text style={styles.controlKicker}>Detector de productos enganosos</Text>
          <Text style={styles.controlTitle}>Venden, pero comen margen, caja o soporte</Text>
        </View>
        <AlertTriangle color={report.summary.productCount > 0 ? '#b42318' : '#0f766e'} size={22} strokeWidth={2.5} />
      </View>

      <AdminMetricGrid
        items={[
          { icon: <Package color="#b42318" size={20} />, label: 'Detectados', value: String(report.summary.productCount) },
          { icon: <TrendingUp color="#b45309" size={20} />, label: 'Margen bajo', value: String(report.summary.lowMarginCount) },
          { icon: <MessageCircle color="#7c3aed" size={20} />, label: 'Reclamos', value: String(report.summary.claimRiskCount) },
          { icon: <DollarSign color="#2563eb" size={20} />, label: 'Caja', value: formatCurrency(report.summary.stockCashRiskAmount) },
        ]}
      />

      <View style={styles.diagnosticsList}>
        {report.lines.slice(0, 6).map((line) => (
          <View key={`deceptive-${line.productId}`} style={styles.reportLine}>
            <View style={styles.reportCopy}>
              <Text numberOfLines={1} style={styles.reportName}>{line.productName}</Text>
              <Text style={styles.reportMeta}>{line.issue}</Text>
              <Text style={styles.reportMeta}>{line.detail}</Text>
            </View>
            <Text style={line.tone === 'red' ? styles.reportWarning : styles.reportRevenue}>{line.unitsSold} und.</Text>
          </View>
        ))}
      </View>
    </View>
  );
}

function PromotionResultControlPanel({
  onOpenPromotions,
  report,
}: {
  onOpenPromotions: () => void;
  report: PromotionResultControlReport;
}) {
  return (
    <View style={styles.analyticsPanel} testID="admin-promotion-result-control">
      <View style={styles.analyticsHeader}>
        <View>
          <Text style={styles.controlKicker}>Control de promociones con resultado</Text>
          <Text style={styles.controlTitle}>Ventas, margen, recompra, reclamos y stock</Text>
        </View>
        <ShoppingBag color={report.summary.stopCount > 0 ? '#b42318' : '#0f766e'} size={22} strokeWidth={2.5} />
      </View>

      <AdminMetricGrid
        items={[
          { icon: <ShoppingBag color="#0f766e" size={20} />, label: 'Pedidos', value: String(report.summary.testOrderCount) },
          { icon: <BadgeCheck color="#0f766e" size={20} />, label: 'Repetir', value: String(report.summary.repeatCount) },
          { icon: <Clock3 color="#b45309" size={20} />, label: 'Observar', value: String(report.summary.watchCount) },
          { icon: <AlertTriangle color="#b42318" size={20} />, label: 'Detener', value: String(report.summary.stopCount) },
          { icon: <MessageCircle color="#7c3aed" size={20} />, label: 'Reclamos', value: String(report.summary.claimCount) },
        ]}
      />

      <View style={styles.diagnosticsList}>
        {report.lines.slice(0, 6).map((line) => (
          <View key={line.id} style={styles.reportLine}>
            <View style={styles.reportCopy}>
              <Text numberOfLines={1} style={styles.reportName}>{line.label}</Text>
              <Text style={styles.reportMeta}>{line.detail}</Text>
              <Text style={styles.reportMeta}>{line.recommendation}</Text>
            </View>
            <Pressable style={styles.backupRecordButton} onPress={onOpenPromotions}>
              <Text style={styles.backupRecordButtonText}>{line.actionLabel}</Text>
            </Pressable>
          </View>
        ))}
      </View>
    </View>
  );
}

function WeeklyCashPredictionPanel({ report }: { report: WeeklyCashPredictionReport }) {
  return (
    <View style={styles.analyticsPanel} testID="admin-weekly-cash-prediction">
      <View style={styles.analyticsHeader}>
        <View>
          <Text style={styles.controlKicker}>Prediccion de caja semanal</Text>
          <Text style={styles.controlTitle}>{report.headline}</Text>
        </View>
        <DollarSign color={getDashboardToneColor(report.tone)} size={22} strokeWidth={2.5} />
      </View>

      <AdminMetricGrid
        items={[
          { icon: <DollarSign color="#0f766e" size={20} />, label: 'Cierre', value: formatCurrency(report.summary.endingCash) },
          { icon: <AlertTriangle color="#b42318" size={20} />, label: 'Minimo', value: formatCurrency(report.summary.minimumCash) },
          { icon: <Package color="#7c3aed" size={20} />, label: 'Comprom.', value: formatCurrency(report.summary.committedCashAmount) },
          { icon: <Clock3 color="#b45309" size={20} />, label: 'Dias riesgo', value: String(report.summary.riskDayCount) },
          { icon: <BadgeCheck color="#0f172a" size={20} />, label: 'Colchon', value: formatCurrency(report.summary.safetyCashBuffer) },
        ]}
      />

      <View style={styles.diagnosticsList}>
        {report.lines.slice(0, 5).map((line) => (
          <View key={`weekly-cash-${line.dateKey}`} style={styles.reportLine}>
            <View style={styles.reportCopy}>
              <Text style={styles.reportName}>{line.dateKey}</Text>
              <Text style={styles.reportMeta}>
                ventas {formatCurrency(line.expectedSales)} · pagos {formatCurrency(line.supplierPayablesDue)} · compras {formatCurrency(line.ownerPurchaseAmount)}
              </Text>
            </View>
            <Text style={line.risk === 'red' ? styles.reportWarning : styles.reportRevenue}>{formatCurrency(line.runningCash)}</Text>
          </View>
        ))}
      </View>
    </View>
  );
}

function TeamActionRankingPanel({ report }: { report: TeamActionRankingReport }) {
  return (
    <View style={styles.analyticsPanel} testID="admin-team-action-ranking">
      <View style={styles.analyticsHeader}>
        <View>
          <Text style={styles.controlKicker}>Ranking de acciones del equipo</Text>
          <Text style={styles.controlTitle}>Pedidos, errores, retrasos y recuperacion</Text>
        </View>
        <BadgeCheck color={report.summary.delayedCount > 0 ? '#b45309' : '#0f766e'} size={22} strokeWidth={2.5} />
      </View>

      <AdminMetricGrid
        items={[
          { icon: <BadgeCheck color="#0f766e" size={20} />, label: 'Equipo', value: String(report.summary.teamCount) },
          { icon: <Package color="#2563eb" size={20} />, label: 'Prep.', value: String(report.summary.preparedCount) },
          { icon: <Truck color="#0f766e" size={20} />, label: 'Entreg.', value: String(report.summary.deliveredCount) },
          { icon: <Clock3 color="#b45309" size={20} />, label: 'Retrasos', value: String(report.summary.delayedCount) },
          { icon: <TrendingUp color="#0f172a" size={20} />, label: 'Top', value: report.summary.topPerformerEmail?.split('@')[0] ?? 'N/D' },
        ]}
      />

      <View style={styles.diagnosticsList}>
        {report.lines.slice(0, 6).map((line) => (
          <View key={`team-ranking-${line.email}`} style={styles.reportLine}>
            <View style={styles.reportCopy}>
              <Text numberOfLines={1} style={styles.reportName}>{line.email} · {line.role}</Text>
              <Text style={styles.reportMeta}>
                prep {line.preparedCount} · entregas {line.deliveredCount} · reclamos {line.claimCount} · retrasos {line.delayedCount}
              </Text>
              <Text style={styles.reportMeta}>acciones de recuperacion {line.recoveryActionCount}</Text>
            </View>
            <Text style={line.tone === 'red' ? styles.reportWarning : styles.reportRevenue}>{line.score}</Text>
          </View>
        ))}
      </View>
    </View>
  );
}

function VipCustomerPanel({
  onOpenCustomers,
  report,
}: {
  onOpenCustomers: (phone: string) => void;
  report: VipCustomerPanelReport;
}) {
  return (
    <View style={styles.analyticsPanel} testID="admin-vip-customer-panel">
      <View style={styles.analyticsHeader}>
        <View>
          <Text style={styles.controlKicker}>Panel de clientes VIP</Text>
          <Text style={styles.controlTitle}>Alto valor, margen, frecuencia y proxima accion</Text>
        </View>
        <MessageCircle color={report.summary.atRiskVipCount > 0 ? '#b45309' : '#0f766e'} size={22} strokeWidth={2.5} />
      </View>

      <AdminMetricGrid
        items={[
          { icon: <MessageCircle color="#7c3aed" size={20} />, label: 'VIP', value: String(report.summary.customerCount) },
          { icon: <AlertTriangle color="#b45309" size={20} />, label: 'Riesgo', value: String(report.summary.atRiskVipCount) },
          { icon: <DollarSign color="#0f766e" size={20} />, label: 'Ventas', value: formatCurrency(report.summary.totalRevenue) },
          { icon: <TrendingUp color="#2563eb" size={20} />, label: 'Futuro', value: formatCurrency(report.summary.futureValueEstimate) },
        ]}
      />

      <View style={styles.diagnosticsList}>
        {report.lines.slice(0, 6).map((line) => (
          <View key={`vip-${line.phone}`} style={styles.reportLine}>
            <View style={styles.reportCopy}>
              <Text numberOfLines={1} style={styles.reportName}>{line.name}</Text>
              <Text style={styles.reportMeta}>
                margen {Math.round(line.marginRate * 100)}% · ventas {formatCurrency(line.revenue)} · futuro {formatCurrency(line.futureValueEstimate)}
              </Text>
              <Text style={styles.reportMeta}>{line.recommendation}</Text>
            </View>
            <Pressable style={styles.backupRecordButton} onPress={() => onOpenCustomers(line.phone)}>
              <Text style={styles.backupRecordButtonText}>{line.actionLabel}</Text>
            </Pressable>
          </View>
        ))}
      </View>
    </View>
  );
}

function SupplierEarlyWarningPanel({
  onOpenPurchases,
  report,
}: {
  onOpenPurchases: () => void;
  report: SupplierEarlyWarningReport;
}) {
  return (
    <View style={styles.analyticsPanel} testID="admin-supplier-early-warning">
      <View style={styles.analyticsHeader}>
        <View>
          <Text style={styles.controlKicker}>Control de proveedores con alerta temprana</Text>
          <Text style={styles.controlTitle}>Costo, entregas, deuda y vencimientos asociados</Text>
        </View>
        <Truck color={report.summary.redRiskCount > 0 ? '#b42318' : '#0f766e'} size={22} strokeWidth={2.5} />
      </View>

      <AdminMetricGrid
        items={[
          { icon: <Truck color="#0f172a" size={20} />, label: 'Prov.', value: String(report.summary.supplierCount) },
          { icon: <AlertTriangle color="#b42318" size={20} />, label: 'Rojo', value: String(report.summary.redRiskCount) },
          { icon: <TrendingUp color="#b45309" size={20} />, label: 'Costo+', value: String(report.summary.priceUpCount) },
          { icon: <DollarSign color="#2563eb" size={20} />, label: 'Deuda', value: formatCurrency(report.summary.debtAmount) },
          { icon: <Package color="#7c3aed" size={20} />, label: 'Vence', value: formatCurrency(report.summary.expiringBatchAmount) },
        ]}
      />

      <View style={styles.diagnosticsList}>
        {report.lines.slice(0, 6).map((line) => (
          <View key={`supplier-warning-${line.supplierName}`} style={styles.reportLine}>
            <View style={styles.reportCopy}>
              <Text numberOfLines={1} style={styles.reportName}>{line.supplierName}</Text>
              <Text style={styles.reportMeta}>{line.detail}</Text>
              <Text style={styles.reportMeta}>
                tendencia {line.priceTrend} · deuda {formatCurrency(line.debtAmount)} · vence {formatCurrency(line.expiringBatchAmount)}
              </Text>
            </View>
            <Pressable style={styles.backupRecordButton} onPress={onOpenPurchases}>
              <Text style={styles.backupRecordButtonText}>{line.actionLabel}</Text>
            </Pressable>
          </View>
        ))}
      </View>
    </View>
  );
}

type OwnerProfitControlRow = {
  actionLabel: string;
  detail: string;
  id: string;
  onPress: () => void;
  title: string;
  tone: 'green' | 'red' | 'yellow';
  value: string;
};

function OwnerProfitControlSuitePanel({
  dangerousDiscountControlReport,
  decisionCashProjectionReport,
  dependencyRiskReport,
  dormantProductsReport,
  hiddenLossCenterReport,
  likelyReorderCustomerReport,
  onOpenCustomers,
  onOpenOrders,
  onOpenProducts,
  onOpenPurchases,
  onOpenReports,
  operationalComplianceMonitorReport,
  ownerWeeklySummaryReport,
  productMarginHistoryReport,
  profitableComboSuggestionReport,
  recurringClaimsReport,
  riskyOrderDetectorReport,
  sensitiveChangeAuditReport,
  smartPricingControlReport,
  supplierProductComparatorReport,
}: {
  dangerousDiscountControlReport: DangerousDiscountControlReport;
  decisionCashProjectionReport: DecisionCashProjectionReport;
  dependencyRiskReport: DependencyRiskReport;
  dormantProductsReport: DormantProductsReport;
  hiddenLossCenterReport: HiddenLossCenterReport;
  likelyReorderCustomerReport: LikelyReorderCustomerReport;
  onOpenCustomers: () => void;
  onOpenOrders: () => void;
  onOpenProducts: () => void;
  onOpenPurchases: () => void;
  onOpenReports: () => void;
  operationalComplianceMonitorReport: OperationalComplianceMonitorReport;
  ownerWeeklySummaryReport: OwnerWeeklySummaryReport;
  productMarginHistoryReport: ProductMarginHistoryReport;
  profitableComboSuggestionReport: ProfitableComboSuggestionReport;
  recurringClaimsReport: RecurringClaimsReport;
  riskyOrderDetectorReport: RiskyOrderDetectorReport;
  sensitiveChangeAuditReport: SensitiveChangeAuditReport;
  smartPricingControlReport: SmartPricingControlReport;
  supplierProductComparatorReport: SupplierProductComparatorReport;
}) {
  const rows: OwnerProfitControlRow[] = [
    {
      actionLabel: 'Cerrar fugas',
      detail: hiddenLossCenterReport.headline,
      id: 'owner-profit-hidden-loss',
      onPress: onOpenReports,
      title: 'Centro de perdidas ocultas',
      tone: hiddenLossCenterReport.summary.totalAmount >= 100 ? 'red' : hiddenLossCenterReport.summary.totalAmount > 0 ? 'yellow' : 'green',
      value: formatCurrency(hiddenLossCenterReport.summary.totalAmount),
    },
    {
      actionLabel: 'Precios',
      detail: `${smartPricingControlReport.summary.supplierCostUpCount} costo(s) al alza, ${smartPricingControlReport.summary.marginRiskCount} margen(es) bajo minimo.`,
      id: 'owner-profit-smart-pricing',
      onPress: onOpenProducts,
      title: 'Control de precios inteligente',
      tone: smartPricingControlReport.summary.raiseNowCount > 0 ? 'red' : smartPricingControlReport.summary.reviewCount > 0 ? 'yellow' : 'green',
      value: String(smartPricingControlReport.summary.raiseNowCount),
    },
    {
      actionLabel: 'Margen',
      detail: `${productMarginHistoryReport.summary.marginDownCount} producto(s) bajaron margen; ${productMarginHistoryReport.summary.costUpCount} por costo arriba.`,
      id: 'owner-profit-margin-history',
      onPress: onOpenProducts,
      title: 'Historial de margen por producto',
      tone: productMarginHistoryReport.summary.marginDownCount > 0 ? 'yellow' : 'green',
      value: `${Math.round(productMarginHistoryReport.summary.averageMarginChange * 100)}%`,
    },
    {
      actionLabel: 'Pedidos',
      detail: `${riskyOrderDetectorReport.summary.paymentRiskCount} con pago, ${riskyOrderDetectorReport.summary.stockRiskCount} con stock y ${riskyOrderDetectorReport.summary.claimRiskCount} con reclamo previo.`,
      id: 'owner-profit-risky-orders',
      onPress: onOpenOrders,
      title: 'Detector de pedidos riesgosos',
      tone: riskyOrderDetectorReport.summary.highRiskCount > 0 ? 'red' : riskyOrderDetectorReport.summary.orderCount > 0 ? 'yellow' : 'green',
      value: String(riskyOrderDetectorReport.summary.highRiskCount),
    },
    {
      actionLabel: 'Reclamos',
      detail: `${recurringClaimsReport.summary.productPatternCount} producto(s), ${recurringClaimsReport.summary.customerPatternCount} cliente(s), ${recurringClaimsReport.summary.responsiblePatternCount} responsable(s).`,
      id: 'owner-profit-recurring-claims',
      onPress: onOpenOrders,
      title: 'Panel de reclamos recurrentes',
      tone: recurringClaimsReport.summary.patternCount >= 3 ? 'red' : recurringClaimsReport.summary.patternCount > 0 ? 'yellow' : 'green',
      value: String(recurringClaimsReport.summary.patternCount),
    },
    {
      actionLabel: 'Auditoria',
      detail: `${sensitiveChangeAuditReport.summary.priceStockCount} precio/stock, ${sensitiveChangeAuditReport.summary.paymentOrderCount} pago/pedido, ${sensitiveChangeAuditReport.summary.roleCount} rol.`,
      id: 'owner-profit-sensitive-audit',
      onPress: onOpenReports,
      title: 'Auditoria de cambios sensibles',
      tone: sensitiveChangeAuditReport.summary.highRiskCount > 0 ? 'red' : sensitiveChangeAuditReport.summary.sensitiveCount > 0 ? 'yellow' : 'green',
      value: String(sensitiveChangeAuditReport.summary.sensitiveCount),
    },
    {
      actionLabel: 'Descuentos',
      detail: `${formatCurrency(dangerousDiscountControlReport.summary.totalDiscount)} descontado, fuga estimada ${formatCurrency(dangerousDiscountControlReport.summary.estimatedMarginLeak)}.`,
      id: 'owner-profit-dangerous-discount',
      onPress: onOpenOrders,
      title: 'Control de descuentos peligrosos',
      tone: dangerousDiscountControlReport.summary.blockedCount > 0 ? 'red' : dangerousDiscountControlReport.summary.riskyOrderCount > 0 ? 'yellow' : 'green',
      value: String(dangerousDiscountControlReport.summary.riskyOrderCount),
    },
    {
      actionLabel: 'Clientes',
      detail: `${likelyReorderCustomerReport.summary.highPriorityCount} alta prioridad, valor futuro ${formatCurrency(likelyReorderCustomerReport.summary.futureValueAmount)}.`,
      id: 'owner-profit-reorder',
      onPress: onOpenCustomers,
      title: 'Recompra probable por cliente',
      tone: likelyReorderCustomerReport.summary.highPriorityCount > 0 ? 'yellow' : 'green',
      value: String(likelyReorderCustomerReport.summary.customerCount),
    },
    {
      actionLabel: 'Combos',
      detail: `${profitableComboSuggestionReport.summary.expiryComboCount} combo(s) ayudan con vencimiento o stock lento.`,
      id: 'owner-profit-combos',
      onPress: onOpenProducts,
      title: 'Sugeridor de combos rentables',
      tone: profitableComboSuggestionReport.summary.comboCount > 0 ? 'green' : 'yellow',
      value: String(profitableComboSuggestionReport.summary.comboCount),
    },
    {
      actionLabel: 'Proveedor',
      detail: `${supplierProductComparatorReport.summary.betterSupplierCount} producto(s) tienen mejor proveedor potencial; ahorro ${formatCurrency(supplierProductComparatorReport.summary.potentialSavings)}.`,
      id: 'owner-profit-supplier-product',
      onPress: onOpenPurchases,
      title: 'Comparador de proveedores por producto',
      tone: supplierProductComparatorReport.summary.riskSupplierCount > 0 ? 'red' : supplierProductComparatorReport.summary.betterSupplierCount > 0 ? 'yellow' : 'green',
      value: String(supplierProductComparatorReport.summary.betterSupplierCount),
    },
    {
      actionLabel: 'Caja',
      detail: `${decisionCashProjectionReport.summary.blockedCount} decision(es) dejarian la caja en rojo o bajo colchon.`,
      id: 'owner-profit-decision-cash',
      onPress: onOpenReports,
      title: 'Control de caja proyectada por decisiones',
      tone: decisionCashProjectionReport.summary.blockedCount > 0 ? 'red' : decisionCashProjectionReport.summary.reviewCount > 0 ? 'yellow' : 'green',
      value: formatCurrency(decisionCashProjectionReport.summary.minimumCashAfterDecisions),
    },
    {
      actionLabel: 'Dormidos',
      detail: `${formatCurrency(dormantProductsReport.summary.cashTiedAmount)} atrapado; ${dormantProductsReport.summary.liquidateCount} para liquidar.`,
      id: 'owner-profit-dormant',
      onPress: onOpenProducts,
      title: 'Panel de productos dormidos',
      tone: dormantProductsReport.summary.cashTiedAmount >= 150 ? 'red' : dormantProductsReport.summary.productCount > 0 ? 'yellow' : 'green',
      value: String(dormantProductsReport.summary.productCount),
    },
    {
      actionLabel: 'SLA',
      detail: `${operationalComplianceMonitorReport.summary.breachedCount} vencido(s), ${operationalComplianceMonitorReport.summary.dueSoonCount} por vencer.`,
      id: 'owner-profit-compliance',
      onPress: onOpenOrders,
      title: 'Monitor de cumplimiento operativo',
      tone: operationalComplianceMonitorReport.summary.breachedCount > 0 ? 'red' : operationalComplianceMonitorReport.summary.dueSoonCount > 0 ? 'yellow' : 'green',
      value: formatCurrency(operationalComplianceMonitorReport.summary.estimatedPenalty),
    },
    {
      actionLabel: 'Dependencia',
      detail: `${Math.round(dependencyRiskReport.summary.topCustomerShare * 100)}% cliente, ${Math.round(dependencyRiskReport.summary.topProductShare * 100)}% producto, ${Math.round(dependencyRiskReport.summary.topSupplierShare * 100)}% proveedor.`,
      id: 'owner-profit-dependency',
      onPress: onOpenReports,
      title: 'Alerta de dependencia peligrosa',
      tone: dependencyRiskReport.summary.riskCount > 0 ? 'yellow' : 'green',
      value: String(dependencyRiskReport.summary.riskCount),
    },
    {
      actionLabel: 'Semana',
      detail: ownerWeeklySummaryReport.headline,
      id: 'owner-profit-weekly',
      onPress: onOpenReports,
      title: 'Resumen semanal del dueno',
      tone: ownerWeeklySummaryReport.summary.riskyOrderCount > 0 || ownerWeeklySummaryReport.summary.lossAmount >= 100 ? 'red' : ownerWeeklySummaryReport.summary.decisionCount > 0 ? 'yellow' : 'green',
      value: formatCurrency(ownerWeeklySummaryReport.summary.netProfit),
    },
  ];

  return (
    <View style={styles.analyticsPanel} testID="admin-owner-profit-control-suite">
      <View style={styles.analyticsHeader}>
        <View>
          <Text style={styles.controlKicker}>Inteligencia avanzada del dueno</Text>
          <Text style={styles.controlTitle}>Perdidas, precios, reclamos, caja, clientes y proveedores</Text>
        </View>
        <TrendingUp color={rows.some((row) => row.tone === 'red') ? '#b42318' : '#0f766e'} size={22} strokeWidth={2.5} />
      </View>

      <AdminMetricGrid
        items={[
          { icon: <DollarSign color="#b42318" size={20} />, label: 'Fugas', value: formatCurrency(hiddenLossCenterReport.summary.totalAmount) },
          { icon: <TrendingUp color="#b45309" size={20} />, label: 'Subir', value: String(smartPricingControlReport.summary.raiseNowCount) },
          { icon: <Clock3 color="#b42318" size={20} />, label: 'Pedidos', value: String(riskyOrderDetectorReport.summary.highRiskCount) },
          { icon: <MessageCircle color="#7c3aed" size={20} />, label: 'Reclamos', value: String(recurringClaimsReport.summary.patternCount) },
          { icon: <Package color="#2563eb" size={20} />, label: 'Dormidos', value: String(dormantProductsReport.summary.productCount) },
          { icon: <Truck color="#0f766e" size={20} />, label: 'Prov.', value: String(supplierProductComparatorReport.summary.betterSupplierCount) },
        ]}
      />

      <View style={styles.diagnosticsList}>
        {rows.map((row) => (
          <View key={row.id} style={styles.reportLine}>
            <View style={styles.reportCopy}>
              <Text numberOfLines={1} style={styles.reportName}>{row.title}</Text>
              <Text style={styles.reportMeta}>{row.detail}</Text>
            </View>
            <View style={styles.reportAmounts}>
              <Text style={row.tone === 'red' ? styles.reportWarning : styles.reportRevenue}>{row.value}</Text>
              <Pressable style={styles.backupRecordButton} onPress={row.onPress}>
                <Text style={styles.backupRecordButtonText}>{row.actionLabel}</Text>
              </Pressable>
            </View>
          </View>
        ))}
      </View>
    </View>
  );
}

function DeliveryDashboardPanel({
  courierMembers,
  onOpenDeliveries,
  orderPreparationByOrderId,
  orderStatusHistoryByOrderId,
  orders,
}: {
  courierMembers: AdminTeamMember[];
  onOpenDeliveries: () => void;
  orderPreparationByOrderId: Record<string, OrderPreparationRecord>;
  orderStatusHistoryByOrderId: Record<string, AdminOrderStatusHistoryEvent[]>;
  orders: AdminOrder[];
}) {
  const routePlan = buildCourierRoutePlan({
    couriers: courierMembers,
    orders,
    statusHistoryByOrderId: orderStatusHistoryByOrderId,
  });
  const evidenceCount = Object.values(orderPreparationByOrderId).filter((preparation) => preparation.deliveryEvidenceUri).length;

  return (
    <View style={styles.analyticsPanel} testID="admin-delivery-command-panel">
      <View style={styles.analyticsHeader}>
        <View>
          <Text style={styles.controlKicker}>Panel de entregas</Text>
          <Text style={styles.controlTitle}>Rutas, efectivo y evidencia</Text>
        </View>
        <Truck color={routePlan.summary.pendingDispatch > 0 ? '#b45309' : '#0f766e'} size={22} strokeWidth={2.5} />
      </View>

      <AdminMetricGrid
        items={[
          { icon: <Truck color="#2563eb" size={20} />, label: 'Rutas', value: String(routePlan.summary.activeRouteCount) },
          { icon: <Clock3 color="#b45309" size={20} />, label: 'Pendientes', value: String(routePlan.summary.pendingDispatch) },
          { icon: <DollarSign color="#0f766e" size={20} />, label: 'Cobrar', value: formatCurrency(routePlan.summary.cashToCollect) },
          { icon: <BadgeCheck color="#0f766e" size={20} />, label: 'Evidencia', value: String(evidenceCount) },
        ]}
      />

      {routePlan.routes.length > 0 ? (
        <View style={styles.diagnosticsList}>
          {routePlan.routes.slice(0, 3).map((route, index) => (
            <View key={`delivery-route-${route.zoneId}`} style={styles.reportLine}>
              <View style={styles.reportCopy}>
                <Text style={styles.reportName}>Ruta {index + 1} · {route.zoneLabel}</Text>
                <Text style={styles.reportMeta}>
                  {route.orders.length} pedidos · efectivo {formatCurrency(route.totalCashToCollect)}
                </Text>
                <Text style={styles.reportMeta}>
                  {route.orders.slice(0, 3).map(({ order }) => `${order.id} ${order.customerName}`).join(' · ')}
                </Text>
              </View>
              <Pressable style={styles.backupRecordButton} onPress={onOpenDeliveries}>
                <Text style={styles.backupRecordButtonText}>Abrir</Text>
              </Pressable>
            </View>
          ))}
        </View>
      ) : (
        <Text style={styles.emptyInlineText}>No hay pedidos listos para ruta delivery.</Text>
      )}
    </View>
  );
}

function TodayActionCenterPanel({
  onOpenAction,
  report,
}: {
  onOpenAction: (action: TodayActionLine) => void;
  report: TodayActionCenterReport;
}) {
  const visibleActions = report.actions.slice(0, 8);

  return (
    <View style={styles.analyticsPanel} testID="admin-today-action-center">
      <View style={styles.analyticsHeader}>
        <View>
          <Text style={styles.controlKicker}>Que hago hoy</Text>
          <Text style={styles.controlTitle}>Alertas convertidas en acciones</Text>
        </View>
        <AlertTriangle color={report.summary.criticalCount > 0 ? '#b42318' : '#0f766e'} size={22} strokeWidth={2.5} />
      </View>

      <AdminMetricGrid
        items={[
          { icon: <AlertTriangle color="#b42318" size={20} />, label: 'Criticas', value: String(report.summary.criticalCount) },
          { icon: <Clock3 color="#b45309" size={20} />, label: 'Altas', value: String(report.summary.highCount) },
          { icon: <CreditCard color="#2563eb" size={20} />, label: 'Pagos', value: String(report.summary.paymentActionCount) },
          { icon: <Package color="#b42318" size={20} />, label: 'Stock/lotes', value: String(report.summary.stockActionCount + report.summary.expiryActionCount) },
          { icon: <PackagePlus color="#0f766e" size={20} />, label: 'Compras', value: String(report.summary.purchaseActionCount) },
          { icon: <DollarSign color="#7c3aed" size={20} />, label: 'Impacto', value: formatCurrency(report.summary.estimatedCashImpact) },
        ]}
      />

      {visibleActions.length > 0 ? (
        <View style={styles.diagnosticsList}>
          {visibleActions.map((action) => (
            <View key={action.id} style={styles.reportLine}>
              <View style={styles.reportCopy}>
                <Text numberOfLines={1} style={styles.reportName}>{action.title}</Text>
                <Text style={styles.reportMeta}>{action.detail}</Text>
                <Text style={styles.reportMeta}>
                  prioridad {action.priority} · {action.actionLabel}
                </Text>
              </View>
              <View style={styles.reportAmounts}>
                {getTodayActionIcon(action.domain)}
                <Pressable style={styles.backupRecordButton} onPress={() => onOpenAction(action)}>
                  <Text style={styles.backupRecordButtonText}>Abrir</Text>
                </Pressable>
              </View>
            </View>
          ))}
        </View>
      ) : (
        <Text style={styles.emptyInlineText}>Sin acciones criticas para hoy.</Text>
      )}
    </View>
  );
}

function OperationsCommandCenterPanel({
  center,
  onOpenOrders,
  onOpenProducts,
  onRetrySync,
}: {
  center: OperationsCommandCenter;
  onOpenOrders: () => void;
  onOpenProducts: () => void;
  onRetrySync: () => void;
}) {
  const toneColor = center.overallTone === 'red' ? '#b42318' : center.overallTone === 'yellow' ? '#b45309' : '#0f766e';

  return (
    <View style={styles.analyticsPanel}>
      <View style={styles.analyticsHeader}>
        <View>
          <Text style={styles.controlKicker}>Torre de control</Text>
          <Text style={styles.controlTitle}>Operacion en tiempo real</Text>
        </View>
        <AlertTriangle color={toneColor} size={22} strokeWidth={2.5} />
      </View>
      <AdminMetricGrid
        items={[
          { icon: <Clock3 color="#b45309" size={20} />, label: 'Atrasados', value: String(center.summary.delayedOrderCount) },
          { icon: <CreditCard color="#2563eb" size={20} />, label: 'Pagos', value: String(center.summary.pendingPaymentCount) },
          { icon: <Package color="#b42318" size={20} />, label: 'Criticos', value: String(center.summary.criticalStockCount) },
          { icon: <Truck color="#0f766e" size={20} />, label: 'Reparto', value: String(center.summary.activeCourierCount) },
          { icon: <DollarSign color="#b45309" size={20} />, label: 'Caja dif.', value: formatCurrency(center.summary.cashDifference) },
          { icon: <AlertTriangle color="#b42318" size={20} />, label: 'Sync', value: String(center.summary.syncIssueCount) },
        ]}
      />

      <View style={styles.diagnosticsList}>
        {center.signals.slice(0, 6).map((signal) => (
          <View key={signal.id} style={styles.reportLine}>
            <View style={styles.reportCopy}>
              <Text numberOfLines={1} style={styles.reportName}>{signal.title}</Text>
              <Text style={styles.reportMeta}>{signal.detail}</Text>
              <Text style={styles.reportMeta}>{signal.meta}</Text>
            </View>
            <Pressable
              style={styles.backupRecordButton}
              onPress={
                signal.kind === 'critical_stock'
                  ? onOpenProducts
                  : signal.kind === 'sync_errors'
                    ? onRetrySync
                    : onOpenOrders
              }
            >
              <Text style={styles.backupRecordButtonText}>{signal.actionLabel}</Text>
            </Pressable>
          </View>
        ))}
      </View>

      {center.storeAlerts.length > 0 ? (
        <View style={styles.alertRunbook}>
          {center.storeAlerts.slice(0, 4).map((alert) => (
            <Text key={`store-alert-${alert.storeId}`} style={styles.alertRunbookStep}>
              {alert.storeId}: {alert.openIssues} alerta(s), {alert.delayedOrders} pedido(s), {alert.paymentIssues} pago(s), {alert.stockIssues} stock.
            </Text>
          ))}
        </View>
      ) : (
        <Text style={styles.emptyInlineText}>Sin alertas abiertas por sucursal.</Text>
      )}
    </View>
  );
}

function OperationalTasksPanel({
  onOpenTask,
  report,
}: {
  onOpenTask: (task: OperationalTaskLine) => void;
  report: OperationalTasksReport;
}) {
  const topResponsible = report.responsibleSummary[0];
  const statusLabel: Record<OperationalTaskLine['status'], string> = {
    blocked: 'bloqueada',
    in_progress: 'en proceso',
    open: 'pendiente',
    ready_to_close: 'lista para cierre',
  };

  return (
    <View style={styles.analyticsPanel} testID="admin-operational-tasks-center">
      <View style={styles.analyticsHeader}>
        <View>
          <Text style={styles.controlKicker}>Alertas con responsable</Text>
          <Text style={styles.controlTitle}>Responsables, evidencia y cierre</Text>
        </View>
        <BadgeCheck color={report.summary.criticalCount > 0 ? '#b42318' : '#0f766e'} size={22} strokeWidth={2.5} />
      </View>

      <AdminMetricGrid
        items={[
          { icon: <AlertTriangle color="#b42318" size={20} />, label: 'Criticas', value: String(report.summary.criticalCount) },
          { icon: <Clock3 color="#b45309" size={20} />, label: 'Abiertas', value: String(report.summary.openCount) },
          { icon: <BadgeCheck color="#0f766e" size={20} />, label: 'Asignadas', value: String(report.summary.assignedCount) },
          { icon: <AlertTriangle color="#64748b" size={20} />, label: 'Sin resp.', value: String(report.summary.unassignedCount) },
          { icon: <Package color="#2563eb" size={20} />, label: 'Evidencia', value: String(report.summary.evidenceRequiredCount) },
          { icon: <Truck color="#0f172a" size={20} />, label: 'Top resp.', value: topResponsible?.email.split('@')[0] ?? 'N/D' },
        ]}
      />

      {report.tasks.length > 0 ? (
        <View style={styles.diagnosticsList}>
          {report.tasks.slice(0, 7).map((task) => (
            <View key={task.id} style={styles.reportLine}>
              <View style={styles.reportCopy}>
                <Text numberOfLines={1} style={styles.reportName}>{task.title} · {task.sourceId}</Text>
                <Text style={styles.reportMeta}>
                  {task.domain} · {statusLabel[task.status]} · {task.assignedTo ?? 'Sin responsable'} · vence {new Date(task.dueAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                </Text>
                <Text style={styles.reportMeta}>{task.detail}</Text>
                <Text style={styles.reportMeta}>{task.closeChecklist[0] ?? 'Cerrar con nota y evidencia'}</Text>
              </View>
              <Pressable style={styles.backupRecordButton} onPress={() => onOpenTask(task)}>
                <Text style={styles.backupRecordButtonText}>{task.actionLabel}</Text>
              </Pressable>
            </View>
          ))}
        </View>
      ) : (
        <Text style={styles.emptyInlineText}>No hay tareas operativas pendientes.</Text>
      )}
    </View>
  );
}

function OperationalAnomalyPanel({
  report,
}: {
  report: OperationalAnomalyReport;
}) {
  const severityColor = report.summary.criticalCount > 0 ? '#b42318' : report.summary.highCount > 0 ? '#b45309' : '#0f766e';

  return (
    <View style={styles.analyticsPanel} testID="admin-operational-anomaly-engine">
      <View style={styles.analyticsHeader}>
        <View>
          <Text style={styles.controlKicker}>Antifraude operativo</Text>
          <Text style={styles.controlTitle}>Anomalias, riesgo y accion</Text>
        </View>
        <AlertTriangle color={severityColor} size={22} strokeWidth={2.5} />
      </View>

      <AdminMetricGrid
        items={[
          { icon: <AlertTriangle color={severityColor} size={20} />, label: 'Riesgo', value: String(report.summary.riskScore) },
          { icon: <AlertTriangle color="#b42318" size={20} />, label: 'Criticas', value: String(report.summary.criticalCount) },
          { icon: <Package color="#2563eb" size={20} />, label: 'Stock', value: String(report.summary.stockAnomalyCount) },
          { icon: <CreditCard color="#7c3aed" size={20} />, label: 'Pagos', value: String(report.summary.paymentAnomalyCount) },
          { icon: <DollarSign color="#b45309" size={20} />, label: 'Caja', value: String(report.summary.cashAnomalyCount) },
          { icon: <TrendingUp color="#0f172a" size={20} />, label: 'Proveedor', value: String(report.summary.supplierAnomalyCount) },
        ]}
      />

      {report.lines.length > 0 ? (
        <View style={styles.diagnosticsList}>
          {report.lines.slice(0, 7).map((line) => (
            <View key={line.id} style={styles.reportLine}>
              <View style={styles.reportCopy}>
                <Text numberOfLines={1} style={styles.reportName}>{line.title}</Text>
                <Text style={styles.reportMeta}>
                  {line.area} · {line.entityLabel} · impacto {line.scoreImpact}
                </Text>
                <Text style={styles.reportMeta}>{line.detail}</Text>
                <Text style={styles.reportMeta}>{line.recommendation}</Text>
              </View>
              <Text style={line.severity === 'critical' || line.severity === 'high' ? styles.reportWarning : styles.reportProfit}>
                {line.severity}
              </Text>
            </View>
          ))}
        </View>
      ) : (
        <Text style={styles.emptyInlineText}>Sin patrones raros en stock, caja, pagos, roles o compras.</Text>
      )}
    </View>
  );
}

function ActionCompliancePanel({
  report,
}: {
  report: ActionComplianceReport;
}) {
  return (
    <View style={styles.analyticsPanel} testID="admin-action-compliance-engine">
      <View style={styles.analyticsHeader}>
        <View>
          <Text style={styles.controlKicker}>Cumplimiento por accion</Text>
          <Text style={styles.controlTitle}>Permisos, auditoria y RPC</Text>
        </View>
        <BadgeCheck color={report.summary.blockedCount > 0 ? '#b42318' : '#0f766e'} size={22} strokeWidth={2.5} />
      </View>

      <AdminMetricGrid
        items={[
          { icon: <BadgeCheck color="#0f766e" size={20} />, label: 'OK', value: String(report.summary.compliantCount) },
          { icon: <AlertTriangle color="#b42318" size={20} />, label: 'Bloq.', value: String(report.summary.blockedCount) },
          { icon: <Clock3 color="#b45309" size={20} />, label: 'Revision', value: String(report.summary.needsReviewCount) },
          { icon: <WifiOff color="#7c3aed" size={20} />, label: 'Local', value: String(report.summary.localExecutionCount) },
          { icon: <AlertTriangle color="#b42318" size={20} />, label: 'Aprob.', value: String(report.summary.missingApprovalCount) },
          { icon: <ClipboardList color="#64748b" size={20} />, label: 'Motivo', value: String(report.summary.missingReasonCount) },
        ]}
      />

      <View style={styles.diagnosticsList}>
        {report.lines.slice(0, 8).map((line) => (
          <View key={line.id} style={styles.reportLine}>
            <View style={styles.reportCopy}>
              <Text numberOfLines={1} style={styles.reportName}>{line.label}</Text>
              <Text style={styles.reportMeta}>
                rol {line.roleCompliant ? 'ok' : 'bloqueado'} · sucursal {line.storeCompliant ? 'ok' : 'bloqueada'} · permiso {line.permissionLabel}
              </Text>
              <Text style={styles.reportMeta}>
                auditoria {line.auditGenerated ? 'si' : 'no'} · motivo {line.reasonWritten ? 'si' : 'no'} · RPC {line.rpcCompliant ? 'ok' : 'local'}
              </Text>
              <Text style={styles.reportMeta}>{line.recommendation}</Text>
            </View>
            <Text style={line.risk === 'high' ? styles.reportWarning : styles.reportProfit}>
              {line.status}
            </Text>
          </View>
        ))}
      </View>
    </View>
  );
}

function OperationalEventLedgerPanel({
  report,
}: {
  report: OperationalEventLedgerReport;
}) {
  const recentEvents = report.events.slice(-7).reverse();

  return (
    <View style={styles.analyticsPanel} testID="admin-operational-event-ledger">
      <View style={styles.analyticsHeader}>
        <View>
          <Text style={styles.controlKicker}>Libro versionado</Text>
          <Text style={styles.controlTitle}>Eventos operativos versionados</Text>
        </View>
        <ClipboardList color={report.summary.brokenCount > 0 ? '#b42318' : '#0f766e'} size={22} strokeWidth={2.5} />
      </View>

      <AdminMetricGrid
        items={[
          { icon: <ClipboardList color="#2563eb" size={20} />, label: 'Eventos', value: String(report.summary.eventCount) },
          { icon: <BadgeCheck color="#0f766e" size={20} />, label: 'Version', value: String(report.summary.latestVersion) },
          { icon: <AlertTriangle color="#b42318" size={20} />, label: 'Rotos', value: String(report.summary.brokenCount) },
          { icon: <Clock3 color="#b45309" size={20} />, label: 'Alertas', value: String(report.summary.warningCount) },
          { icon: <CreditCard color="#7c3aed" size={20} />, label: 'Pagos', value: String(report.summary.paymentValidatedCount) },
          { icon: <Package color="#0f172a" size={20} />, label: 'Stock', value: String(report.summary.stockDeductedCount) },
        ]}
      />

      {report.inconsistencies.length > 0 ? (
        <View style={styles.alertRunbook}>
          {report.inconsistencies.slice(0, 4).map((issue) => (
            <Text key={`ledger-issue-${issue.eventId}`} style={styles.alertRunbookStep}>
              {issue.kind.replace(/_/g, ' ')}: {issue.detail}
            </Text>
          ))}
        </View>
      ) : null}

      {recentEvents.length > 0 ? (
        <View style={styles.diagnosticsList}>
          {recentEvents.map((event) => (
            <View key={event.id} style={styles.reportLine}>
              <View style={styles.reportCopy}>
                <Text numberOfLines={1} style={styles.reportName}>v{event.version} · {event.title}</Text>
                <Text style={styles.reportMeta}>
                  {event.kind.replace(/_/g, ' ')} · {event.source} · {event.actor}
                </Text>
                <Text style={styles.reportMeta}>{event.detail}</Text>
              </View>
              <Text style={event.consistencyStatus === 'broken' ? styles.reportWarning : styles.reportProfit}>
                {event.consistencyStatus}
              </Text>
            </View>
          ))}
        </View>
      ) : (
        <Text style={styles.emptyInlineText}>El libro se llenara cuando existan pedidos, pagos, stock, caja o reclamos.</Text>
      )}
    </View>
  );
}

function PostMortemPanel({
  report,
}: {
  report: PostMortemReport;
}) {
  return (
    <View style={styles.analyticsPanel} testID="admin-postmortem-center">
      <View style={styles.analyticsHeader}>
        <View>
          <Text style={styles.controlKicker}>Post-mortem operativo</Text>
          <Text style={styles.controlTitle}>Causa raiz y seguimiento</Text>
        </View>
        <ClipboardList color={report.summary.criticalCount > 0 ? '#b42318' : '#0f172a'} size={22} strokeWidth={2.5} />
      </View>

      <AdminMetricGrid
        items={[
          { icon: <AlertTriangle color="#b42318" size={20} />, label: 'Criticos', value: String(report.summary.criticalCount) },
          { icon: <Clock3 color="#b45309" size={20} />, label: 'Abiertos', value: String(report.summary.openCount) },
          { icon: <BadgeCheck color="#0f766e" size={20} />, label: 'Follow-up', value: String(report.summary.followUpCount) },
          { icon: <DollarSign color="#b45309" size={20} />, label: 'Caja', value: String(report.summary.cashImpactCount) },
          { icon: <Package color="#2563eb" size={20} />, label: 'Stock', value: String(report.summary.stockImpactCount) },
          { icon: <CreditCard color="#7c3aed" size={20} />, label: 'Pagos', value: String(report.summary.paymentImpactCount) },
        ]}
      />

      {report.cases.length > 0 ? (
        <View style={styles.diagnosticsList}>
          {report.cases.slice(0, 7).map((caseLine) => (
            <View key={caseLine.id} style={styles.reportLine}>
              <View style={styles.reportCopy}>
                <Text numberOfLines={1} style={styles.reportName}>{caseLine.title}</Text>
                <Text style={styles.reportMeta}>
                  {caseLine.trigger} · {caseLine.actionOwner} · evidencia {caseLine.evidenceCount}
                </Text>
                <Text style={styles.reportMeta}>{caseLine.rootCauseHypothesis}</Text>
                <Text style={styles.reportMeta}>{caseLine.preventiveAction}</Text>
              </View>
              <Text style={caseLine.severity === 'critical' ? styles.reportWarning : styles.reportProfit}>
                {caseLine.status}
              </Text>
            </View>
          ))}
        </View>
      ) : (
        <Text style={styles.emptyInlineText}>Sin incidentes fuertes pendientes de post-mortem.</Text>
      )}
    </View>
  );
}

function RoleOperationsAppPanel({
  report,
}: {
  report: RoleOperationsReport;
}) {
  const topTasks = report.tasks.slice(0, 8);

  return (
    <View style={styles.analyticsPanel} testID="admin-role-operations-app">
      <View style={styles.analyticsHeader}>
        <View>
          <Text style={styles.controlKicker}>App operativa por rol</Text>
          <Text style={styles.controlTitle}>Preparador y repartidor</Text>
        </View>
        <Truck color={report.summary.criticalCount > 0 ? '#b42318' : '#0f172a'} size={22} strokeWidth={2.5} />
      </View>

      <AdminMetricGrid
        items={[
          { icon: <Package color="#2563eb" size={20} />, label: 'Prep.', value: String(report.summary.preparationTaskCount) },
          { icon: <Truck color="#0f766e" size={20} />, label: 'Reparto', value: String(report.summary.courierTaskCount) },
          { icon: <AlertTriangle color="#b42318" size={20} />, label: 'Urgentes', value: String(report.summary.criticalCount) },
          { icon: <BadgeCheck color="#7c3aed" size={20} />, label: 'Scan', value: String(report.summary.scanRequiredCount) },
          { icon: <WifiOff color="#b45309" size={20} />, label: 'Offline', value: String(report.summary.offlineQueueCount) },
          { icon: <DollarSign color="#0f172a" size={20} />, label: 'Cobrar', value: formatCurrency(report.summary.cashToCollect) },
        ]}
      />

      {topTasks.length > 0 ? (
        <View style={styles.diagnosticsList}>
          {topTasks.map((task) => (
            <View key={task.id} style={styles.reportLine}>
              <View style={styles.reportCopy}>
                <Text numberOfLines={1} style={styles.reportName}>{task.title}</Text>
                <Text style={styles.reportMeta}>
                  {task.role} · {task.assignedTo} · vence {task.minutesToDue} min · {task.actionLabel}
                </Text>
                <Text style={styles.reportMeta}>
                  {task.detail}{task.routeHint ? ` · ruta ${task.routeHint}` : ''}
                </Text>
                <Text style={styles.reportMeta}>
                  evidencia {task.evidenceRequired ? 'pendiente' : 'ok'} · scan {task.scanRequired ? 'pendiente' : 'ok'} · incidencias {task.incidentCount}
                </Text>
              </View>
              <Text style={task.priority === 'high' ? styles.reportWarning : styles.reportProfit}>
                {task.priority}
              </Text>
            </View>
          ))}
        </View>
      ) : (
        <Text style={styles.emptyInlineText}>Sin tareas abiertas para preparacion o reparto.</Text>
      )}
    </View>
  );
}

function OperationalSlaPanel({
  onOpenLine,
  report,
}: {
  onOpenLine: (line: OperationalSlaLine) => void;
  report: OperationalSlaReport;
}) {
  return (
    <View style={styles.analyticsPanel} testID="admin-operational-sla-center">
      <View style={styles.analyticsHeader}>
        <View>
          <Text style={styles.controlKicker}>SLA operativo</Text>
          <Text style={styles.controlTitle}>Semaforos por flujo y responsable</Text>
        </View>
        <Clock3 color={report.summary.breachedCount > 0 ? '#b42318' : '#0f766e'} size={22} strokeWidth={2.5} />
      </View>

      <AdminMetricGrid
        items={[
          { icon: <AlertTriangle color="#b42318" size={20} />, label: 'Vencidos', value: String(report.summary.breachedCount) },
          { icon: <Clock3 color="#b45309" size={20} />, label: 'Por vencer', value: String(report.summary.dueSoonCount) },
          { icon: <BadgeCheck color="#0f766e" size={20} />, label: 'Sanos', value: String(report.summary.healthyCount) },
          { icon: <LayoutDashboard color="#2563eb" size={20} />, label: 'Flujos', value: String(report.summary.flowCount) },
          { icon: <DollarSign color="#b42318" size={20} />, label: 'Penalidad', value: formatCurrency(report.summary.estimatedPenalty) },
          { icon: <Truck color="#0f172a" size={20} />, label: 'Peor flujo', value: report.summary.worstFlow?.replace(/_/g, ' ') ?? 'N/D' },
        ]}
      />

      {report.lines.length > 0 ? (
        <View style={styles.diagnosticsList}>
          {report.lines.slice(0, 7).map((line) => (
            <View key={`${line.flow}-${line.entityId}`} style={styles.reportLine}>
              <View style={styles.reportCopy}>
                <Text numberOfLines={1} style={styles.reportName}>{line.label}</Text>
                <Text style={styles.reportMeta}>
                  {line.flow.replace(/_/g, ' ')} · {line.responsibleLabel} · {line.elapsedMinutes}/{line.targetMinutes} min
                </Text>
                <Text style={styles.reportMeta}>{line.recommendedAction}</Text>
              </View>
              <Pressable style={styles.backupRecordButton} onPress={() => onOpenLine(line)}>
                <Text style={styles.backupRecordButtonText}>
                  {line.status === 'breached' ? 'Vencido' : line.status === 'due_soon' ? 'Atender' : 'Ver'}
                </Text>
              </Pressable>
            </View>
          ))}
        </View>
      ) : (
        <Text style={styles.emptyInlineText}>No hay SLA operativos en riesgo.</Text>
      )}
    </View>
  );
}

function StaffPlanningPanel({ report }: { report: StaffPlanningReport }) {
  return (
    <View style={styles.analyticsPanel} testID="admin-staff-planning-demand">
      <View style={styles.analyticsHeader}>
        <View>
          <Text style={styles.controlKicker}>Dotacion sugerida</Text>
          <Text style={styles.controlTitle}>Personal por demanda y franja</Text>
        </View>
        <BarChart3 color={report.summary.yellowOrRedSlots > 0 ? '#b45309' : '#0f766e'} size={22} strokeWidth={2.5} />
      </View>

      <AdminMetricGrid
        items={[
          { icon: <ShoppingBag color="#2563eb" size={20} />, label: 'Pico pedidos', value: String(report.summary.peakExpectedOrders) },
          { icon: <BadgeCheck color="#0f766e" size={20} />, label: 'Pico equipo', value: String(report.summary.peakStaffCount) },
          { icon: <Clock3 color="#0f172a" size={20} />, label: 'Franja pico', value: report.summary.peakTimeRange ?? 'N/D' },
          { icon: <DollarSign color="#2563eb" size={20} />, label: 'Caja h', value: String(report.summary.totalCashierHours) },
          { icon: <Package color="#b45309" size={20} />, label: 'Prep h', value: String(report.summary.totalPreparerHours) },
          { icon: <Truck color="#0f766e" size={20} />, label: 'Reparto h', value: String(report.summary.totalCourierHours) },
        ]}
      />

      <View style={styles.diagnosticsList}>
        {report.slots.map((slot) => (
          <View key={slot.id} style={styles.reportLine}>
            <View style={styles.reportCopy}>
              <Text style={styles.reportName}>{slot.timeRange}</Text>
              <Text style={styles.reportMeta}>
                {slot.expectedOrders} pedidos · caja {slot.cashierCount} · prep {slot.preparerCount} · reparto {slot.courierCount} · soporte {slot.supportCount}
              </Text>
              <Text style={styles.reportMeta}>{slot.rationale}</Text>
            </View>
            <Text style={slot.risk === 'red' ? styles.reportWarning : styles.reportRevenue}>{slot.risk}</Text>
          </View>
        ))}
      </View>
    </View>
  );
}

function LossShrinkagePanel({ report }: { report: LossShrinkageReport }) {
  return (
    <View style={styles.analyticsPanel} testID="admin-loss-shrinkage-engine">
      <View style={styles.analyticsHeader}>
        <View>
          <Text style={styles.controlKicker}>Perdidas y mermas</Text>
          <Text style={styles.controlTitle}>Costo, causa raiz y prevencion</Text>
        </View>
        <AlertTriangle color={report.summary.totalLossAmount > 0 ? '#b42318' : '#0f766e'} size={22} strokeWidth={2.5} />
      </View>

      <AdminMetricGrid
        items={[
          { icon: <DollarSign color="#b42318" size={20} />, label: 'Total', value: formatCurrency(report.summary.totalLossAmount) },
          { icon: <Package color="#b45309" size={20} />, label: 'Stock', value: formatCurrency(report.summary.stockLossAmount) },
          { icon: <CreditCard color="#2563eb" size={20} />, label: 'Caja', value: formatCurrency(report.summary.cashLossAmount) },
          { icon: <ShoppingBag color="#b45309" size={20} />, label: 'Descuento', value: formatCurrency(report.summary.discountLossAmount) },
          { icon: <Truck color="#0f766e" size={20} />, label: 'Operacion', value: formatCurrency(report.summary.operationalLossAmount) },
          { icon: <AlertTriangle color="#0f172a" size={20} />, label: 'Tipos', value: String(report.summary.lossTypeCount) },
        ]}
      />

      {report.lines.length > 0 ? (
        <View style={styles.diagnosticsList}>
          {report.lines.slice(0, 7).map((line) => (
            <View key={line.id} style={styles.reportLine}>
              <View style={styles.reportCopy}>
                <Text numberOfLines={1} style={styles.reportName}>{line.title}</Text>
                <Text style={styles.reportMeta}>
                  {line.lossType.replace(/_/g, ' ')} · {line.responsible} · {line.rootCause}
                </Text>
                <Text style={styles.reportMeta}>{line.action}</Text>
              </View>
              <Text style={styles.reportWarning}>{formatCurrency(line.amount)}</Text>
            </View>
          ))}
        </View>
      ) : (
        <Text style={styles.emptyInlineText}>No hay perdidas o mermas detectadas.</Text>
      )}

      {report.summary.topRootCause ? (
        <View style={styles.alertRunbook}>
          <Text style={styles.alertRunbookStep}>Causa raiz dominante: {report.summary.topRootCause}</Text>
        </View>
      ) : null}
    </View>
  );
}

function OwnerDecisionBookPanel({ report }: { report: OwnerDecisionBookReport }) {
  return (
    <View style={styles.analyticsPanel} testID="admin-owner-decision-book">
      <View style={styles.analyticsHeader}>
        <View>
          <Text style={styles.controlKicker}>Bitacora de decisiones del dueno</Text>
          <Text style={styles.controlTitle}>Decisiones, impacto y resultado</Text>
        </View>
        <BadgeCheck color={report.summary.riskDecisionCount > 0 ? '#b45309' : '#0f766e'} size={22} strokeWidth={2.5} />
      </View>

      <AdminMetricGrid
        items={[
          { icon: <BadgeCheck color="#0f766e" size={20} />, label: 'Decisiones', value: String(report.summary.decisionCount) },
          { icon: <Clock3 color="#b45309" size={20} />, label: 'Pendientes', value: String(report.summary.pendingCount) },
          { icon: <AlertTriangle color="#b42318" size={20} />, label: 'Seguimiento', value: String(report.summary.watchingCount) },
          { icon: <DollarSign color="#2563eb" size={20} />, label: 'Impacto', value: formatCurrency(report.summary.financialImpact) },
          { icon: <ShoppingBag color="#0f766e" size={20} />, label: 'Promos', value: String(report.summary.promotionDecisionCount) },
          { icon: <BadgeCheck color="#0f172a" size={20} />, label: 'Riesgo', value: String(report.summary.riskDecisionCount) },
        ]}
      />

      {report.decisions.length > 0 ? (
        <View style={styles.diagnosticsList}>
          {report.decisions.slice(0, 7).map((decision) => (
            <View key={decision.id} style={styles.reportLine}>
              <View style={styles.reportCopy}>
                <Text numberOfLines={1} style={styles.reportName}>{decision.title}</Text>
                <Text style={styles.reportMeta}>
                  {decision.decisionType.replace(/_/g, ' ')} · {decision.responsible} · {decision.outcomeStatus}
                </Text>
                <Text style={styles.reportMeta}>{decision.expectedImpact}</Text>
                <Text style={styles.reportMeta}>{decision.reason}</Text>
              </View>
              <Text style={decision.outcomeStatus === 'watching' ? styles.reportWarning : styles.reportRevenue}>
                {formatCurrency(decision.financialImpact)}
              </Text>
            </View>
          ))}
        </View>
      ) : (
        <Text style={styles.emptyInlineText}>Las decisiones criticas apareceran cuando haya auditoria, compras o cierres sensibles.</Text>
      )}
    </View>
  );
}

function StoreRiskMapPanel({ report }: { report: StoreRiskMapReport }) {
  return (
    <View style={styles.analyticsPanel} testID="admin-store-risk-map">
      <View style={styles.analyticsHeader}>
        <View>
          <Text style={styles.controlKicker}>Mapa de riesgo</Text>
          <Text style={styles.controlTitle}>Score operativo por sucursal</Text>
        </View>
        <AlertTriangle color={report.summary.highRiskStoreCount > 0 ? '#b42318' : '#0f766e'} size={22} strokeWidth={2.5} />
      </View>

      <AdminMetricGrid
        items={[
          { icon: <LayoutDashboard color="#2563eb" size={20} />, label: 'Sucursales', value: String(report.summary.storeCount) },
          { icon: <AlertTriangle color="#b42318" size={20} />, label: 'Rojo', value: String(report.summary.highRiskStoreCount) },
          { icon: <Clock3 color="#b45309" size={20} />, label: 'Amarillo', value: String(report.summary.yellowRiskStoreCount) },
          { icon: <BarChart3 color="#0f172a" size={20} />, label: 'Riesgo prom.', value: String(report.summary.averageRiskScore) },
          { icon: <Package color="#b45309" size={20} />, label: 'Issues', value: String(report.summary.totalOpenIssues) },
          { icon: <BadgeCheck color="#0f766e" size={20} />, label: 'Mirar', value: report.summary.topRiskStoreId ?? 'N/D' },
        ]}
      />

      {report.stores.length > 0 ? (
        <View style={styles.diagnosticsList}>
          {report.stores.slice(0, 6).map((store) => (
            <View key={`store-risk-${store.storeId}`} style={styles.reportLine}>
              <View style={styles.reportCopy}>
                <Text numberOfLines={1} style={styles.reportName}>{store.storeId} · score {store.riskScore}</Text>
                <Text style={styles.reportMeta}>
                  stock {store.stockRiskCount} · pagos {store.paymentIssueCount} · pedidos {store.delayedOrderCount} · caja {formatCurrency(store.cashDifference)}
                </Text>
                <Text style={styles.reportMeta}>
                  prov {store.supplierIssueCount} · reclamos {store.claimCount} · sync {store.syncIssueCount} · permisos {store.permissionIssueCount}
                </Text>
              </View>
              <Text style={store.tone === 'red' ? styles.reportWarning : styles.reportRevenue}>{store.topRisk}</Text>
            </View>
          ))}
        </View>
      ) : (
        <Text style={styles.emptyInlineText}>No hay sucursales con datos operativos todavia.</Text>
      )}
    </View>
  );
}

function MultiStoreOperationsPanel({
  onOpenProduct,
  report,
}: {
  onOpenProduct: (productName: string) => void;
  report: MultiStoreOperationsReport;
}) {
  return (
    <View style={styles.analyticsPanel} testID="admin-multi-store-operations">
      <View style={styles.analyticsHeader}>
        <View>
          <Text style={styles.controlKicker}>Multi-sucursal</Text>
          <Text style={styles.controlTitle}>Stock, caja, permisos y transferencias</Text>
        </View>
        <Package color={report.summary.transferSuggestionCount > 0 ? '#b45309' : '#0f766e'} size={22} strokeWidth={2.5} />
      </View>

      <AdminMetricGrid
        items={[
          { icon: <LayoutDashboard color="#2563eb" size={20} />, label: 'Sucursales', value: String(report.summary.storeCount) },
          { icon: <ShoppingBag color="#0f766e" size={20} />, label: 'Pedidos', value: String(report.summary.activeOrderCount) },
          { icon: <Package color="#b42318" size={20} />, label: 'Stock riesgo', value: String(report.summary.stockAtRiskCount) },
          { icon: <Truck color="#b45309" size={20} />, label: 'Transferir', value: String(report.summary.transferSuggestionCount) },
          { icon: <DollarSign color={Math.abs(report.summary.cashDifference) > 0 ? '#b42318' : '#0f766e'} size={20} />, label: 'Caja dif.', value: formatCurrency(report.summary.cashDifference) },
          { icon: <BadgeCheck color="#2563eb" size={20} />, label: 'Usuarios', value: String(report.summary.userCount) },
        ]}
      />

      {report.transferSuggestions.length > 0 ? (
        <View style={styles.diagnosticsList}>
          {report.transferSuggestions.slice(0, 4).map((suggestion) => (
            <View key={suggestion.id} style={styles.reportLine}>
              <View style={styles.reportCopy}>
                <Text numberOfLines={1} style={styles.reportName}>{suggestion.productName}</Text>
                <Text style={styles.reportMeta}>
                  {suggestion.fromStoreId} {'->'} {suggestion.toStoreId} · transferir {suggestion.quantity}
                </Text>
                <Text style={styles.reportMeta}>{suggestion.reason}</Text>
              </View>
              <Pressable style={styles.backupRecordButton} onPress={() => onOpenProduct(suggestion.productName)}>
                <Text style={styles.backupRecordButtonText}>Ver stock</Text>
              </Pressable>
            </View>
          ))}
        </View>
      ) : (
        <Text style={styles.emptyInlineText}>Sin transferencias sugeridas entre sucursales.</Text>
      )}

      {report.stores.length > 0 ? (
        <View style={styles.alertRunbook}>
          {report.stores.slice(0, 4).map((store) => (
            <Text key={`store-ops-${store.storeId}`} style={styles.alertRunbookStep}>
              {store.storeId}: {store.activeOrderCount} activos, {store.productCount} productos, {store.stockAtRiskCount} stock riesgo, caja dif. {formatCurrency(store.cashDifference)}, {store.permissionSummary}.
            </Text>
          ))}
        </View>
      ) : null}
    </View>
  );
}

const formatOfflineWait = (waitMs: number) => {
  if (waitMs <= 0) {
    return 'listo';
  }

  const minutes = Math.ceil(waitMs / 60000);

  return `${minutes} min`;
};

function OfflineFirstPanel({
  onRetrySync,
  report,
}: {
  onRetrySync: () => void;
  report: OfflineFirstReport;
}) {
  const healthColor =
    report.healthTone === 'red'
      ? '#b42318'
      : report.healthTone === 'yellow'
        ? '#b45309'
        : report.healthTone === 'green'
          ? '#0f766e'
          : '#64748b';

  return (
    <View style={styles.analyticsPanel}>
      <View style={styles.analyticsHeader}>
        <View>
          <Text style={styles.controlKicker}>Offline-first</Text>
          <Text style={styles.controlTitle}>Cola, conflictos y reintentos</Text>
        </View>
        <WifiOff color={healthColor} size={22} strokeWidth={2.5} />
      </View>
      <AdminMetricGrid
        items={[
          { icon: <ShoppingBag color="#2563eb" size={20} />, label: 'Pedidos local', value: String(report.summary.localOrderCount) },
          { icon: <CreditCard color="#0f766e" size={20} />, label: 'Comprobantes', value: String(report.summary.localPaymentProofCount) },
          { icon: <Package color="#b45309" size={20} />, label: 'Inventario', value: String(report.summary.inventoryConflictCount) },
          { icon: <AlertTriangle color="#b42318" size={20} />, label: 'Conflictos', value: String(report.summary.conflictOperations) },
          { icon: <RefreshCcw color="#2563eb" size={20} />, label: 'Reintentos', value: String(report.summary.readyForRetryCount) },
          { icon: <BadgeCheck color={healthColor} size={20} />, label: 'Estado', value: report.healthLabel },
        ]}
      />

      {report.conflicts.length > 0 ? (
        <View style={styles.diagnosticsList}>
          {report.conflicts.slice(0, 4).map((conflict) => (
            <View key={`offline-conflict-${conflict.id}`} style={styles.reportLine}>
              <View style={styles.reportCopy}>
                <Text numberOfLines={1} style={styles.reportName}>{conflict.actionLabel}</Text>
                <Text style={styles.reportMeta}>{conflict.conflictReason}</Text>
                <Text style={styles.reportMeta}>Resolucion sugerida: {conflict.suggestedResolution.replace(/_/g, ' ')}</Text>
              </View>
              <Text style={styles.reportWarning}>{conflict.statusLabel}</Text>
            </View>
          ))}
        </View>
      ) : (
        <Text style={styles.emptyInlineText}>Sin conflictos abiertos en la cola offline.</Text>
      )}

      {report.retryPlan.length > 0 ? (
        <View style={styles.alertRunbook}>
          {report.retryPlan.slice(0, 4).map((entry) => (
            <Text key={`offline-retry-${entry.id}`} style={styles.alertRunbookStep}>
              {entry.actionLabel}: {entry.priorityLabel} · reintento {formatOfflineWait(entry.waitMs)}.
            </Text>
          ))}
          <Pressable style={styles.backupRecordButton} onPress={onRetrySync}>
            <RefreshCcw color="#0f766e" size={15} strokeWidth={2.5} />
            <Text style={styles.backupRecordButtonText}>Reintentar ahora</Text>
          </Pressable>
        </View>
      ) : null}

      {report.recentErrors.length > 0 ? (
        <View style={styles.diagnosticsList}>
          {report.recentErrors.slice(0, 3).map((event) => (
            <Text key={`offline-error-${event.id}`} style={styles.backupPanelText}>
              {event.domain}: {event.message}
            </Text>
          ))}
        </View>
      ) : null}
    </View>
  );
}

function DecisionSimulatorPanel({ report }: { report: OperationalDecisionSimulationReport }) {
  const riskColor = report.summary.redRiskCount > 0 ? '#b42318' : report.summary.yellowRiskCount > 0 ? '#b45309' : '#0f766e';
  const formatPercent = (value: number | null) => (value === null ? 'n/a' : `${Math.round(value * 100)}%`);

  return (
    <View style={styles.analyticsPanel} testID="admin-operational-decision-simulator">
      <View style={styles.analyticsHeader}>
        <View>
          <Text style={styles.controlKicker}>Simulador antes de decidir</Text>
          <Text style={styles.controlTitle}>Impacto antes de ejecutar</Text>
        </View>
        <BarChart3 color={riskColor} size={22} strokeWidth={2.5} />
      </View>

      <AdminMetricGrid
        items={[
          { icon: <BarChart3 color="#2563eb" size={20} />, label: 'Escenarios', value: String(report.summary.scenarioCount) },
          { icon: <AlertTriangle color="#b42318" size={20} />, label: 'Riesgo alto', value: String(report.summary.redRiskCount) },
          { icon: <AlertTriangle color="#b45309" size={20} />, label: 'Revision', value: String(report.summary.yellowRiskCount) },
          { icon: <DollarSign color="#b42318" size={20} />, label: 'Caja riesgo', value: formatCurrency(Math.abs(report.summary.cashAtRisk)) },
          { icon: <Package color="#0f766e" size={20} />, label: 'Stock', value: String(report.summary.stockUnitsMoved) },
          { icon: <TrendingUp color="#7c3aed" size={20} />, label: 'Margen', value: String(report.summary.marginRiskCount) },
        ]}
      />

      {report.scenarios.length > 0 ? (
        <View style={styles.diagnosticsList}>
          {report.scenarios.slice(0, 6).map((scenario) => (
            <View key={scenario.id} style={styles.reportLine}>
              <View style={styles.reportCopy}>
                <Text numberOfLines={1} style={styles.reportName}>{scenario.title}</Text>
                <Text style={styles.reportMeta}>{scenario.assumption}</Text>
                <Text style={styles.reportMeta}>{scenario.recommendation}</Text>
              </View>
              <View style={styles.reportAmounts}>
                <Text style={scenario.risk === 'red' ? styles.reportWarning : styles.reportRevenue}>
                  {formatCurrency(scenario.cashImpact)}
                </Text>
                <Text style={styles.reportProfit}>{formatPercent(scenario.marginAfter)}</Text>
              </View>
            </View>
          ))}
        </View>
      ) : (
        <Text style={styles.emptyInlineText}>No hay escenarios suficientes para simular todavia.</Text>
      )}
    </View>
  );
}

function DemandForecastPanel({ report }: { report: DemandForecastReport }) {
  return (
    <View style={styles.analyticsPanel} testID="admin-demand-forecast-calendar">
      <View style={styles.analyticsHeader}>
        <View>
          <Text style={styles.controlKicker}>Forecast calendario</Text>
          <Text style={styles.controlTitle}>Demanda, stock y dotacion</Text>
        </View>
        <TrendingUp color={report.summary.criticalStockoutCount > 0 ? '#b42318' : '#0f766e'} size={22} strokeWidth={2.5} />
      </View>

      <AdminMetricGrid
        items={[
          { icon: <Clock3 color="#2563eb" size={20} />, label: 'Dias', value: String(report.summary.forecastDays) },
          { icon: <TrendingUp color="#0f766e" size={20} />, label: 'Pico', value: String(report.summary.peakDemand) },
          { icon: <Package color="#b42318" size={20} />, label: 'Quiebres', value: String(report.summary.criticalStockoutCount) },
          { icon: <AlertTriangle color="#b45309" size={20} />, label: 'Alertas', value: String(report.summary.warningCount) },
          { icon: <Package color="#7c3aed" size={20} />, label: 'Compra', value: String(report.summary.recommendedPurchaseQuantity) },
          { icon: <BadgeCheck color="#0f172a" size={20} />, label: 'Equipo', value: report.summary.staffingHint },
        ]}
      />

      {report.lines.length > 0 ? (
        <View style={styles.diagnosticsList}>
          {report.lines.slice(0, 6).map((line) => (
            <View key={`forecast-${line.dateKey}-${line.productId}`} style={styles.reportLine}>
              <View style={styles.reportCopy}>
                <Text numberOfLines={1} style={styles.reportName}>{line.dayLabel} {line.dateKey} · {line.productName}</Text>
                <Text style={styles.reportMeta}>
                  demanda {line.expectedDemand} · stock post {line.stockAfterDemand} · compra {line.recommendedPurchaseQuantity}
                </Text>
                <Text style={styles.reportMeta}>{line.factors.length > 0 ? line.factors.join(' · ') : 'patron base'}</Text>
              </View>
              <Text style={line.risk === 'critical' ? styles.reportWarning : styles.reportRevenue}>
                {line.risk}
              </Text>
            </View>
          ))}
        </View>
      ) : (
        <Text style={styles.emptyInlineText}>Sin datos suficientes para proyectar demanda.</Text>
      )}
    </View>
  );
}

function ProjectedCashFlowPanel({ report }: { report: ProjectedCashFlowReport }) {
  return (
    <View style={styles.analyticsPanel} testID="admin-projected-cash-flow">
      <View style={styles.analyticsHeader}>
        <View>
          <Text style={styles.controlKicker}>Flujo de caja proyectado</Text>
          <Text style={styles.controlTitle}>Semana, compras y compromisos</Text>
        </View>
        <DollarSign color={report.summary.canBuyToday ? '#0f766e' : '#b42318'} size={22} strokeWidth={2.5} />
      </View>

      <AdminMetricGrid
        items={[
          { icon: <DollarSign color="#0f766e" size={20} />, label: 'Cierre', value: formatCurrency(report.summary.endingCash) },
          { icon: <AlertTriangle color={report.summary.minimumCash < report.summary.safetyCashBuffer ? '#b42318' : '#0f766e'} size={20} />, label: 'Minimo', value: formatCurrency(report.summary.minimumCash) },
          { icon: <TrendingUp color="#2563eb" size={20} />, label: 'Ventas', value: formatCurrency(report.summary.totalExpectedSales) },
          { icon: <Package color="#7c3aed" size={20} />, label: 'Compra', value: formatCurrency(report.summary.totalOwnerPurchaseAmount) },
          { icon: <CreditCard color="#b45309" size={20} />, label: 'Por pagar', value: formatCurrency(report.summary.totalSupplierPayablesDue) },
          { icon: <AlertTriangle color="#b42318" size={20} />, label: 'Reemb.', value: formatCurrency(report.summary.totalRefundExposure) },
        ]}
      />

      <View style={styles.diagnosticsList}>
        {report.lines.slice(0, 7).map((line) => (
          <View key={`cash-flow-${line.dateKey}`} style={styles.reportLine}>
            <View style={styles.reportCopy}>
              <Text numberOfLines={1} style={styles.reportName}>{line.dateKey}</Text>
              <Text style={styles.reportMeta}>
                ventas {formatCurrency(line.expectedSales)} · pagos {formatCurrency(line.supplierPayablesDue)} · compras {formatCurrency(line.ownerPurchaseAmount)}
              </Text>
              <Text style={styles.reportMeta}>
                gastos {formatCurrency(line.projectedExpenses)} · reembolsos {formatCurrency(line.refundExposure)} · campana {formatCurrency(line.campaignLiftAmount)}
              </Text>
            </View>
            <View style={styles.reportAmounts}>
              <Text style={line.risk === 'red' ? styles.reportWarning : styles.reportRevenue}>
                {formatCurrency(line.runningCash)}
              </Text>
              <Text style={line.safetyGap < 0 ? styles.reportWarning : styles.reportProfit}>
                {formatCurrency(line.safetyGap)}
              </Text>
            </View>
          </View>
        ))}
      </View>

      <View style={styles.alertRunbook}>
        <Text style={styles.alertRunbookStep}>{report.summary.recommendedAction}</Text>
      </View>
    </View>
  );
}

function InternalNotificationCenterPanel({
  center,
  onOpenNotification,
}: {
  center: InternalNotificationCenter;
  onOpenNotification: (notification: InternalNotification) => void;
}) {
  const severityColor = center.summary.criticalCount > 0 ? '#b42318' : center.summary.highCount > 0 ? '#b45309' : '#0f766e';

  return (
    <View style={styles.analyticsPanel} testID="admin-internal-notification-center">
      <View style={styles.analyticsHeader}>
        <View>
          <Text style={styles.controlKicker}>Centro de notificaciones</Text>
          <Text style={styles.controlTitle}>Pedidos, pagos, aprobaciones, conflictos, stock y caja</Text>
        </View>
        <Bell color={severityColor} size={22} strokeWidth={2.5} />
      </View>

      <AdminMetricGrid
        items={[
          { icon: <Bell color={severityColor} size={20} />, label: 'Total', value: String(center.summary.total) },
          { icon: <AlertTriangle color="#b42318" size={20} />, label: 'Criticas', value: String(center.summary.criticalCount) },
          { icon: <Clock3 color="#b45309" size={20} />, label: 'Pedidos', value: String(center.summary.newOrderCount) },
          { icon: <CreditCard color="#2563eb" size={20} />, label: 'Pagos', value: String(center.summary.paymentReviewCount) },
          { icon: <BadgeCheck color="#7c3aed" size={20} />, label: 'Aprob.', value: String(center.summary.approvalPendingCount) },
          { icon: <Package color="#b42318" size={20} />, label: 'Stock', value: String(center.summary.criticalStockCount) },
        ]}
      />

      {center.notifications.length > 0 ? (
        <View style={styles.diagnosticsList}>
          {center.notifications.slice(0, 8).map((notification) => (
            <View key={notification.id} style={styles.reportLine}>
              <View style={styles.reportCopy}>
                <Text numberOfLines={1} style={styles.reportName}>{notification.title}</Text>
                <Text style={styles.reportMeta}>
                  {notification.kind.replace(/_/g, ' ')} · hace {notification.ageMinutes} min · {notification.detail}
                </Text>
              </View>
              <Pressable style={styles.backupRecordButton} onPress={() => onOpenNotification(notification)}>
                <Text style={styles.backupRecordButtonText}>Abrir</Text>
              </Pressable>
            </View>
          ))}
        </View>
      ) : (
        <Text style={styles.emptyInlineText}>Sin notificaciones internas pendientes.</Text>
      )}
    </View>
  );
}

function UnifiedAccountingLedgerPanel({
  report,
}: {
  report: UnifiedAccountingLedgerReport;
}) {
  const balanced = Math.abs(report.summary.unbalancedAmount) < 0.01;

  return (
    <View style={styles.analyticsPanel} testID="admin-unified-accounting-ledger">
      <View style={styles.analyticsHeader}>
        <View>
          <Text style={styles.controlKicker}>Ledger contable unificado</Text>
          <Text style={styles.controlTitle}>Ventas, pagos, caja, compras, gastos, reembolsos y mermas</Text>
        </View>
        <ReceiptText color={balanced ? '#0f766e' : '#b42318'} size={22} strokeWidth={2.5} />
      </View>

      <AdminMetricGrid
        items={[
          { icon: <DollarSign color="#0f766e" size={20} />, label: 'Ventas', value: formatCurrency(report.summary.saleTotal) },
          { icon: <CreditCard color="#2563eb" size={20} />, label: 'Debitos', value: formatCurrency(report.summary.debitTotal) },
          { icon: <ReceiptText color="#7c3aed" size={20} />, label: 'Creditos', value: formatCurrency(report.summary.creditTotal) },
          { icon: <AlertTriangle color="#b42318" size={20} />, label: 'Reemb.', value: formatCurrency(report.summary.refundTotal) },
          { icon: <Package color="#b45309" size={20} />, label: 'Merma', value: formatCurrency(report.summary.shrinkageTotal) },
          { icon: <BadgeCheck color={balanced ? '#0f766e' : '#b42318'} size={20} />, label: 'Balance', value: formatCurrency(report.summary.unbalancedAmount) },
        ]}
      />

      {report.entries.length > 0 ? (
        <View style={styles.diagnosticsList}>
          {report.entries.slice(-8).reverse().map((entry) => (
            <View key={entry.id} style={styles.reportLine}>
              <View style={styles.reportCopy}>
                <Text numberOfLines={1} style={styles.reportName}>{entry.title}</Text>
                <Text style={styles.reportMeta}>
                  {entry.businessDate} · {entry.account.replace(/_/g, ' ')} · {entry.source.replace(/_/g, ' ')}
                </Text>
                <Text style={styles.reportMeta}>{entry.detail}</Text>
              </View>
              <View style={styles.reportAmounts}>
                <Text style={entry.direction === 'debit' ? styles.reportRevenue : styles.reportProfit}>
                  {entry.direction === 'debit' ? 'D' : 'C'} {formatCurrency(entry.amount)}
                </Text>
              </View>
            </View>
          ))}
        </View>
      ) : (
        <Text style={styles.emptyInlineText}>El ledger se llenara con ventas, compras, gastos, caja o mermas.</Text>
      )}
    </View>
  );
}

function AdminPresenceCenterPanel({
  center,
}: {
  center: AdminPresenceCenter;
}) {
  return (
    <View style={styles.analyticsPanel} testID="admin-presence-center">
      <View style={styles.analyticsHeader}>
        <View>
          <Text style={styles.controlKicker}>Presencia multi-admin</Text>
          <Text style={styles.controlTitle}>Sesiones y bloqueos en vivo</Text>
        </View>
        <Users color={center.summary.blockingLockCount > 0 ? '#b45309' : '#0f766e'} size={22} strokeWidth={2.5} />
      </View>
      <AdminMetricGrid
        items={[
          { icon: <Users color="#2563eb" size={20} />, label: 'Activos', value: String(center.summary.activeAdminCount) },
          { icon: <AlertTriangle color="#b45309" size={20} />, label: 'Bloqueos', value: String(center.summary.blockingLockCount) },
          { icon: <Clock3 color="#64748b" size={20} />, label: 'Vencidos', value: String(center.summary.staleLockCount) },
        ]}
      />
      <View style={styles.diagnosticsList}>
        {center.activePresences.slice(0, 4).map((presence) => (
          <View key={presence.id} style={styles.reportLine}>
            <View style={styles.reportCopy}>
              <Text numberOfLines={1} style={styles.reportName}>{presence.adminName ?? presence.adminEmail}</Text>
              <Text style={styles.reportMeta}>{presence.activeTab} · {presence.storeId} · {presence.status}</Text>
            </View>
          </View>
        ))}
        {center.blockingLocks.slice(0, 3).map((lock) => (
          <View key={lock.id} style={styles.reportLine}>
            <View style={styles.reportCopy}>
              <Text numberOfLines={1} style={styles.reportName}>{lock.entityLabel ?? lock.entityId}</Text>
              <Text style={styles.reportMeta}>{lock.entityType} editado por {lock.adminName ?? lock.adminEmail}</Text>
            </View>
          </View>
        ))}
        {center.activePresences.length === 0 && center.blockingLocks.length === 0 ? (
          <Text style={styles.emptyInlineText}>Sin otras sesiones activas ni bloqueos abiertos.</Text>
        ) : null}
      </View>
    </View>
  );
}

function RemoteAdminConfigPanel({
  summary,
}: {
  summary: AdminRemoteConfigSummary;
}) {
  return (
    <View style={styles.analyticsPanel} testID="admin-remote-config-center">
      <View style={styles.analyticsHeader}>
        <View>
          <Text style={styles.controlKicker}>Configuracion remota</Text>
          <Text style={styles.controlTitle}>Flags, margenes, caja y alertas</Text>
        </View>
        <RefreshCcw color={summary.summary.reviewRuleCount > 0 ? '#b45309' : '#0f766e'} size={22} strokeWidth={2.5} />
      </View>
      <AdminMetricGrid
        items={[
          { icon: <BadgeCheck color="#0f766e" size={20} />, label: 'Flags', value: `${summary.summary.activeFeatureCount}/${summary.summary.totalFeatureCount}` },
          { icon: <AlertTriangle color="#b45309" size={20} />, label: 'Revision', value: String(summary.summary.reviewRuleCount) },
        ]}
      />
      <View style={styles.diagnosticsList}>
        {summary.lines.map((line) => (
          <View key={line.id} style={styles.reportLine}>
            <View style={styles.reportCopy}>
              <Text numberOfLines={1} style={styles.reportName}>{line.title}</Text>
              <Text style={styles.reportMeta}>{line.detail}</Text>
            </View>
          </View>
        ))}
      </View>
    </View>
  );
}

function ReportSnapshotsPanel({
  history,
  onCreateSnapshot,
}: {
  history: ReportSnapshotHistory;
  onCreateSnapshot: () => void;
}) {
  const latest = history.latest;

  return (
    <View style={styles.analyticsPanel} testID="admin-report-snapshots">
      <View style={styles.analyticsHeader}>
        <View>
          <Text style={styles.controlKicker}>Snapshots historicos</Text>
          <Text style={styles.controlTitle}>Cortes diarios y semanales para reportes</Text>
        </View>
        <Pressable style={styles.secondaryAction} onPress={onCreateSnapshot}>
          <RefreshCcw color="#0f172a" size={15} />
          <Text style={styles.secondaryActionText}>Cortar</Text>
        </Pressable>
      </View>
      <AdminMetricGrid
        items={[
          { icon: <BarChart3 color="#2563eb" size={20} />, label: 'Cortes', value: String(history.snapshots.length) },
          { icon: <DollarSign color="#0f766e" size={20} />, label: 'Ventas', value: latest ? formatCurrency(latest.metrics.salesTotal) : formatCurrency(0) },
          { icon: <Package color="#b45309" size={20} />, label: 'Stock', value: latest ? formatCurrency(latest.metrics.stockValue) : formatCurrency(0) },
        ]}
      />
      {latest ? (
        <Text style={styles.reportMeta}>
          Ultimo corte {latest.periodStart} - {latest.periodEnd}: {latest.metrics.orderCount} pedidos, margen {formatCurrency(latest.metrics.grossMargin)}.
        </Text>
      ) : (
        <Text style={styles.emptyInlineText}>Aun no hay cortes guardados para esta sucursal.</Text>
      )}
    </View>
  );
}

export type DashboardModuleProps = {
  adminRole: AdminRole;
  auditEvents: AuditEvent[];
  activeCashShift?: CashShift;
  accountingMonthlyReport: AccountingMonthlyReport;
  businessHealthScoreReport: BusinessHealthScoreReport;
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
  courierMembers: AdminTeamMember[];
  customerInsights: CustomerCrmInsight<AdminOrder>[];
  dashboardStats: DashboardStats;
  dailyEmergencyModeReport: DailyEmergencyModeReport;
  dangerousDiscountControlReport: DangerousDiscountControlReport;
  decisionCashProjectionReport: DecisionCashProjectionReport;
  dependencyRiskReport: DependencyRiskReport;
  deceptiveProductsReport: DeceptiveProductsReport;
  demandForecastReport: DemandForecastReport;
  delayedOrders: AdminOrder[];
  dormantProductsReport: DormantProductsReport;
  exportCashClosuresCsv: () => void;
  exportAccountingCsv: () => void;
  exportSyncDiagnostics: () => void;
  handleOutboxConflictResolution: (entry: OutboxEntry, resolution: OutboxConflictResolution) => void;
  hiddenLossCenterReport: HiddenLossCenterReport;
  adminPresenceCenter: AdminPresenceCenter;
  adminRemoteConfigSummary: AdminRemoteConfigSummary;
  internalNotificationCenter: InternalNotificationCenter;
  isClosingCash: boolean;
  isSavingExpense: boolean;
  isOpeningCashShift: boolean;
  isRefreshingOperationalHealth: boolean;
  isRunningPrivacyRetention: boolean;
  isRetryingSync: boolean;
  criticalStockProducts: Product[];
  inventoryBatchExpiryReport: InventoryBatchExpiryReport;
  lowStockProducts: Product[];
  ownerDailyAssistantReport: OwnerDailyAssistantReport;
  ownerWeeklySummaryReport: OwnerWeeklySummaryReport;
  stockRiskProducts: Product[];
  stockoutPredictionReport: StockoutPredictionReport;
  todayActionCenterReport: TodayActionCenterReport;
  openOperationalAlert: (alert: OperationalAlert) => void;
  openProductModal: (product?: Product) => void;
  offlineFirstReport: OfflineFirstReport;
  likelyReorderCustomerReport: LikelyReorderCustomerReport;
  lossShrinkageReport: LossShrinkageReport;
  operationalAlerts: OperationalAlert[];
  operationalAnomalyReport: OperationalAnomalyReport;
  operationalEventLedgerReport: OperationalEventLedgerReport;
  actionComplianceReport: ActionComplianceReport;
  postMortemReport: PostMortemReport;
  operationalHealthSummary: OperationalHealthSummary;
  operationalIncidentCenter: OperationalIncidentCenter;
  operationsCommandCenter: OperationsCommandCenter;
  multiStoreOperationsReport: MultiStoreOperationsReport;
  operationalNotifications: OperationalNotification[];
  operationalSlaReport: OperationalSlaReport;
  operationalAlertAcknowledgements: OperationalAlertAcknowledgement[];
  operationalAlertHistory: OperationalAlertHistoryItem[];
  operationalComplianceMonitorReport: OperationalComplianceMonitorReport;
  operationalDecisionSimulationReport: OperationalDecisionSimulationReport;
  operationalHealthRuns: OperationalHealthRun[];
  operationalQueue: AdminOrder[];
  orderClaims: OrderClaim[];
  orderPreparationByOrderId: Record<string, OrderPreparationRecord>;
  orderStatusHistoryByOrderId: Record<string, AdminOrderStatusHistoryEvent[]>;
  orders: AdminOrder[];
  operationalTasksReport: OperationalTasksReport;
  ownerDecisionBookReport: OwnerDecisionBookReport;
  outboxEntries: OutboxEntry[];
  paymentReconciliationReport: PaymentReconciliationReport;
  pendingDecisionCenterReport: PendingDecisionCenterReport;
  productMarginHistoryReport: ProductMarginHistoryReport;
  productTrafficLightReport: ProductTrafficLightReport;
  profitableComboSuggestionReport: ProfitableComboSuggestionReport;
  promotionResultControlReport: PromotionResultControlReport;
  recurringClaimsReport: RecurringClaimsReport;
  riskyOrderDetectorReport: RiskyOrderDetectorReport;
  paymentSummary: PaymentSummary[];
  products: Product[];
  purchaseEntries: PurchaseEntry[];
  projectedCashFlowReport: ProjectedCashFlowReport;
  reportSnapshotHistory: ReportSnapshotHistory;
  smartDayCloseReport: SmartDayCloseReport;
  realtimeStatus: RealtimeStatus;
  roleOperationsReport: RoleOperationsReport;
  resolvingOutboxId: string | null;
  privacyRetentionPolicy: PrivacyRetentionPolicy;
  privacyRetentionSummary: PrivacyRetentionCleanupSummary | null;
  openCashShift: () => void;
  onRefreshOperationalHealth: () => void;
  onCreateReportSnapshot: () => void;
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
  setCustomerSearchTerm: Dispatch<SetStateAction<string>>;
  setProductFilter: Dispatch<SetStateAction<ProductFilter>>;
  setProductSearchTerm: Dispatch<SetStateAction<string>>;
  setSelectedCategoryId: Dispatch<SetStateAction<string>>;
  sendingExternalAlertId: string | null;
  sensitiveChangeAuditReport: SensitiveChangeAuditReport;
  sortedOrders: AdminOrder[];
  smartPricingControlReport: SmartPricingControlReport;
  staffPlanningReport: StaffPlanningReport;
  storeRiskMapReport: StoreRiskMapReport;
  supplierEarlyWarningReport: SupplierEarlyWarningReport;
  supplierProductComparatorReport: SupplierProductComparatorReport;
  teamActionRankingReport: TeamActionRankingReport;
  statusCounts: StatusCounts;
  stockMovements: StockMovement[];
  syncDiagnostics: SyncDiagnostics;
  syncEvents: SyncEvent[];
  topProducts: Product[];
  tomorrowAgendaReport: TomorrowAgendaReport;
  trappedCashMapReport: TrappedCashMapReport;
  unifiedAccountingLedgerReport: UnifiedAccountingLedgerReport;
  updateOrderStatus: OrderStatusChange;
  vipCustomerPanelReport: VipCustomerPanelReport;
  weeklyCashPredictionReport: WeeklyCashPredictionReport;
};

export function DashboardModule(props: DashboardModuleProps) {
  const {
    adminRole,
    auditEvents,
    activeCashShift,
    accountingMonthlyReport,
    businessHealthScoreReport,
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
    courierMembers,
    customerInsights,
    dashboardStats,
    dailyEmergencyModeReport,
    dangerousDiscountControlReport,
    decisionCashProjectionReport,
    dependencyRiskReport,
    deceptiveProductsReport,
    demandForecastReport,
    delayedOrders,
    dormantProductsReport,
    exportAccountingCsv,
    exportCashClosuresCsv,
    exportSyncDiagnostics,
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
    criticalStockProducts,
    inventoryBatchExpiryReport,
    ownerDailyAssistantReport,
    ownerWeeklySummaryReport,
    stockRiskProducts,
    stockoutPredictionReport,
    todayActionCenterReport,
    openOperationalAlert,
    openProductModal,
    offlineFirstReport,
    likelyReorderCustomerReport,
    lossShrinkageReport,
    operationalAlerts,
    operationalAnomalyReport,
    operationalEventLedgerReport,
    actionComplianceReport,
    postMortemReport,
    operationalAlertAcknowledgements,
    operationalAlertHistory,
    operationalComplianceMonitorReport,
    operationalDecisionSimulationReport,
    operationalHealthSummary,
    operationalHealthRuns,
    operationalIncidentCenter,
    operationsCommandCenter,
    multiStoreOperationsReport,
    operationalNotifications,
    operationalSlaReport,
    operationalQueue,
    orderClaims,
    orderPreparationByOrderId,
    orderStatusHistoryByOrderId,
    operationalTasksReport,
    ownerDecisionBookReport,
    orders,
    outboxEntries,
    paymentReconciliationReport,
    pendingDecisionCenterReport,
    productMarginHistoryReport,
    productTrafficLightReport,
    profitableComboSuggestionReport,
    promotionResultControlReport,
    recurringClaimsReport,
    riskyOrderDetectorReport,
    paymentSummary,
    products,
    purchaseEntries,
    projectedCashFlowReport,
    reportSnapshotHistory,
    smartDayCloseReport,
    realtimeStatus,
    roleOperationsReport,
    resolvingOutboxId,
    sendingExternalAlertId,
    sensitiveChangeAuditReport,
    openCashShift,
    onCreateReportSnapshot,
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
    setCustomerSearchTerm,
    setProductFilter,
    setProductSearchTerm,
    setSelectedCategoryId,
    sortedOrders,
    smartPricingControlReport,
    staffPlanningReport,
    storeRiskMapReport,
    supplierEarlyWarningReport,
    supplierProductComparatorReport,
    teamActionRankingReport,
    statusCounts,
    stockMovements,
    syncDiagnostics,
    syncEvents,
    topProducts,
    tomorrowAgendaReport,
    trappedCashMapReport,
    unifiedAccountingLedgerReport,
    updateOrderStatus,
    vipCustomerPanelReport,
    weeklyCashPredictionReport,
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
  const adminGlobalSearchReport = useMemo(
    () =>
      buildAdminGlobalSearchReport({
        claims: orderClaims,
        customers: customerInsights,
        inventoryBatchExpiryReport,
        orders: sortedOrders,
        paymentReconciliationReport,
        products,
        purchases: purchaseEntries,
        query: adminGlobalSearchTerm,
        stockMovements,
      }),
    [
      adminGlobalSearchTerm,
      customerInsights,
      inventoryBatchExpiryReport,
      orderClaims,
      paymentReconciliationReport,
      products,
      purchaseEntries,
      sortedOrders,
      stockMovements,
    ],
  );
  const adminCommandPaletteReport = useMemo(
    () =>
      buildAdminCommandPalette({
        canCloseCash: canManageCash,
        globalSearchResults: adminGlobalSearchReport.results,
        pendingApprovalCount: pendingDecisionCenterReport.summary.approvalRequiredCount,
        pendingConflictCount: offlineFirstReport.summary.conflictOperations,
        query: adminGlobalSearchTerm,
      }),
    [
      adminGlobalSearchReport.results,
      adminGlobalSearchTerm,
      canManageCash,
      offlineFirstReport.summary.conflictOperations,
      pendingDecisionCenterReport.summary.approvalRequiredCount,
    ],
  );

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
  const openInternalNotification = (notification: InternalNotification) => {
    if (notification.target === 'orders') {
      openOrdersFromDashboard({ filter: 'all', searchTerm: notification.entityId });
      return;
    }

    if (notification.target === 'products') {
      openProductsFromDashboard({ filter: 'low', searchTerm: notification.entityId });
      return;
    }

    if (notification.target === 'team') {
      setActiveTab('team');
      return;
    }

    if (notification.target === 'reports') {
      setActiveTab('reports');
      return;
    }

    if (notification.target === 'sync') {
      retryQueuedOrdersNow();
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
  const openOperationalTask = (task: OperationalTaskLine) => {
    if (task.domain === 'stock') {
      openProductsFromDashboard({ filter: 'low', searchTerm: task.sourceId });
      return;
    }

    if (task.domain === 'suppliers') {
      setActiveTab('purchases');
      return;
    }

    if (task.domain === 'cash') {
      setActiveTab('dashboard');
      return;
    }

    if (task.domain === 'sync') {
      retryQueuedOrdersNow();
      return;
    }

    openOrdersFromDashboard({ filter: 'all', searchTerm: task.sourceId });
  };
  const openOperationalSlaLine = (line: OperationalSlaLine) => {
    if (line.flow === 'purchase' || line.flow === 'supplier') {
      setActiveTab('purchases');
      return;
    }

    if (line.flow === 'cash_close') {
      setActiveTab('dashboard');
      return;
    }

    openOrdersFromDashboard({ filter: 'all', searchTerm: line.entityId });
  };
  const openTodayAction = (action: TodayActionLine) => {
    if (action.targetTab === 'orders') {
      openOrdersFromDashboard({ filter: 'all', searchTerm: action.entityId ?? action.entityName ?? '' });
      return;
    }

    if (action.targetTab === 'products') {
      openProductsFromDashboard({ filter: action.domain === 'stock' ? 'low' : 'all', searchTerm: action.entityName ?? action.entityId ?? '' });
      return;
    }

    if (action.targetTab === 'purchases') {
      setActiveTab('purchases');
      return;
    }

    setActiveTab(action.targetTab);
  };
  const openDailyEmergencyAction = (action: DailyEmergencyModeReport['firstAction']) => {
    if (action.domain === 'stock') {
      openProductsFromDashboard({ filter: 'low', searchTerm: action.searchTerm ?? '' });
      return;
    }

    if (action.domain === 'cash') {
      setActiveTab('dashboard');
      return;
    }

    if (action.domain === 'payments') {
      openOrdersFromDashboard({ filter: 'active', searchTerm: action.searchTerm ?? '' });
      return;
    }

    if (action.domain === 'delivery') {
      openOrdersFromDashboard({ filter: 'ready' });
      return;
    }

    openOrdersFromDashboard({ filter: 'delayed', searchTerm: action.searchTerm ?? '' });
  };
  const openOwnerDecision = (decision: OwnerDailyAssistantReport['nextDecision']) => {
    if (decision.targetTab === 'orders') {
      openOrdersFromDashboard({ filter: 'all', searchTerm: decision.searchTerm ?? decision.entityId ?? '' });
      return;
    }

    if (decision.targetTab === 'products') {
      openProductsFromDashboard({ filter: 'all', searchTerm: decision.searchTerm ?? decision.entityId ?? '' });
      return;
    }

    if (decision.targetTab === 'customers') {
      setCustomerSearchTerm(decision.searchTerm ?? decision.entityId ?? '');
    }

    setActiveTab(decision.targetTab);
  };
  const openPendingDecision = (decision: PendingDecisionCenterReport['decisions'][number]) => {
    if (decision.targetTab === 'orders') {
      openOrdersFromDashboard({ filter: 'all', searchTerm: decision.searchTerm ?? '' });
      return;
    }

    if (decision.targetTab === 'products') {
      openProductsFromDashboard({ filter: decision.domain === 'price' || decision.domain === 'batch' ? 'all' : 'low', searchTerm: decision.searchTerm ?? '' });
      return;
    }

    setActiveTab(decision.targetTab);
  };
  const openCommandPaletteItem = (item: AdminCommandPaletteItem) => {
    if (item.disabled) {
      Alert.alert('Comando no disponible', item.reason ?? 'Esta accion no esta habilitada en este contexto.');
      return;
    }

    if (item.action === 'create_product') {
      openProductModal();
      return;
    }

    if (item.action === 'generate_snapshot') {
      onCreateReportSnapshot();
      return;
    }

    if (item.action === 'sync_pending') {
      retryQueuedOrdersNow();
      return;
    }

    if (item.action === 'open_pending_approvals') {
      setActiveTab('team');
      return;
    }

    if (item.action === 'search_payment_proof') {
      openOrdersFromDashboard({ filter: 'active', searchTerm: adminGlobalSearchTerm });
      return;
    }

    if (item.action === 'export_orders') {
      openOrdersFromDashboard({ filter: 'all', searchTerm: adminGlobalSearchTerm });
      return;
    }

    if (item.action === 'open_conflict_center' || item.action === 'close_cash') {
      setActiveTab('dashboard');
      return;
    }

    if (item.targetTab === 'orders') {
      openOrdersFromDashboard({ filter: 'all', searchTerm: item.searchTerm });
      return;
    }

    if (item.targetTab === 'products') {
      openProductsFromDashboard({ filter: 'all', searchTerm: item.searchTerm });
      return;
    }

    if (item.targetTab === 'customers') {
      setCustomerSearchTerm(item.searchTerm);
    }

    setActiveTab(item.targetTab);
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

      <DailyEmergencyModePanel report={dailyEmergencyModeReport} onOpenAction={openDailyEmergencyAction} />

      <BusinessHealthScorePanel report={businessHealthScoreReport} />

      <SmartDayClosePanel report={smartDayCloseReport} onCloseDay={closeCashDay} />

      <OwnerDailyAssistantPanel report={ownerDailyAssistantReport} onOpenDecision={openOwnerDecision} />

      <TomorrowAgendaPanel
        report={tomorrowAgendaReport}
        onOpenCustomers={() => setActiveTab('customers')}
        onOpenOrders={() => openOrdersFromDashboard({ filter: 'active' })}
        onOpenProducts={() => openProductsFromDashboard({ filter: 'all' })}
        onOpenPurchases={() => setActiveTab('purchases')}
      />

      <TodayActionCenterPanel report={todayActionCenterReport} onOpenAction={openTodayAction} />

      <InternalNotificationCenterPanel
        center={internalNotificationCenter}
        onOpenNotification={openInternalNotification}
      />

      <AdminPresenceCenterPanel center={adminPresenceCenter} />

      <RemoteAdminConfigPanel summary={adminRemoteConfigSummary} />

      <ReportSnapshotsPanel history={reportSnapshotHistory} onCreateSnapshot={onCreateReportSnapshot} />

      <PendingDecisionCenterPanel report={pendingDecisionCenterReport} onOpenDecision={openPendingDecision} />

      <ProductTrafficLightPanel
        report={productTrafficLightReport}
        onOpenProduct={(productName) => openProductsFromDashboard({ filter: 'all', searchTerm: productName })}
      />

      <StockoutPredictionPanel
        report={stockoutPredictionReport}
        onOpenProduct={(productName) => {
          setActiveTab('purchases');
          setProductSearchTerm(productName);
        }}
      />

      <TrappedCashMapPanel report={trappedCashMapReport} />

      <DeceptiveProductsPanel report={deceptiveProductsReport} />

      <OwnerProfitControlSuitePanel
        dangerousDiscountControlReport={dangerousDiscountControlReport}
        decisionCashProjectionReport={decisionCashProjectionReport}
        dependencyRiskReport={dependencyRiskReport}
        dormantProductsReport={dormantProductsReport}
        hiddenLossCenterReport={hiddenLossCenterReport}
        likelyReorderCustomerReport={likelyReorderCustomerReport}
        operationalComplianceMonitorReport={operationalComplianceMonitorReport}
        ownerWeeklySummaryReport={ownerWeeklySummaryReport}
        productMarginHistoryReport={productMarginHistoryReport}
        profitableComboSuggestionReport={profitableComboSuggestionReport}
        recurringClaimsReport={recurringClaimsReport}
        riskyOrderDetectorReport={riskyOrderDetectorReport}
        sensitiveChangeAuditReport={sensitiveChangeAuditReport}
        smartPricingControlReport={smartPricingControlReport}
        supplierProductComparatorReport={supplierProductComparatorReport}
        onOpenCustomers={() => setActiveTab('customers')}
        onOpenOrders={() => openOrdersFromDashboard({ filter: 'all' })}
        onOpenProducts={() => openProductsFromDashboard({ filter: 'all' })}
        onOpenPurchases={() => setActiveTab('purchases')}
        onOpenReports={() => setActiveTab('reports')}
      />

      <DeliveryDashboardPanel
        courierMembers={courierMembers}
        orderPreparationByOrderId={orderPreparationByOrderId}
        orderStatusHistoryByOrderId={orderStatusHistoryByOrderId}
        orders={sortedOrders}
        onOpenDeliveries={() => openOrdersFromDashboard({ filter: 'ready' })}
      />

      <OperationsCommandCenterPanel
        center={operationsCommandCenter}
        onOpenOrders={() => setActiveTab('orders')}
        onOpenProducts={() => {
          setProductFilter('risk');
          setActiveTab('products');
        }}
        onRetrySync={retryQueuedOrdersNow}
      />

      <OperationalAnomalyPanel report={operationalAnomalyReport} />

      <ActionCompliancePanel report={actionComplianceReport} />

      <OperationalEventLedgerPanel report={operationalEventLedgerReport} />

      <PostMortemPanel report={postMortemReport} />

      <RoleOperationsAppPanel report={roleOperationsReport} />

      <OperationalTasksPanel report={operationalTasksReport} onOpenTask={openOperationalTask} />

      <OperationalSlaPanel report={operationalSlaReport} onOpenLine={openOperationalSlaLine} />

      <OwnerDecisionBookPanel report={ownerDecisionBookReport} />

      <WeeklyCashPredictionPanel report={weeklyCashPredictionReport} />

      <StaffPlanningPanel report={staffPlanningReport} />

      <TeamActionRankingPanel report={teamActionRankingReport} />

      <VipCustomerPanel
        report={vipCustomerPanelReport}
        onOpenCustomers={(phone) => {
          setCustomerSearchTerm(phone);
          setActiveTab('customers');
        }}
      />

      <LossShrinkagePanel report={lossShrinkageReport} />

      <PromotionResultControlPanel
        report={promotionResultControlReport}
        onOpenPromotions={() => setActiveTab('promotions')}
      />

      <SupplierEarlyWarningPanel
        report={supplierEarlyWarningReport}
        onOpenPurchases={() => setActiveTab('purchases')}
      />

      <StoreRiskMapPanel report={storeRiskMapReport} />

      <MultiStoreOperationsPanel
        report={multiStoreOperationsReport}
        onOpenProduct={(productName) => openProductsFromDashboard({ filter: 'low', searchTerm: productName })}
      />

      <OfflineFirstPanel report={offlineFirstReport} onRetrySync={retryQueuedOrdersNow} />

      <DecisionSimulatorPanel report={operationalDecisionSimulationReport} />

      <DemandForecastPanel report={demandForecastReport} />

      <ProjectedCashFlowPanel report={projectedCashFlowReport} />

      <UnifiedAccountingLedgerPanel report={unifiedAccountingLedgerReport} />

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
            <Text style={styles.controlKicker}>Comando global</Text>
            <Text style={styles.controlTitle}>Buscar entidad o ejecutar accion rapida</Text>
          </View>
          <Search color="#0f172a" size={22} strokeWidth={2.4} />
        </View>
        <SearchBar
          placeholder="Pedido, cliente, producto, comprobante, cerrar caja, snapshot..."
          value={adminGlobalSearchTerm}
          containerStyle={styles.searchBox}
          inputStyle={styles.searchInput}
          onChangeText={setAdminGlobalSearchTerm}
        />
        {adminCommandPaletteReport.query ? (
          <View style={styles.diagnosticsList}>
            {adminCommandPaletteReport.items.map((item) => (
              <View key={item.id} style={styles.diagnosticsLine}>
                <View style={styles.diagnosticsCopy}>
                  <Text style={styles.diagnosticsEntity}>{item.title}</Text>
                  <Text style={styles.diagnosticsError}>
                    {item.kind === 'command' ? 'comando' : 'entidad'} · {item.detail}
                    {item.disabled && item.reason ? ` · ${item.reason}` : ''}
                  </Text>
                </View>
                <Pressable
                  style={styles.backupRecordButton}
                  onPress={() => openCommandPaletteItem(item)}
                >
                  {getCommandPaletteIcon(item)}
                  <Text style={styles.backupRecordButtonText}>
                    {item.kind === 'command' ? 'Ejecutar' : 'Abrir'}
                  </Text>
                </Pressable>
              </View>
            ))}
            {adminCommandPaletteReport.items.length === 0 ? (
              <Text style={styles.backupPanelText}>Sin comandos ni entidades para esta busqueda.</Text>
            ) : null}
          </View>
        ) : (
          <Text style={styles.backupPanelText}>Un solo campo para encontrar pedidos, clientes, productos, comprobantes y acciones como crear producto, cerrar caja, sincronizar pendientes o generar snapshots.</Text>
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

      <OutboxQueuePanel
        entries={outboxEntries}
        isResolvingId={resolvingOutboxId}
        isRetrying={isRetryingSync}
        onResolve={handleOutboxConflictResolution}
        onRetryAll={retryQueuedOrdersNow}
      />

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
