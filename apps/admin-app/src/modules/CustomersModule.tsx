import type { ComponentType, Dispatch, SetStateAction } from 'react';
import { Pressable, Text } from 'react-native';
import type { ScrollView, View } from 'react-native';
import type { MessageCircle } from 'lucide-react-native';

import { FilterChipRow } from '@appmayda/shared/admin';
import { SearchBar } from '@appmayda/shared/admin';
import { SectionHeader } from '@appmayda/shared/components/ui';
import { ControlItem } from '../components/common/AdminCommon';
import type { AdminStyles, CustomerInsight, CustomerSegmentFilter } from '../types/admin';
import type { CustomerCrmStats } from '@appmayda/shared/admin';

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

export function CustomersModule(props: CustomersModuleProps) {
  const {
    campaignCustomers,
    contactCustomer,
    customerCrmStats,
    CustomerCard,
    customerInsights,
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
