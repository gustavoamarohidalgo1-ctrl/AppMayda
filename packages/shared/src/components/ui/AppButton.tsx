import type { ReactNode } from 'react';
import { Pressable, StyleSheet, Text, type PressableProps, type StyleProp, type ViewStyle } from 'react-native';

import { colors } from '../../theme/colors';

export type AppButtonVariant = 'primary' | 'secondary' | 'danger' | 'ghost' | 'success';

export function AppButton({
  disabled,
  icon,
  label,
  onPress,
  style,
  variant = 'primary',
  ...pressableProps
}: PressableProps & {
  icon?: ReactNode;
  label: string;
  style?: StyleProp<ViewStyle>;
  variant?: AppButtonVariant;
}) {
  return (
    <Pressable
      {...pressableProps}
      disabled={disabled}
      style={({ pressed }) => [
        styles.button,
        buttonVariantStyles[variant],
        disabled && styles.buttonDisabled,
        pressed && !disabled && styles.buttonPressed,
        style,
      ]}
      onPress={onPress}
    >
      {icon}
      <Text numberOfLines={1} style={[styles.buttonText, buttonTextVariantStyles[variant], disabled && styles.textDisabled]}>
        {label}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    alignItems: 'center',
    borderRadius: 8,
    borderWidth: 1,
    flexDirection: 'row',
    gap: 8,
    justifyContent: 'center',
    minHeight: 40,
    paddingHorizontal: 13,
  },
  buttonDisabled: {
    opacity: 0.55,
  },
  buttonPressed: {
    transform: [{ translateY: 1 }],
  },
  buttonText: {
    fontSize: 13,
    fontWeight: '900',
  },
  textDisabled: {
    color: colors.muted,
  },
});

const buttonVariantStyles = StyleSheet.create({
  danger: {
    backgroundColor: '#fff1f2',
    borderColor: '#fff1f2',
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
    backgroundColor: colors.surface,
    borderColor: colors.border,
  },
  success: {
    backgroundColor: '#ecfdf5',
    borderColor: '#ecfdf5',
  },
});

const buttonTextVariantStyles = StyleSheet.create({
  danger: {
    color: '#b42318',
  },
  ghost: {
    color: colors.ink,
  },
  primary: {
    color: '#ffffff',
  },
  secondary: {
    color: colors.ink,
  },
  success: {
    color: '#0f766e',
  },
});
