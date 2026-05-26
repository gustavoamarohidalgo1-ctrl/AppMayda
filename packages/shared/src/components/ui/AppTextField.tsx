import type { ComponentProps, ReactNode } from 'react';
import {
  StyleSheet,
  Text,
  TextInput,
  type StyleProp,
  type TextStyle,
  View,
  type ViewStyle,
} from 'react-native';

import { colors } from '../../theme/colors';

export function AppTextField({
  containerStyle,
  error,
  icon,
  inputStyle,
  label,
  shellStyle,
  ...inputProps
}: Omit<ComponentProps<typeof TextInput>, 'style'> & {
  containerStyle?: StyleProp<ViewStyle>;
  error?: string;
  icon?: ReactNode;
  inputStyle?: StyleProp<TextStyle>;
  label?: string;
  shellStyle?: StyleProp<ViewStyle>;
}) {
  return (
    <View style={[styles.container, containerStyle]}>
      {label ? <Text style={styles.label}>{label}</Text> : null}
      <View style={[styles.shell, shellStyle, error && styles.shellError]}>
        {icon}
        <TextInput
          {...inputProps}
          placeholderTextColor={inputProps.placeholderTextColor ?? '#94a3b8'}
          style={[styles.input, inputStyle]}
        />
      </View>
      {error ? <Text style={styles.error}>{error}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: 6,
  },
  error: {
    color: colors.danger,
    fontSize: 11,
    fontWeight: '800',
  },
  input: {
    color: '#0f172a',
    flex: 1,
    fontSize: 14,
    fontWeight: '800',
    minHeight: 44,
    paddingVertical: 0,
  },
  label: {
    color: '#334155',
    fontSize: 12,
    fontWeight: '900',
  },
  shell: {
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderColor: '#dbe4ee',
    borderRadius: 8,
    borderWidth: 1,
    flexDirection: 'row',
    gap: 9,
    paddingHorizontal: 12,
  },
  shellError: {
    borderColor: '#fb7185',
  },
});
