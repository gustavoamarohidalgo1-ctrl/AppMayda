import type { ComponentProps, ComponentType, Dispatch, SetStateAction } from 'react';
import type { Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import type {
  BarChart3,
  Clock3,
  CreditCard,
  DollarSign,
  Download,
  ShoppingBag,
  TrendingUp,
} from 'lucide-react-native';

import { AdminMetricGrid } from '@appmayda/shared/admin';
import { SectionHeader } from '@appmayda/shared/components/ui';
import type { AdminStyles, PaymentSummary } from '../types/admin';
import type { AuditEvent } from '@appmayda/shared/admin';
import type { AppErrorEvent } from '@appmayda/shared/admin';
import type { AdminReportDay, AdminReportProduct, AdminReportSnapshot, ChannelCostCenterReport, CustomerProfitabilityReport, ExecutiveBiReport, SunatComplianceReport } from '@appmayda/shared/admin';

export type ReportsModuleProps = {
  AdminField: ComponentType<ComponentProps<typeof TextInput> & {
    error?: string;
    label: string;
  }>;
  appErrorEvents: AppErrorEvent[];
  auditEvents: AuditEvent[];
  AuditTrailPanel: ComponentType<{ events: AuditEvent[]; filterable?: boolean; maxEvents?: number; title?: string }>;
  BarChart3: typeof BarChart3;
  canViewReports: boolean;
  Clock3: typeof Clock3;
  CreditCard: typeof CreditCard;
  channelCostCenterReport: ChannelCostCenterReport;
  customerProfitabilityReport: CustomerProfitabilityReport;
  DollarSign: typeof DollarSign;
  Download: typeof Download;
  EmptyAdminState: ComponentType<{ text: string; title: string }>;
  executiveBiReport: ExecutiveBiReport;
  exportExecutiveBiCsv: () => void;
  exportReport: () => void;
  exportSunatComplianceCsv: () => void;
  formatCurrency: (value: number) => string;
  formatOrderDate: (value: string) => string;
  generateReportSnapshot: () => unknown | Promise<unknown>;
  isGeneratingReport: boolean;
  OrderCalendarPanel: ComponentType<{ days: AdminReportDay[] }>;
  paymentSummary: PaymentSummary[];
  PaymentSummaryPanel: ComponentType<{ payments: PaymentSummary[] }>;
  Pressable: typeof Pressable;
  profitMargin: string;
  reportEndDate: string;
  reportGeneratedAt: string | null;
  ReportProductsPanel: ComponentType<{ products: AdminReportProduct[] }>;
  reportSnapshot: AdminReportSnapshot | null;
  reportSnapshotSource: 'cache' | 'generated' | null;
  reportStartDate: string;
  ScrollView: typeof ScrollView;
  setReportEndDate: Dispatch<SetStateAction<string>>;
  setReportStartDate: Dispatch<SetStateAction<string>>;
  ShoppingBag: typeof ShoppingBag;
  styles: AdminStyles;
  sunatComplianceReport: SunatComplianceReport;
  Text: typeof Text;
  TrendingUp: typeof TrendingUp;
  updateProfitMargin: (value: string) => void;
  View: typeof View;
};

function SunatCompliancePanel({
  BarChartIcon,
  CreditCardIcon,
  DollarIcon,
  DownloadIcon,
  formatCurrency,
  onExport,
  PressableComponent,
  report,
  styles,
  TextComponent,
  ViewComponent,
}: {
  BarChartIcon: ReportsModuleProps['BarChart3'];
  CreditCardIcon: ReportsModuleProps['CreditCard'];
  DollarIcon: ReportsModuleProps['DollarSign'];
  DownloadIcon: ReportsModuleProps['Download'];
  formatCurrency: (value: number) => string;
  onExport: () => void;
  PressableComponent: ReportsModuleProps['Pressable'];
  report: SunatComplianceReport;
  styles: AdminStyles;
  TextComponent: ReportsModuleProps['Text'];
  ViewComponent: ReportsModuleProps['View'];
}) {
  return (
    <ViewComponent style={styles.analyticsPanel}>
      <ViewComponent style={styles.analyticsHeader}>
        <ViewComponent>
          <TextComponent style={styles.controlKicker}>Facturacion electronica</TextComponent>
          <TextComponent style={styles.controlTitle}>SUNAT {report.monthKey}</TextComponent>
        </ViewComponent>
        <PressableComponent style={styles.backupRecordButton} onPress={onExport}>
          <DownloadIcon color="#0f766e" size={15} strokeWidth={2.5} />
          <TextComponent style={styles.backupRecordButtonText}>CSV</TextComponent>
        </PressableComponent>
      </ViewComponent>
      <AdminMetricGrid
        items={[
          { icon: <DollarIcon color="#0f766e" size={20} />, label: 'Base', value: formatCurrency(report.summary.taxableAmount) },
          { icon: <DollarIcon color="#2563eb" size={20} />, label: 'IGV', value: formatCurrency(report.summary.igvAmount) },
          { icon: <CreditCardIcon color="#0f172a" size={20} />, label: 'Boletas', value: String(report.summary.boletaCount) },
          { icon: <CreditCardIcon color="#7c3aed" size={20} />, label: 'Facturas', value: String(report.summary.facturaCount) },
          { icon: <BarChartIcon color="#0f766e" size={20} />, label: 'Listos', value: String(report.providerReadiness.readyToSendCount) },
          { icon: <BarChartIcon color="#b42318" size={20} />, label: 'Bloqueos', value: String(report.providerReadiness.blockedCount) },
          { icon: <DownloadIcon color="#0f766e" size={20} />, label: 'Export', value: String(report.summary.exportReadyCount) },
          { icon: <CreditCardIcon color="#b42318" size={20} />, label: 'Rechazos', value: String(report.summary.rejectedCount) },
        ]}
      />

      <ViewComponent style={styles.diagnosticsList}>
        {report.lines.slice(0, 6).map((line) => (
          <ViewComponent key={`sunat-${line.orderId}`} style={styles.reportLine}>
            <ViewComponent style={styles.reportCopy}>
              <TextComponent numberOfLines={1} style={styles.reportName}>
                {line.documentType.toUpperCase()} {line.documentNumber}
              </TextComponent>
              <TextComponent style={styles.reportMeta}>
                pedido {line.orderId} · {line.customerDocumentType.toUpperCase()} {line.customerDocumentNumber ?? 'pendiente'} · {line.storeId}
              </TextComponent>
              <TextComponent style={styles.reportMeta}>
                base {formatCurrency(line.taxableAmount)} · IGV {formatCurrency(line.igvAmount)} · {line.exportReady ? 'exportable' : 'no exportable'}
              </TextComponent>
              {line.blockedReasons.length > 0 ? (
                <TextComponent style={styles.reportMeta}>{line.blockedReasons[0]}</TextComponent>
              ) : null}
            </ViewComponent>
            <ViewComponent style={styles.reportAmounts}>
              <TextComponent style={line.status === 'draft' || line.status === 'rejected' ? styles.reportWarning : styles.reportProfit}>
                {line.status}
              </TextComponent>
              <TextComponent style={styles.reportRevenue}>{formatCurrency(line.grossAmount)}</TextComponent>
            </ViewComponent>
          </ViewComponent>
        ))}
      </ViewComponent>

      {report.creditNoteCandidates.length > 0 ? (
        <ViewComponent style={styles.alertRunbook}>
          {report.creditNoteCandidates.slice(0, 4).map((line) => (
            <TextComponent key={`credit-note-${line.orderId}`} style={styles.alertRunbookStep}>
              {line.orderId}: revisar nota de credito o anulacion.
            </TextComponent>
          ))}
        </ViewComponent>
      ) : (
        <TextComponent style={styles.emptyInlineText}>Sin notas de credito pendientes para el mes.</TextComponent>
      )}
    </ViewComponent>
  );
}

function ChannelCostCenterPanel({
  BarChartIcon,
  CreditCardIcon,
  DollarIcon,
  formatCurrency,
  report,
  styles,
  TextComponent,
  TrendingIcon,
  ViewComponent,
}: {
  BarChartIcon: ReportsModuleProps['BarChart3'];
  CreditCardIcon: ReportsModuleProps['CreditCard'];
  DollarIcon: ReportsModuleProps['DollarSign'];
  formatCurrency: (value: number) => string;
  report: ChannelCostCenterReport;
  styles: AdminStyles;
  TextComponent: ReportsModuleProps['Text'];
  TrendingIcon: ReportsModuleProps['TrendingUp'];
  ViewComponent: ReportsModuleProps['View'];
}) {
  const formatPercent = (value: number) => `${Math.round(value * 100)}%`;

  return (
    <ViewComponent style={styles.analyticsPanel} testID="admin-channel-cost-center">
      <ViewComponent style={styles.analyticsHeader}>
        <ViewComponent>
          <TextComponent style={styles.controlKicker}>Costos por canal</TextComponent>
          <TextComponent style={styles.controlTitle}>WhatsApp, delivery y recompra</TextComponent>
        </ViewComponent>
        <BarChartIcon color={report.summary.negativeChannelCount > 0 ? '#b42318' : '#0f766e'} size={22} strokeWidth={2.5} />
      </ViewComponent>

      <AdminMetricGrid
        items={[
          { icon: <DollarIcon color="#0f766e" size={20} />, label: 'Ventas', value: formatCurrency(report.summary.revenue) },
          { icon: <TrendingIcon color="#2563eb" size={20} />, label: 'Neto', value: formatCurrency(report.summary.netProfit) },
          { icon: <BarChartIcon color="#0f172a" size={20} />, label: 'Margen', value: formatPercent(report.summary.averageMarginRate) },
          { icon: <CreditCardIcon color="#7c3aed" size={20} />, label: 'Canales', value: String(report.summary.channelCount) },
          { icon: <BarChartIcon color="#b45309" size={20} />, label: 'WA', value: String(report.summary.whatsappMessageCount) },
          { icon: <DollarIcon color="#b42318" size={20} />, label: 'Campana', value: formatCurrency(report.summary.campaignRevenue) },
        ]}
      />

      <ViewComponent style={styles.diagnosticsList}>
        {report.lines.slice(0, 7).map((line) => (
          <ViewComponent key={`channel-cost-${line.channel}`} style={styles.reportLine}>
            <ViewComponent style={styles.reportCopy}>
              <TextComponent numberOfLines={1} style={styles.reportName}>{line.label}</TextComponent>
              <TextComponent style={styles.reportMeta}>
                {line.orderCount} pedidos · recompra {line.repurchaseCount} · margen {formatPercent(line.marginRate)}
              </TextComponent>
              <TextComponent style={styles.reportMeta}>
                producto {formatCurrency(line.productCost)} · delivery {formatCurrency(line.deliveryCost)} · reclamos {formatCurrency(line.claimCost)}
              </TextComponent>
              <TextComponent style={styles.reportMeta}>{line.recommendation}</TextComponent>
            </ViewComponent>
            <ViewComponent style={styles.reportAmounts}>
              <TextComponent style={line.risk === 'red' ? styles.reportWarning : styles.reportRevenue}>{line.risk}</TextComponent>
              <TextComponent style={line.netProfit < 0 ? styles.reportWarning : styles.reportProfit}>
                {formatCurrency(line.netProfit)}
              </TextComponent>
            </ViewComponent>
          </ViewComponent>
        ))}
      </ViewComponent>
    </ViewComponent>
  );
}

function CustomerProfitabilityExecutivePanel({
  BarChartIcon,
  CreditCardIcon,
  DollarIcon,
  formatCurrency,
  report,
  ShoppingIcon,
  styles,
  TextComponent,
  TrendingIcon,
  ViewComponent,
}: {
  BarChartIcon: ReportsModuleProps['BarChart3'];
  CreditCardIcon: ReportsModuleProps['CreditCard'];
  DollarIcon: ReportsModuleProps['DollarSign'];
  formatCurrency: (value: number) => string;
  report: CustomerProfitabilityReport;
  ShoppingIcon: ReportsModuleProps['ShoppingBag'];
  styles: AdminStyles;
  TextComponent: ReportsModuleProps['Text'];
  TrendingIcon: ReportsModuleProps['TrendingUp'];
  ViewComponent: ReportsModuleProps['View'];
}) {
  const formatPercent = (value: number) => `${Math.round(value * 100)}%`;
  const prioritizedCustomers = [...report.customers]
    .sort((first, second) => {
      const riskRank = { green: 1, red: 3, yellow: 2 };

      if (riskRank[first.risk] !== riskRank[second.risk]) {
        return riskRank[second.risk] - riskRank[first.risk];
      }

      return second.futureValueEstimate - first.futureValueEstimate || first.name.localeCompare(second.name);
    })
    .slice(0, 7);

  return (
    <ViewComponent style={styles.analyticsPanel} testID="admin-customer-profitability-report">
      <ViewComponent style={styles.analyticsHeader}>
        <ViewComponent>
          <TextComponent style={styles.controlKicker}>Rentabilidad por cliente</TextComponent>
          <TextComponent style={styles.controlTitle}>Margen real, reclamos y descuentos</TextComponent>
        </ViewComponent>
        <TrendingIcon color={report.summary.atRiskCustomerCount > 0 ? '#b42318' : '#0f766e'} size={22} strokeWidth={2.5} />
      </ViewComponent>

      <AdminMetricGrid
        items={[
          { icon: <DollarIcon color="#0f766e" size={20} />, label: 'Ventas', value: formatCurrency(report.summary.totalRevenue) },
          { icon: <TrendingIcon color="#2563eb" size={20} />, label: 'Margen real', value: formatCurrency(report.summary.totalRealMargin) },
          { icon: <BarChartIcon color="#0f172a" size={20} />, label: 'Margen', value: formatPercent(report.summary.averageMarginRate) },
          { icon: <ShoppingIcon color="#7c3aed" size={20} />, label: 'Clientes', value: String(report.summary.customerCount) },
          { icon: <CreditCardIcon color="#b45309" size={20} />, label: 'Descuentos', value: formatCurrency(report.summary.discountAmount) },
          { icon: <BarChartIcon color="#b42318" size={20} />, label: 'Riesgo', value: String(report.summary.atRiskCustomerCount) },
        ]}
      />

      {prioritizedCustomers.length > 0 ? (
        <ViewComponent style={styles.diagnosticsList}>
          {prioritizedCustomers.map((customer) => (
            <ViewComponent key={`customer-profitability-${customer.phone}`} style={styles.reportLine}>
              <ViewComponent style={styles.reportCopy}>
                <TextComponent numberOfLines={1} style={styles.reportName}>{customer.name}</TextComponent>
                <TextComponent style={styles.reportMeta}>
                  {customer.orderCount} pedidos · ingreso {formatCurrency(customer.revenue)} · margen {formatPercent(customer.realMarginRate)}
                </TextComponent>
                <TextComponent style={styles.reportMeta}>
                  reclamos {customer.claimCount} ({formatCurrency(customer.claimCost)}) · descuentos {formatCurrency(customer.discountAmount)} · futuro {formatCurrency(customer.futureValueEstimate)}
                </TextComponent>
                <TextComponent style={styles.reportMeta}>{customer.recommendation}</TextComponent>
              </ViewComponent>
              <ViewComponent style={styles.reportAmounts}>
                <TextComponent style={customer.risk === 'red' ? styles.reportWarning : styles.reportRevenue}>{customer.risk}</TextComponent>
                <TextComponent style={customer.realMargin < 0 ? styles.reportWarning : styles.reportProfit}>
                  {formatCurrency(customer.realMargin)}
                </TextComponent>
              </ViewComponent>
            </ViewComponent>
          ))}
        </ViewComponent>
      ) : (
        <TextComponent style={styles.emptyInlineText}>Aun no hay clientes para calcular margen real.</TextComponent>
      )}

      {report.segments.length > 0 ? (
        <ViewComponent style={styles.alertRunbook}>
          {report.segments.slice(0, 4).map((segment) => (
            <TextComponent key={`customer-profitability-segment-${segment.segment}`} style={styles.alertRunbookStep}>
              {segment.segmentLabel}: {segment.customerCount} clientes · margen {formatPercent(segment.marginRate)} · utilidad {formatCurrency(segment.realMargin)}
            </TextComponent>
          ))}
        </ViewComponent>
      ) : null}
    </ViewComponent>
  );
}

export function ReportsModule(props: ReportsModuleProps) {
  const {
    AdminField,
    appErrorEvents,
    auditEvents,
    AuditTrailPanel,
    BarChart3,
    canViewReports,
    channelCostCenterReport,
    Clock3,
    CreditCard,
    customerProfitabilityReport,
    DollarSign,
    Download,
    EmptyAdminState,
    executiveBiReport,
    exportExecutiveBiCsv,
    exportReport,
    exportSunatComplianceCsv,
    formatCurrency,
    formatOrderDate,
    generateReportSnapshot,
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
    reportStartDate,
    ScrollView,
    setReportEndDate,
    setReportStartDate,
    ShoppingBag,
    styles,
    sunatComplianceReport,
    Text,
    TrendingUp,
    updateProfitMargin,
    View,
  } = props;
  const formatPercent = (value: number) => `${Math.round((Number.isFinite(value) ? value : 0) * 100)}%`;

  return (
!canViewReports ? (
      <EmptyAdminState title="Acceso limitado" text="Solo el dueno puede ver reportes financieros." />
    ) : (
    <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
      <SectionHeader
        title="Reportes"
        caption="Ventas, utilidad real y calendario"
        containerStyle={styles.sectionHeader}
        titleStyle={styles.sectionTitle}
        captionStyle={styles.sectionCaption}
        action={(
          <Pressable style={styles.iconActionButton} onPress={exportReport}>
            <Download color="#ffffff" size={20} strokeWidth={2.5} />
          </Pressable>
        )}
      />

      <View style={styles.analyticsPanel}>
        <View style={styles.analyticsHeader}>
          <View>
            <Text style={styles.controlKicker}>Filtro de reporte</Text>
            <Text style={styles.controlTitle}>Rango y margen</Text>
          </View>
        </View>
        <View style={styles.twoColumns}>
          <AdminField label="Desde AAAA-MM-DD" value={reportStartDate} onChangeText={setReportStartDate} />
          <AdminField label="Hasta AAAA-MM-DD" value={reportEndDate} onChangeText={setReportEndDate} />
        </View>
        <AdminField
          keyboardType="decimal-pad"
          label="Margen respaldo si no hay costo"
          value={profitMargin}
          onChangeText={updateProfitMargin}
        />
        <Pressable
          disabled={isGeneratingReport}
          style={[styles.primaryButton, isGeneratingReport && styles.primaryButtonDisabled]}
          onPress={generateReportSnapshot}
        >
          <BarChart3 color="#ffffff" size={17} strokeWidth={2.7} />
          <Text style={styles.primaryButtonText}>{isGeneratingReport ? 'Generando...' : 'Generar reporte'}</Text>
        </Pressable>
        {reportSnapshotSource ? (
          <Text style={styles.reportMeta}>
            {reportSnapshotSource === 'cache' ? 'Reporte cargado desde snapshot cacheado.' : 'Reporte generado desde datos actuales.'}
          </Text>
        ) : null}
      </View>

      <AuditTrailPanel events={auditEvents} title="Auditoria filtrable" />

      <SunatCompliancePanel
        BarChartIcon={BarChart3}
        CreditCardIcon={CreditCard}
        DollarIcon={DollarSign}
        DownloadIcon={Download}
        formatCurrency={formatCurrency}
        PressableComponent={Pressable}
        report={sunatComplianceReport}
        styles={styles}
        TextComponent={Text}
        ViewComponent={View}
        onExport={exportSunatComplianceCsv}
      />

      <ChannelCostCenterPanel
        BarChartIcon={BarChart3}
        CreditCardIcon={CreditCard}
        DollarIcon={DollarSign}
        formatCurrency={formatCurrency}
        report={channelCostCenterReport}
        styles={styles}
        TextComponent={Text}
        TrendingIcon={TrendingUp}
        ViewComponent={View}
      />

      <CustomerProfitabilityExecutivePanel
        BarChartIcon={BarChart3}
        CreditCardIcon={CreditCard}
        DollarIcon={DollarSign}
        formatCurrency={formatCurrency}
        report={customerProfitabilityReport}
        ShoppingIcon={ShoppingBag}
        styles={styles}
        TextComponent={Text}
        TrendingIcon={TrendingUp}
        ViewComponent={View}
      />

      <View style={styles.analyticsPanel}>
        <View style={styles.analyticsHeader}>
          <View>
            <Text style={styles.controlKicker}>BI ejecutivo</Text>
            <Text style={styles.controlTitle}>Warehouse interno</Text>
          </View>
          <Pressable style={styles.backupRecordButton} onPress={exportExecutiveBiCsv}>
            <Download color="#0f766e" size={15} strokeWidth={2.5} />
            <Text style={styles.backupRecordButtonText}>CSV</Text>
          </Pressable>
        </View>
        <AdminMetricGrid
          items={[
            {
              icon: <DollarSign color="#0f766e" size={20} />,
              label: 'Ventas',
              value: formatCurrency(executiveBiReport.summary.sales),
            },
            {
              icon: <TrendingUp color="#2563eb" size={20} />,
              label: 'Margen real',
              value: formatPercent(executiveBiReport.summary.marginRate),
            },
            {
              icon: <ShoppingBag color="#b45309" size={20} />,
              label: 'Clientes',
              value: String(executiveBiReport.summary.customerCount),
            },
            {
              icon: <CreditCard color="#0f172a" size={20} />,
              label: 'Ticket prom.',
              value: formatCurrency(executiveBiReport.summary.averageTicket),
            },
            {
              icon: <BarChart3 color="#0f766e" size={20} />,
              label: 'Creciendo',
              value: String(executiveBiReport.summary.risingSignalCount),
            },
            {
              icon: <BarChart3 color="#b42318" size={20} />,
              label: 'Cayendo',
              value: String(executiveBiReport.summary.fallingSignalCount),
            },
          ]}
        />

        <View style={styles.diagnosticsList}>
          {executiveBiReport.trendSignals.map((signal) => (
            <View key={signal.id} style={styles.reportLine}>
              <View style={styles.reportCopy}>
                <Text style={styles.reportName}>{signal.label}</Text>
                <Text style={styles.reportMeta}>{signal.detail}</Text>
              </View>
              <Text style={signal.tone === 'red' ? styles.reportWarning : styles.reportProfit}>
                {formatPercent(signal.deltaRate)}
              </Text>
            </View>
          ))}
        </View>
      </View>

      <View style={styles.analyticsPanel}>
        <View style={styles.analyticsHeader}>
          <View>
            <Text style={styles.controlKicker}>Rentabilidad</Text>
            <Text style={styles.controlTitle}>Productos que mas caja generan</Text>
          </View>
        </View>
        {executiveBiReport.productCashGenerators.length === 0 ? (
          <Text style={styles.emptyInlineText}>Aun no hay ventas para calcular productos rentables.</Text>
        ) : (
          executiveBiReport.productCashGenerators.slice(0, 6).map((product) => (
            <View key={`bi-product-${product.productId}`} style={styles.reportLine}>
              <View style={styles.reportCopy}>
                <Text numberOfLines={1} style={styles.reportName}>{product.productName}</Text>
                <Text style={styles.reportMeta}>
                  {product.quantity} unidades · {formatPercent(product.revenueShare)} de ventas · margen {formatPercent(product.marginRate)}
                </Text>
              </View>
              <View style={styles.reportAmounts}>
                <Text style={styles.reportRevenue}>{formatCurrency(product.sales)}</Text>
                <Text style={styles.reportProfit}>{formatCurrency(product.grossProfit)}</Text>
              </View>
            </View>
          ))
        )}
      </View>

      <View style={styles.analyticsPanel}>
        <View style={styles.analyticsHeader}>
          <View>
            <Text style={styles.controlKicker}>Clientes</Text>
            <Text style={styles.controlTitle}>Rentabilidad por cliente</Text>
          </View>
        </View>
        {executiveBiReport.customerProfitability.length === 0 ? (
          <Text style={styles.emptyInlineText}>Aun no hay clientes para calcular rentabilidad.</Text>
        ) : (
          executiveBiReport.customerProfitability.slice(0, 6).map((customer) => (
            <View key={`bi-customer-${customer.customerPhone || customer.customerName}`} style={styles.reportLine}>
              <View style={styles.reportCopy}>
                <Text numberOfLines={1} style={styles.reportName}>{customer.customerName}</Text>
                <Text style={styles.reportMeta}>
                  {customer.orderCount} pedidos · ticket {formatCurrency(customer.averageTicket)} · margen {formatPercent(customer.marginRate)}
                </Text>
              </View>
              <View style={styles.reportAmounts}>
                <Text style={styles.reportRevenue}>{formatCurrency(customer.sales)}</Text>
                <Text style={styles.reportProfit}>{formatCurrency(customer.grossProfit)}</Text>
              </View>
            </View>
          ))
        )}
      </View>

      <View style={styles.analyticsPanel}>
        <View style={styles.analyticsHeader}>
          <View>
            <Text style={styles.controlKicker}>Cortes ejecutivos</Text>
            <Text style={styles.controlTitle}>Hora, tienda y categoria</Text>
          </View>
        </View>
        {executiveBiReport.salesByHour.slice(0, 6).map((hour) => (
          <View key={`bi-hour-${hour.key}`} style={styles.reportLine}>
            <View style={styles.reportCopy}>
              <Text style={styles.reportName}>{hour.label}</Text>
              <Text style={styles.reportMeta}>{hour.orderCount} pedidos · margen {formatPercent(hour.marginRate)}</Text>
            </View>
            <Text style={styles.reportRevenue}>{formatCurrency(hour.sales)}</Text>
          </View>
        ))}
        {executiveBiReport.salesByStore.slice(0, 4).map((store) => (
          <View key={`bi-store-${store.key}`} style={styles.reportLine}>
            <View style={styles.reportCopy}>
              <Text style={styles.reportName}>Sucursal {store.label}</Text>
              <Text style={styles.reportMeta}>{store.orderCount} pedidos · utilidad {formatCurrency(store.grossProfit)}</Text>
            </View>
            <Text style={styles.reportRevenue}>{formatCurrency(store.sales)}</Text>
          </View>
        ))}
        {executiveBiReport.salesByCategory.slice(0, 4).map((category) => (
          <View key={`bi-category-${category.key}`} style={styles.reportLine}>
            <View style={styles.reportCopy}>
              <Text style={styles.reportName}>Categoria {category.label}</Text>
              <Text style={styles.reportMeta}>{category.orderCount} lineas · margen {formatPercent(category.marginRate)}</Text>
            </View>
            <Text style={styles.reportRevenue}>{formatCurrency(category.sales)}</Text>
          </View>
        ))}
      </View>

      <View style={styles.analyticsPanel}>
        <View style={styles.analyticsHeader}>
          <View>
            <Text style={styles.controlKicker}>Observabilidad</Text>
            <Text style={styles.controlTitle}>Errores recientes</Text>
          </View>
        </View>
        {appErrorEvents.length > 0 ? (
          appErrorEvents.slice(0, 6).map((event) => (
            <View key={event.id} style={styles.backupRecordLine}>
              <View style={styles.backupRecordCopy}>
                <Text numberOfLines={1} style={styles.backupRecordTitle}>
                  {event.appSurface} - {event.action.replace(/_/g, ' ')}
                </Text>
                <Text numberOfLines={2} style={styles.backupRecordText}>
                  {event.message} - {event.screen || 'sin pantalla'} - {formatOrderDate(event.createdAt)}
                </Text>
              </View>
              <View style={styles.teamMemberRolePill}>
                <Text style={styles.teamMemberRoleText}>{event.severity}</Text>
              </View>
            </View>
          ))
        ) : (
          <EmptyAdminState title="Sin errores recientes" text="Los fallos de cliente y admin apareceran aqui para soporte." />
        )}
      </View>

      {reportSnapshot ? (
        <>
          <View style={styles.reportFreshnessPanel}>
            <Clock3 color="#0f766e" size={16} strokeWidth={2.5} />
            <Text style={styles.reportFreshnessText}>
              Generado {reportGeneratedAt ? formatOrderDate(reportGeneratedAt) : 'ahora'}
            </Text>
          </View>
          <AdminMetricGrid
            items={[
              {
                icon: <DollarSign color="#0f766e" size={20} />,
                label: 'Ventas',
                value: formatCurrency(reportSnapshot.totalSales),
              },
              {
                icon: <TrendingUp color="#2563eb" size={20} />,
                label: 'Utilidad bruta',
                value: formatCurrency(reportSnapshot.grossProfit),
              },
              {
                icon: <DollarSign color="#b42318" size={20} />,
                label: 'Gastos',
                value: formatCurrency(reportSnapshot.operatingExpenses),
              },
              {
                icon: <TrendingUp color="#0f766e" size={20} />,
                label: 'Utilidad neta',
                value: formatCurrency(reportSnapshot.netProfit),
              },
              {
                icon: <ShoppingBag color="#7c2d12" size={20} />,
                label: 'Costo merc.',
                value: formatCurrency(reportSnapshot.merchandiseCost),
              },
              {
                icon: <BarChart3 color="#7c3aed" size={20} />,
                label: 'Margen',
                value: formatPercent(reportSnapshot.marginRate),
              },
              {
                icon: <CreditCard color="#b45309" size={20} />,
                label: 'Ticket prom.',
                value: formatCurrency(reportSnapshot.averageTicket),
              },
              {
                icon: <ShoppingBag color="#0f172a" size={20} />,
                label: 'Pedidos',
                value: String(reportSnapshot.orders.length),
              },
            ]}
          />

          <View style={styles.analyticsPanel}>
            <View style={styles.analyticsHeader}>
              <View>
                <Text style={styles.controlKicker}>Contabilidad</Text>
                <Text style={styles.controlTitle}>Reporte mensual {reportSnapshot.accountingMonthlyReport.monthKey}</Text>
              </View>
            </View>
            <View style={styles.reportLine}>
              <View style={styles.reportCopy}>
                <Text style={styles.reportName}>Ventas, compras y gastos</Text>
                <Text style={styles.reportMeta}>
                  {reportSnapshot.accountingMonthlyReport.orderCount} pedidos · {reportSnapshot.accountingMonthlyReport.purchaseCount} compras recibidas
                </Text>
              </View>
              <View style={styles.reportAmounts}>
                <Text style={styles.reportRevenue}>{formatCurrency(reportSnapshot.accountingMonthlyReport.sales)}</Text>
                <Text style={styles.reportProfit}>
                  neta {formatCurrency(reportSnapshot.accountingMonthlyReport.netProfit)}
                </Text>
              </View>
            </View>
            <View style={styles.reportLine}>
              <View style={styles.reportCopy}>
                <Text style={styles.reportName}>Compras pagadas</Text>
                <Text style={styles.reportMeta}>Flujo despues de compras y gastos</Text>
              </View>
              <View style={styles.reportAmounts}>
                <Text style={styles.reportWarning}>{formatCurrency(reportSnapshot.accountingMonthlyReport.paidPurchases)}</Text>
                <Text style={styles.reportProfit}>
                  {formatCurrency(reportSnapshot.accountingMonthlyReport.cashFlowAfterPurchases)}
                </Text>
              </View>
            </View>
          </View>

          <View style={styles.analyticsPanel}>
            <View style={styles.analyticsHeader}>
              <View>
                <Text style={styles.controlKicker}>Periodo</Text>
                <Text style={styles.controlTitle}>Ganancia por dia, semana y mes</Text>
              </View>
            </View>
            {reportSnapshot.periodSummaries.map((period) => (
              <View key={period.key} style={styles.reportLine}>
                <View style={styles.reportCopy}>
                  <Text style={styles.reportName}>{period.label}</Text>
                  <Text style={styles.reportMeta}>
                    {period.orderCount} pedidos · ventas {formatCurrency(period.sales)} · costo {formatCurrency(period.cost)}
                  </Text>
                </View>
                <View style={styles.reportAmounts}>
                  <Text style={styles.reportRevenue}>{formatPercent(period.marginRate)}</Text>
                  <Text style={styles.reportProfit}>{formatCurrency(period.profit)}</Text>
                </View>
              </View>
            ))}
          </View>

          <ReportProductsPanel products={reportSnapshot.products} />

          <View style={styles.analyticsPanel}>
            <View style={styles.analyticsHeader}>
              <View>
                <Text style={styles.controlKicker}>Alertas</Text>
                <Text style={styles.controlTitle}>Alta venta con bajo margen</Text>
              </View>
            </View>
            {reportSnapshot.lowMarginProducts.length === 0 ? (
              <Text style={styles.emptyInlineText}>No hay alertas de margen bajo en este rango.</Text>
            ) : (
              reportSnapshot.lowMarginProducts.slice(0, 6).map((product) => (
                <View key={product.productId} style={styles.reportLine}>
                  <View style={styles.reportCopy}>
                    <Text numberOfLines={1} style={styles.reportName}>{product.name}</Text>
                    <Text style={styles.reportMeta}>
                      {product.quantity} unidades · margen {formatPercent(product.marginRate)}
                    </Text>
                  </View>
                  <View style={styles.reportAmounts}>
                    <Text style={styles.reportRevenue}>{formatCurrency(product.revenue)}</Text>
                    <Text style={styles.reportWarning}>{formatCurrency(product.profit)}</Text>
                  </View>
                </View>
              ))
            )}
          </View>

          <View style={styles.analyticsPanel}>
            <View style={styles.analyticsHeader}>
              <View>
                <Text style={styles.controlKicker}>Caja</Text>
                <Text style={styles.controlTitle}>Efectivo vs compras pagadas</Text>
              </View>
            </View>
            <View style={styles.reportLine}>
              <View style={styles.reportCopy}>
                <Text style={styles.reportName}>Efectivo esperado</Text>
                <Text style={styles.reportMeta}>{reportSnapshot.cashVsPurchases.pendingCashOrders} pedidos por cobrar</Text>
              </View>
              <Text style={styles.reportRevenue}>{formatCurrency(reportSnapshot.cashVsPurchases.expectedCash)}</Text>
            </View>
            <View style={styles.reportLine}>
              <View style={styles.reportCopy}>
                <Text style={styles.reportName}>Compras pagadas</Text>
                <Text style={styles.reportMeta}>{reportSnapshot.cashVsPurchases.receivedPurchaseCount} compras recibidas</Text>
              </View>
              <Text style={styles.reportWarning}>{formatCurrency(reportSnapshot.cashVsPurchases.paidPurchases)}</Text>
            </View>
            <View style={styles.reportLine}>
              <View style={styles.reportCopy}>
                <Text style={styles.reportName}>Saldo operativo</Text>
                <Text style={styles.reportMeta}>Efectivo esperado menos compras</Text>
              </View>
              <Text style={styles.reportProfit}>{formatCurrency(reportSnapshot.cashVsPurchases.netCashAfterPurchases)}</Text>
            </View>
          </View>

          <View style={styles.analyticsPanel}>
            <View style={styles.analyticsHeader}>
              <View>
                <Text style={styles.controlKicker}>Pedidos</Text>
                <Text style={styles.controlTitle}>Ganancia por pedido</Text>
              </View>
            </View>
            {reportSnapshot.orderProfits.length === 0 ? (
              <Text style={styles.emptyInlineText}>Aun no hay pedidos para calcular.</Text>
            ) : (
              reportSnapshot.orderProfits.slice(0, 8).map((order) => (
                <View key={order.id} style={styles.reportLine}>
                  <View style={styles.reportCopy}>
                    <Text numberOfLines={1} style={styles.reportName}>{order.id} · {order.customerName}</Text>
                    <Text style={styles.reportMeta}>
                      {formatOrderDate(order.createdAt)} · costo {formatCurrency(order.cost)} · margen {formatPercent(order.marginRate)}
                    </Text>
                  </View>
                  <View style={styles.reportAmounts}>
                    <Text style={styles.reportRevenue}>{formatCurrency(order.sales)}</Text>
                    <Text style={styles.reportProfit}>{formatCurrency(order.profit)}</Text>
                  </View>
                </View>
              ))
            )}
          </View>

          <PaymentSummaryPanel payments={paymentSummary} />
          <OrderCalendarPanel days={reportSnapshot.calendar} />
        </>
      ) : (
        <EmptyAdminState title="Reporte sin generar" text="Ajusta filtros y genera el reporte solo cuando lo necesites." />
      )}
    </ScrollView>
    )
  );
}
