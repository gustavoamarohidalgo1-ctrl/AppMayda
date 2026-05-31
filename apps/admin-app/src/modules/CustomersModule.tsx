import type { ComponentType, Dispatch, SetStateAction } from 'react';
import { Pressable, Text } from 'react-native';
import type { ScrollView, View } from 'react-native';
import type { MessageCircle } from 'lucide-react-native';

import { FilterChipRow, formatCurrency } from '@appmayda/shared/admin';
import { SearchBar } from '@appmayda/shared/admin';
import { SectionHeader } from '@appmayda/shared/components/ui';
import { ControlItem } from '../components/common/AdminCommon';
import type { AdminStyles, CustomerInsight, CustomerSegmentFilter } from '../types/admin';
import type { CustomerCrmStats, CustomerLoyaltyActionReport, CustomerProfitabilityReport, PostSaleExperienceReport, WhatsappCampaignAssistantReport } from '@appmayda/shared/admin';

const formatPercent = (value: number) => `${Math.round(value * 100)}%`;

export type CustomersModuleProps = {
  campaignCustomers: CustomerInsight[];
  contactCustomer: (customer: CustomerInsight) => void;
  customerCrmStats: CustomerCrmStats;
  CustomerCard: ComponentType<{
    customer: CustomerInsight;
    onBirthdayPromotion: (customer: CustomerInsight) => void;
    onContact: (customer: CustomerInsight) => void;
    onReferral: (customer: CustomerInsight) => void;
    onSaveBirthday: (birthDate: string) => void;
    onSaveNote: (note: string) => void;
  }>;
  customerInsights: CustomerInsight[];
  customerLoyaltyActionReport: CustomerLoyaltyActionReport;
  customerProfitabilityReport: CustomerProfitabilityReport;
  whatsappCampaignAssistantReport: WhatsappCampaignAssistantReport;
  postSaleExperienceReport: PostSaleExperienceReport;
  customerSearchTerm: string;
  customerSegmentFilter: CustomerSegmentFilter;
  EmptyAdminState: ComponentType<{ text: string; title: string }>;
  filteredCustomers: CustomerInsight[];
  MessageCircle: typeof MessageCircle;
  saveCustomerBirthdayDate: (customer: CustomerInsight, birthDate: string) => void;
  saveCustomerInsightNote: (customer: CustomerInsight, note: string) => void;
  ScrollView: typeof ScrollView;
  setCustomerSearchTerm: Dispatch<SetStateAction<string>>;
  setCustomerSegmentFilter: Dispatch<SetStateAction<CustomerSegmentFilter>>;
  sendBirthdayPromotion: (customer: CustomerInsight) => void;
  shareCustomerReferral: (customer: CustomerInsight) => void;
  startCustomerCampaign: () => void;
  styles: AdminStyles;
  View: typeof View;
};

function LoyaltyActionPanel({
  actionReport,
  MessageCircleIcon,
  onContactPhone,
  styles,
  ViewComponent,
}: {
  actionReport: CustomerLoyaltyActionReport;
  MessageCircleIcon: typeof MessageCircle;
  onContactPhone: (phone: string) => void;
  styles: AdminStyles;
  ViewComponent: typeof View;
}) {
  return (
    <ViewComponent style={styles.analyticsPanel}>
      <ViewComponent style={styles.analyticsHeader}>
        <ViewComponent>
          <Text style={styles.controlKicker}>Fidelizacion</Text>
          <Text style={styles.controlTitle}>Acciones personalizadas</Text>
        </ViewComponent>
        <Text style={styles.healthStatusText}>{actionReport.summary.totalActions}</Text>
      </ViewComponent>

      <ViewComponent style={styles.customerStatsGrid}>
        <ControlItem label="Acciones" value={String(actionReport.summary.totalActions)} tone="dark" />
        <ControlItem label="Cupones" value={String(actionReport.summary.couponActions)} tone="green" />
        <ControlItem label="Cumples" value={String(actionReport.summary.birthdayActions)} tone="blue" />
        <ControlItem label="Recompras" value={String(actionReport.summary.reorderActions)} tone="green" />
      </ViewComponent>

      <ViewComponent style={styles.diagnosticsList}>
        {actionReport.segments.map((segment) => (
          <ViewComponent key={`loyalty-segment-${segment.segment}`} style={styles.reportLine}>
            <ViewComponent style={styles.reportCopy}>
              <Text style={styles.reportName}>{segment.label}</Text>
              <Text style={styles.reportMeta}>
                {segment.customerCount} clientes · {segment.actionCount} acciones
              </Text>
            </ViewComponent>
            <Text style={styles.reportRevenue}>{formatCurrency(segment.averageSpent)}</Text>
          </ViewComponent>
        ))}
      </ViewComponent>

      {actionReport.actions.length > 0 ? (
        <ViewComponent style={styles.customerCampaignList}>
          {actionReport.actions.slice(0, 6).map((action) => (
            <ViewComponent key={`loyalty-action-${action.phone}-${action.actionType}`} style={styles.customerCampaignLine}>
              <ViewComponent style={styles.reportCopy}>
                <Text numberOfLines={1} style={styles.reportName}>{action.name}</Text>
                <Text style={styles.reportMeta}>
                  {action.title} · {action.couponCode ? `${action.couponCode.toUpperCase()} · ` : ''}{action.detail}
                </Text>
                {action.suggestedProducts.length > 0 ? (
                  <Text style={styles.reportMeta}>{action.suggestedProducts.join(', ')}</Text>
                ) : null}
              </ViewComponent>
              <Pressable style={styles.notificationActionButton} onPress={() => onContactPhone(action.phone)}>
                <MessageCircleIcon color="#0f766e" size={14} strokeWidth={2.5} />
                <Text style={styles.notificationActionText}>Abrir</Text>
              </Pressable>
            </ViewComponent>
          ))}
        </ViewComponent>
      ) : (
        <Text style={styles.emptyInlineText}>No hay acciones de fidelizacion pendientes.</Text>
      )}
    </ViewComponent>
  );
}

function SmartWhatsappCampaignPanel({
  MessageCircleIcon,
  onContactPhone,
  report,
  styles,
  ViewComponent,
}: {
  MessageCircleIcon: typeof MessageCircle;
  onContactPhone: (phone: string) => void;
  report: WhatsappCampaignAssistantReport;
  styles: AdminStyles;
  ViewComponent: typeof View;
}) {
  const actionLabel: Record<WhatsappCampaignAssistantReport['lines'][number]['actionType'], string> = {
    birthday: 'cumple',
    coupon: 'cupon',
    recovery: 'inactivo',
    referral: 'referido',
    reorder: 'recompra',
    vip: 'alto valor',
  };

  return (
    <ViewComponent style={styles.analyticsPanel} testID="admin-smart-whatsapp-campaigns">
      <ViewComponent style={styles.analyticsHeader}>
        <ViewComponent>
          <Text style={styles.controlKicker}>Campanas WhatsApp inteligentes</Text>
          <Text style={styles.controlTitle}>Inactivos, cumples, recompra y margen protegido</Text>
        </ViewComponent>
        <MessageCircleIcon color={report.summary.marginProtectedCount > 0 ? '#0f766e' : '#b45309'} size={22} strokeWidth={2.5} />
      </ViewComponent>

      <ViewComponent style={styles.customerStatsGrid}>
        <ControlItem label="Campanas" value={String(report.summary.totalCount)} tone="dark" />
        <ControlItem label="Margen OK" value={String(report.summary.marginProtectedCount)} tone="green" />
        <ControlItem label="Inactivos" value={String(report.summary.inactiveCount)} tone="red" />
        <ControlItem label="Cumples" value={String(report.summary.birthdayCount)} tone="blue" />
        <ControlItem label="Recompra" value={String(report.summary.reorderCount)} tone="green" />
        <ControlItem label="Alto valor" value={String(report.summary.highValueCount)} tone="dark" />
      </ViewComponent>

      {report.lines.length > 0 ? (
        <ViewComponent style={styles.customerCampaignList}>
          {report.lines.slice(0, 7).map((line) => (
            <ViewComponent key={`smart-wa-${line.phone}-${line.actionType}`} style={styles.customerCampaignLine}>
              <ViewComponent style={styles.reportCopy}>
                <Text numberOfLines={1} style={styles.reportName}>{line.customerName}</Text>
                <Text style={styles.reportMeta}>
                  {actionLabel[line.actionType]} · {line.marginProtected ? 'margen protegido' : 'revisar margen'}{line.couponCode ? ` · ${line.couponCode}` : ''}
                </Text>
                <Text style={styles.reportMeta}>{line.reason}</Text>
                {line.suggestedProducts.length > 0 ? (
                  <Text style={styles.reportMeta}>{line.suggestedProducts.join(', ')}</Text>
                ) : null}
              </ViewComponent>
              <Pressable style={styles.notificationActionButton} onPress={() => onContactPhone(line.phone)}>
                <MessageCircleIcon color="#0f766e" size={14} strokeWidth={2.5} />
                <Text style={styles.notificationActionText}>WhatsApp</Text>
              </Pressable>
            </ViewComponent>
          ))}
        </ViewComponent>
      ) : (
        <Text style={styles.emptyInlineText}>No hay campanas inteligentes listas para enviar.</Text>
      )}
    </ViewComponent>
  );
}

function CustomerProfitabilityPanel({
  report,
  styles,
  ViewComponent,
}: {
  report: CustomerProfitabilityReport;
  styles: AdminStyles;
  ViewComponent: typeof View;
}) {
  const topSegment = report.segments[0];

  return (
    <ViewComponent style={styles.analyticsPanel} testID="admin-customer-profitability-engine">
      <ViewComponent style={styles.analyticsHeader}>
        <ViewComponent>
          <Text style={styles.controlKicker}>Rentabilidad cliente</Text>
          <Text style={styles.controlTitle}>Margen real por cliente y segmento</Text>
        </ViewComponent>
        <Text style={styles.healthStatusText}>{formatPercent(report.summary.averageMarginRate)}</Text>
      </ViewComponent>

      <ViewComponent style={styles.customerStatsGrid}>
        <ControlItem label="Clientes" value={String(report.summary.customerCount)} tone="dark" />
        <ControlItem label="Rentables" value={String(report.summary.profitableCustomerCount)} tone="green" />
        <ControlItem label="Riesgo" value={String(report.summary.atRiskCustomerCount)} tone="red" />
        <ControlItem label="Margen" value={formatCurrency(report.summary.totalRealMargin)} tone="green" />
        <ControlItem label="Descuentos" value={formatCurrency(report.summary.discountAmount)} tone="blue" />
        <ControlItem label="Valor futuro" value={formatCurrency(report.summary.futureValueEstimate)} tone="dark" />
      </ViewComponent>

      {topSegment ? (
        <ViewComponent style={styles.diagnosticsList}>
          {report.segments.slice(0, 4).map((segment) => (
            <ViewComponent key={`profit-segment-${segment.segment}`} style={styles.reportLine}>
              <ViewComponent style={styles.reportCopy}>
                <Text style={styles.reportName}>{segment.segmentLabel}</Text>
                <Text style={styles.reportMeta}>
                  {segment.customerCount} clientes · ticket {formatCurrency(segment.averageTicket)} · margen {formatPercent(segment.marginRate)}
                </Text>
              </ViewComponent>
              <Text style={styles.reportRevenue}>{formatCurrency(segment.realMargin)}</Text>
            </ViewComponent>
          ))}
        </ViewComponent>
      ) : (
        <Text style={styles.emptyInlineText}>Aun no hay ventas suficientes para calcular rentabilidad.</Text>
      )}

      {report.customers.length > 0 ? (
        <ViewComponent style={styles.customerCampaignList}>
          {report.customers.slice(0, 5).map((customer) => (
            <ViewComponent key={`profit-customer-${customer.phone}`} style={styles.customerCampaignLine}>
              <ViewComponent style={styles.reportCopy}>
                <Text numberOfLines={1} style={styles.reportName}>{customer.name}</Text>
                <Text style={styles.reportMeta}>
                  {customer.segmentLabel} · margen {formatPercent(customer.realMarginRate)} · {customer.frequencyLabel}
                </Text>
                <Text style={styles.reportMeta}>{customer.recommendation}</Text>
              </ViewComponent>
              <Text style={customer.risk === 'red' ? styles.reportWarning : styles.reportRevenue}>
                {formatCurrency(customer.realMargin)}
              </Text>
            </ViewComponent>
          ))}
        </ViewComponent>
      ) : null}
    </ViewComponent>
  );
}

function PostSaleExperiencePanel({
  MessageCircleIcon,
  onContactPhone,
  report,
  styles,
  ViewComponent,
}: {
  MessageCircleIcon: typeof MessageCircle;
  onContactPhone: (phone: string) => void;
  report: PostSaleExperienceReport;
  styles: AdminStyles;
  ViewComponent: typeof View;
}) {
  const statusLabel: Record<PostSaleExperienceReport['customers'][number]['status'], string> = {
    at_risk: 'riesgo',
    healthy: 'sano',
    lost: 'perdido',
    recovered: 'recuperado',
  };
  const formatHours = (value: number | null) => (value === null ? 's/d' : `${value}h`);

  return (
    <ViewComponent style={styles.analyticsPanel} testID="admin-post-sale-experience">
      <ViewComponent style={styles.analyticsHeader}>
        <ViewComponent>
          <Text style={styles.controlKicker}>Experiencia postventa</Text>
          <Text style={styles.controlTitle}>Reclamos, demoras y recompra</Text>
        </ViewComponent>
        <Text style={styles.healthStatusText}>{report.summary.recoveredCount}</Text>
      </ViewComponent>

      <ViewComponent style={styles.customerStatsGrid}>
        <ControlItem label="Clientes" value={String(report.summary.customerCount)} tone="dark" />
        <ControlItem label="Riesgo" value={String(report.summary.atRiskCount)} tone="red" />
        <ControlItem label="Recuper." value={String(report.summary.recoveredCount)} tone="green" />
        <ControlItem label="Perdidos" value={String(report.summary.lostCount)} tone="red" />
        <ControlItem label="Reclamos" value={String(report.summary.claimCount)} tone="blue" />
        <ControlItem label="Resp." value={formatHours(report.summary.averageResponseHours)} tone="dark" />
      </ViewComponent>

      {report.customers.length > 0 ? (
        <ViewComponent style={styles.customerCampaignList}>
          {report.customers.slice(0, 6).map((customer) => (
            <ViewComponent key={`post-sale-${customer.customerPhone}`} style={styles.customerCampaignLine}>
              <ViewComponent style={styles.reportCopy}>
                <Text numberOfLines={1} style={styles.reportName}>{customer.customerName}</Text>
                <Text style={styles.reportMeta}>
                  {statusLabel[customer.status]} · score {customer.satisfactionScore} · resp. {formatHours(customer.responseHours)}
                </Text>
                <Text style={styles.reportMeta}>
                  reclamos {customer.claimCount} · demoras {customer.delayedOrderCount} · cambios {customer.substitutionCount} · pagos {customer.paymentIssueCount}
                </Text>
                <Text style={styles.reportMeta}>{customer.recommendation}</Text>
              </ViewComponent>
              <Pressable style={styles.notificationActionButton} onPress={() => onContactPhone(customer.customerPhone)}>
                <MessageCircleIcon color="#0f766e" size={14} strokeWidth={2.5} />
                <Text style={styles.notificationActionText}>Abrir</Text>
              </Pressable>
            </ViewComponent>
          ))}
        </ViewComponent>
      ) : (
        <Text style={styles.emptyInlineText}>Aun no hay senales postventa para medir experiencia.</Text>
      )}
    </ViewComponent>
  );
}

export function CustomersModule(props: CustomersModuleProps) {
  const {
    campaignCustomers,
    contactCustomer,
    customerCrmStats,
    CustomerCard,
    customerInsights,
    customerLoyaltyActionReport,
    customerProfitabilityReport,
    whatsappCampaignAssistantReport,
    postSaleExperienceReport,
    customerSearchTerm,
    customerSegmentFilter,
    EmptyAdminState,
    filteredCustomers,
    MessageCircle,
    saveCustomerBirthdayDate,
    saveCustomerInsightNote,
    ScrollView,
    setCustomerSearchTerm,
    setCustomerSegmentFilter,
    sendBirthdayPromotion,
    shareCustomerReferral,
    startCustomerCampaign,
    styles,
    View,
  } = props;
  const contactCustomerByPhone = (phone: string) => {
    const customer = customerInsights.find((item) => item.phone === phone);

    if (customer) {
      contactCustomer(customer);
    }
  };

  return (
    <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
      <SectionHeader
        title="Clientes"
        caption={`${customerInsights.length} clientes identificados`}
        containerStyle={styles.sectionHeader}
        titleStyle={styles.sectionTitle}
        captionStyle={styles.sectionCaption}
        action={<MessageCircle color="#0f766e" size={22} strokeWidth={2.5} />}
      />

      <SearchBar
        placeholder="Buscar cliente o telefono"
        value={customerSearchTerm}
        containerStyle={styles.searchBox}
        inputStyle={styles.searchInput}
        onChangeText={setCustomerSearchTerm}
      />

      <View style={styles.analyticsPanel}>
        <View style={styles.analyticsHeader}>
          <View>
            <Text style={styles.controlKicker}>CRM</Text>
            <Text style={styles.controlTitle}>Recordatorios y campanas</Text>
          </View>
          <Pressable style={styles.notificationActionButton} onPress={startCustomerCampaign}>
            <MessageCircle color="#0f766e" size={14} strokeWidth={2.5} />
            <Text style={styles.notificationActionText}>Campana WhatsApp</Text>
          </Pressable>
        </View>
        <View style={styles.customerStatsGrid}>
          <ControlItem label="Clientes" value={String(customerCrmStats.totalCustomers)} tone="dark" />
          <ControlItem label="Recordar" value={String(customerCrmStats.needsFollowUp)} tone="red" />
          <ControlItem label="Alto valor" value={String(customerCrmStats.highValueCustomers)} tone="green" />
          <ControlItem label="Campana" value={String(customerCrmStats.campaignCandidates)} tone="blue" />
          <ControlItem label="Puntos" value={String(customerCrmStats.loyaltyPoints)} tone="blue" />
          <ControlItem label="Cupones" value={String(customerCrmStats.loyaltyCoupons)} tone="green" />
          <ControlItem label="Cumples" value={String(customerCrmStats.activeBirthdayPromotions)} tone="dark" />
          <ControlItem label="Referidos" value={String(customerCrmStats.referralCandidates)} tone="green" />
        </View>
        {campaignCustomers.length > 0 ? (
          <View style={styles.customerCampaignList}>
            {campaignCustomers.slice(0, 5).map((customer) => (
              <View key={`campaign-${customer.phone}`} style={styles.customerCampaignLine}>
                <View style={styles.reportCopy}>
                  <Text numberOfLines={1} style={styles.reportName}>{customer.name}</Text>
                  <Text style={styles.reportMeta}>{customer.campaignReason} · {customer.phone}</Text>
                </View>
                <Pressable style={styles.notificationActionButton} onPress={() => contactCustomer(customer)}>
                  <MessageCircle color="#0f766e" size={14} strokeWidth={2.5} />
                  <Text style={styles.notificationActionText}>Abrir</Text>
                </Pressable>
              </View>
            ))}
          </View>
        ) : (
          <Text style={styles.emptyInlineText}>No hay clientes pendientes para campana.</Text>
        )}
      </View>

      <SmartWhatsappCampaignPanel
        MessageCircleIcon={MessageCircle}
        report={whatsappCampaignAssistantReport}
        styles={styles}
        ViewComponent={View}
        onContactPhone={contactCustomerByPhone}
      />

      <LoyaltyActionPanel
        actionReport={customerLoyaltyActionReport}
        MessageCircleIcon={MessageCircle}
        styles={styles}
        ViewComponent={View}
        onContactPhone={contactCustomerByPhone}
      />

      <CustomerProfitabilityPanel report={customerProfitabilityReport} styles={styles} ViewComponent={View} />

      <PostSaleExperiencePanel
        MessageCircleIcon={MessageCircle}
        report={postSaleExperienceReport}
        styles={styles}
        ViewComponent={View}
        onContactPhone={contactCustomerByPhone}
      />

      <FilterChipRow<CustomerSegmentFilter>
        contentContainerStyle={styles.filterRow}
        items={[
          { label: 'Todos', meta: String(customerInsights.length), value: 'all' },
          {
            label: 'Nuevos',
            meta: String(customerCrmStats.newCustomers),
            value: 'nuevo',
          },
          {
            label: 'Frecuentes',
            meta: String(customerCrmStats.frequentCustomers),
            value: 'frecuente',
          },
          {
            label: 'Alto valor',
            meta: String(customerCrmStats.highValueCustomers),
            value: 'alto_valor',
          },
          {
            label: 'Inactivos',
            meta: String(customerCrmStats.inactiveCustomers),
            value: 'inactivo',
          },
          {
            label: 'Recordar',
            meta: String(customerCrmStats.needsFollowUp),
            value: 'recordatorio',
          },
        ]}
        selectedValue={customerSegmentFilter}
        onSelect={setCustomerSegmentFilter}
      />

      <View style={styles.listStack}>
        {filteredCustomers.length > 0 ? (
          filteredCustomers.map((customer) => (
            <CustomerCard
              key={customer.phone}
              customer={customer}
              onBirthdayPromotion={sendBirthdayPromotion}
              onContact={contactCustomer}
              onReferral={shareCustomerReferral}
              onSaveBirthday={(birthDate) => saveCustomerBirthdayDate(customer, birthDate)}
              onSaveNote={(note) => saveCustomerInsightNote(customer, note)}
            />
          ))
        ) : (
          <EmptyAdminState title="Sin clientes" text="No hay clientes dentro del segmento o busqueda seleccionada." />
        )}
      </View>
    </ScrollView>
  );
}
