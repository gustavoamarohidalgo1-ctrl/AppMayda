import { StyleSheet, type StyleProp, type ViewStyle } from 'react-native';

import type { AdminOrderFilter } from '../../utils/adminPerformance';
import { FilterChipRow, type FilterChipRowItem } from '../shared/FilterChipRow';
import { AppPanel } from '../ui';

export function OrderStatusFilters({
  contentContainerStyle,
  items,
  onSelect,
  selectedFilter,
}: {
  contentContainerStyle?: StyleProp<ViewStyle>;
  items: Array<FilterChipRowItem<AdminOrderFilter>>;
  onSelect: (filter: AdminOrderFilter) => void;
  selectedFilter: AdminOrderFilter;
}) {
  return (
    <AppPanel variant="surface" style={styles.panel}>
      <FilterChipRow
        items={items}
        selectedValue={selectedFilter}
        contentContainerStyle={contentContainerStyle}
        onSelect={onSelect}
      />
    </AppPanel>
  );
}

const styles = StyleSheet.create({
  panel: {
    borderWidth: 0,
    padding: 0,
  },
});
