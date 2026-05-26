import type { ReactNode } from 'react';
import { StyleSheet } from 'react-native';

import { AppPanel, StatTile } from '../ui';

export type AdminMetricGridItem = {
  icon: ReactNode;
  label: string;
  value: string;
};

export function AdminMetricGrid({ items }: { items: AdminMetricGridItem[] }) {
  return (
    <AppPanel variant="surface" style={styles.grid}>
      {items.map((item) => (
        <StatTile key={item.label} icon={item.icon} label={item.label} value={item.value} />
      ))}
    </AppPanel>
  );
}

const styles = StyleSheet.create({
  grid: {
    borderWidth: 0,
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    marginBottom: 16,
    padding: 0,
  },
});
