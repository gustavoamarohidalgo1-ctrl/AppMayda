import { Filter } from 'lucide-react-native';
import { Pressable, ScrollView, StyleSheet, Text, type StyleProp, View, type ViewStyle } from 'react-native';

import { colors } from '../../theme/colors';

export type FilterChipRowItem<Value extends string = string> = {
  accent?: string;
  label: string;
  meta?: string;
  value: Value;
};

export function FilterChipRow<Value extends string>({
  contentContainerStyle,
  items,
  onSelect,
  selectedValue,
  showIcon = true,
}: {
  contentContainerStyle?: StyleProp<ViewStyle>;
  items: Array<FilterChipRowItem<Value>>;
  onSelect: (value: Value) => void;
  selectedValue: Value;
  showIcon?: boolean;
}) {
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={[styles.row, contentContainerStyle]}
    >
      {items.map((item) => {
        const active = selectedValue === item.value;

        return (
          <Pressable
            key={item.value}
            style={[styles.chip, active && styles.chipActive]}
            onPress={() => onSelect(item.value)}
          >
            {item.accent ? <View style={[styles.dot, { backgroundColor: item.accent }]} /> : null}
            {showIcon && !item.accent ? <Filter color={active ? '#ffffff' : '#64748b'} size={14} /> : null}
            <Text style={[styles.label, active && styles.labelActive]}>{item.label}</Text>
            {item.meta ? (
              <View style={[styles.meta, active && styles.metaActive]}>
                <Text style={[styles.metaText, active && styles.metaTextActive]}>{item.meta}</Text>
              </View>
            ) : null}
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  chip: {
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderColor: '#dbe4ee',
    borderRadius: 8,
    borderWidth: 1,
    flexDirection: 'row',
    gap: 7,
    minHeight: 40,
    paddingHorizontal: 12,
  },
  chipActive: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  dot: {
    borderRadius: 999,
    height: 9,
    width: 9,
  },
  label: {
    color: '#475569',
    fontSize: 13,
    fontWeight: '900',
  },
  labelActive: {
    color: '#ffffff',
  },
  meta: {
    backgroundColor: '#eef2f7',
    borderRadius: 999,
    paddingHorizontal: 7,
    paddingVertical: 3,
  },
  metaActive: {
    backgroundColor: 'rgba(255,255,255,0.18)',
  },
  metaText: {
    color: '#64748b',
    fontSize: 11,
    fontWeight: '900',
  },
  metaTextActive: {
    color: '#ffffff',
  },
  row: {
    gap: 8,
    paddingHorizontal: 2,
    paddingVertical: 2,
  },
});
