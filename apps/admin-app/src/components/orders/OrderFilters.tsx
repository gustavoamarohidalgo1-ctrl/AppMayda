import { Pressable, ScrollView, Text, View } from 'react-native';
import { Filter } from 'lucide-react-native';

import type { AdminOrderDateFilter, AdminTeamMember } from '@appmayda/shared/admin';
import { styles } from '../../styles/adminStyles';

export function OrderExtraFiltersPanel({
  courierFilter,
  couriers,
  dateFilter,
  onSelectCourier,
  onSelectDate,
}: {
  courierFilter: string;
  couriers: AdminTeamMember[];
  dateFilter: AdminOrderDateFilter;
  onSelectCourier: (value: string) => void;
  onSelectDate: (value: AdminOrderDateFilter) => void;
}) {
  const dateOptions: Array<{ label: string; value: AdminOrderDateFilter }> = [
    { label: 'Cualquier fecha', value: 'all' },
    { label: 'Hoy', value: 'today' },
    { label: 'Esta semana', value: 'week' },
  ];

  return (
    <View style={styles.extraFiltersPanel}>
      <View style={styles.productSortHeader}>
        <Filter color="#0f172a" size={18} strokeWidth={2.5} />
        <Text style={styles.productSortTitle}>Filtros operativos</Text>
      </View>

      <Text style={styles.orderOpsLabel}>Fecha</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.productSortRow}>
        {dateOptions.map((option) => (
          <Pressable
            key={option.value}
            style={[styles.productSortChip, dateFilter === option.value && styles.productSortChipActive]}
            onPress={() => onSelectDate(option.value)}
          >
            <Text style={[styles.productSortChipText, dateFilter === option.value && styles.productSortChipTextActive]}>
              {option.label}
            </Text>
          </Pressable>
        ))}
      </ScrollView>

      <Text style={styles.orderOpsLabel}>Repartidor</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.productSortRow}>
        <Pressable
          style={[styles.productSortChip, courierFilter === 'all' && styles.productSortChipActive]}
          onPress={() => onSelectCourier('all')}
        >
          <Text style={[styles.productSortChipText, courierFilter === 'all' && styles.productSortChipTextActive]}>
            Todos
          </Text>
        </Pressable>
        <Pressable
          style={[styles.productSortChip, courierFilter === 'unassigned' && styles.productSortChipActive]}
          onPress={() => onSelectCourier('unassigned')}
        >
          <Text style={[styles.productSortChipText, courierFilter === 'unassigned' && styles.productSortChipTextActive]}>
            Sin asignar
          </Text>
        </Pressable>
        {couriers.map((courier) => (
          <Pressable
            key={`filter-${courier.email}`}
            style={[styles.productSortChip, courierFilter === courier.email && styles.productSortChipActive]}
            onPress={() => onSelectCourier(courier.email)}
          >
            <Text style={[styles.productSortChipText, courierFilter === courier.email && styles.productSortChipTextActive]}>
              {courier.email.split('@')[0]}
            </Text>
          </Pressable>
        ))}
      </ScrollView>
    </View>
  );
}
