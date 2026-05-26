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
import type { AdminReportDay, AdminReportProduct, AdminReportSnapshot } from '@appmayda/shared/admin';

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
  DollarSign: typeof DollarSign;
  Download: typeof Download;
  EmptyAdminState: ComponentType<{ text: string; title: string }>;
  exportReport: () => void;
  formatCurrency: (value: number) => string;
  formatOrderDate: (value: string) => string;
  generateReportSnapshot: () => void;
  OrderCalendarPanel: ComponentType<{ days: AdminReportDay[] }>;
  paymentSummary: PaymentSummary[];
  PaymentSummaryPanel: ComponentType<{ payments: PaymentSummary[] }>;
  Pressable: typeof Pressable;
  profitMargin: string;
  reportEndDate: string;
  reportGeneratedAt: string | null;
  ReportProductsPanel: ComponentType<{ products: AdminReportProduct[] }>;
  reportSnapshot: AdminReportSnapshot | null;
  reportStartDate: string;
  ScrollView: typeof ScrollView;
  setReportEndDate: Dispatch<SetStateAction<string>>;
  setReportStartDate: Dispatch<SetStateAction<string>>;
  ShoppingBag: typeof ShoppingBag;
  styles: AdminStyles;
  Text: typeof Text;
  TrendingUp: typeof TrendingUp;
  updateProfitMargin: (value: string) => void;
  View: typeof View;
};

export function ReportsModule(props: ReportsModuleProps) {
  const {
    AdminField,
    appErrorEvents,
    auditEvents,
    AuditTrailPanel,
    BarChart3,
    canViewReports,
    Clock3,
    CreditCard,
    DollarSign,
    Download,
    EmptyAdminState,
    exportReport,
    formatCurrency,
    formatOrderDate,
    generateReportSnapshot,
    OrderCalendarPanel,
    paymentSummary,
    PaymentSummaryPanel,
    Pressable,
    profitMargin,
    reportEndDate,
    reportGeneratedAt,
    ReportProductsPanel,
    reportSnapshot,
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
        <Pressable style={styles.primaryButton} onPress={generateReportSnapshot}>
          <BarChart3 color="#ffffff" size={17} strokeWidth={2.7} />
          <Text style={styles.primaryButtonText}>Generar reporte</Text>
        </Pressable>
      </View>

      <AuditTrailPanel events={auditEvents} title="Auditoria filtrable" />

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
