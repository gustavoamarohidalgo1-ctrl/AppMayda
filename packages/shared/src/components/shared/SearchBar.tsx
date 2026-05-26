import type { ComponentProps } from 'react';
import { Search } from 'lucide-react-native';
import { StyleSheet, TextInput, type StyleProp, type TextStyle, type ViewStyle } from 'react-native';

import { AppTextField } from '../ui';

type SearchBarProps = Omit<ComponentProps<typeof TextInput>, 'style'> & {
  containerStyle?: StyleProp<ViewStyle>;
  inputStyle?: StyleProp<TextStyle>;
  onChangeText: (value: string) => void;
  value: string;
};

export function SearchBar({
  autoCapitalize = 'none',
  containerStyle,
  inputStyle,
  placeholder = 'Buscar',
  placeholderTextColor = '#94a3b8',
  ...inputProps
}: SearchBarProps) {
  return (
    <AppTextField
      {...inputProps}
      autoCapitalize={autoCapitalize}
      icon={<Search color="#64748b" size={18} />}
      inputStyle={[styles.searchInput, inputStyle]}
      placeholder={placeholder}
      placeholderTextColor={placeholderTextColor}
      shellStyle={[styles.searchBox, containerStyle]}
    />
  );
}

const styles = StyleSheet.create({
  searchBox: {
    paddingHorizontal: 14,
  },
  searchInput: {
    fontSize: 15,
    fontWeight: '700',
    minHeight: 48,
  },
});
