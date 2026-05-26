import type { ReactNode } from 'react';
import type { StyleProp, ViewStyle } from 'react-native';

import { AppButton, type AppButtonVariant } from './AppButton';

export type ButtonVariant = Exclude<AppButtonVariant, 'success'>;

export function Button({
  disabled,
  icon,
  label,
  onPress,
  style,
  variant = 'primary',
}: {
  disabled?: boolean;
  icon?: ReactNode;
  label: string;
  onPress: () => void;
  style?: StyleProp<ViewStyle>;
  variant?: ButtonVariant;
}) {
  return (
    <AppButton
      disabled={disabled}
      icon={icon}
      label={label}
      style={style}
      variant={variant}
      onPress={onPress}
    />
  );
}
