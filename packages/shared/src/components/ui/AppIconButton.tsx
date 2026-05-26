import type { ReactNode } from 'react';
import { Pressable, StyleSheet, type PressableProps, type StyleProp, type ViewStyle } from 'react-native';

import { colors } from '../../theme/colors';

export type AppIconButtonVariant = 'primary' | 'secondary' | 'danger' | 'ghost';

export function AppIconButton({
  accessibilityLabel,
  children,
  disabled,
  onPress,
  size = 38,
  style,
  variant = 'secondary',
  ...pressableProps
}: PressableProps & {
  accessibilityLabel: string;
  children: ReactNode;
  size?: number;
  style?: StyleProp<ViewStyle>;
  variant?: AppIconButtonVariant;
}) {
  return (
    <Pressable
      {...pressableProps}
      accessibilityLabel={accessibilityLabel}
      disabled={disabled}
      style={({ pressed }) => [
        styles.button,
        iconButtonVariants[variant],
        { height: size, width: size },
        disabled && styles.disabled,
        pressed && !disabled && styles.pressed,
        style,
      ]}
      onPress={onPress}
    >
      {children}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    alignItems: 'center',
    borderRadius: 8,
    borderWidth: 1,
    justifyContent: 'center',
  },
  disabled: {
    opacity: 0.65,
  },
  pressed: {
    transform: [{ translateY: 1 }],
  },
});

const iconButtonVariants = StyleSheet.create({
  danger: {
    backgroundColor: colors.dangerBg,
    borderColor: '#fecaca',
  },
  ghost: {
    backgroundColor: 'transparent',
    borderColor: 'transparent',
  },
  primary: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  secondary: {
    backgroundColor: '#f8fafc',
    borderColor: '#dbe4ee',
  },
});
