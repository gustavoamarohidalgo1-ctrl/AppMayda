import type { ReactNode } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { colors } from '../../theme/colors';

export type AppPanelVariant = 'surface' | 'muted' | 'warm' | 'danger' | 'warning' | 'dark';

export function AppPanel({
  children,
  style,
  variant = 'surface',
}: {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
  variant?: AppPanelVariant;
}) {
  return <View style={[styles.panel, panelVariants[variant], style]}>{children}</View>;
}

const styles = StyleSheet.create({
  panel: {
    borderRadius: 8,
    borderWidth: 1,
    gap: 10,
    padding: 13,
  },
});

const panelVariants = StyleSheet.create({
  danger: {
    backgroundColor: colors.dangerBg,
    borderColor: '#fecaca',
  },
  dark: {
    backgroundColor: '#0f172a',
    borderColor: '#1e293b',
  },
  muted: {
    backgroundColor: '#f8fafc',
    borderColor: '#dbe4ee',
  },
  surface: {
    backgroundColor: colors.surface,
    borderColor: colors.border,
  },
  warm: {
    backgroundColor: colors.surfaceWarm,
    borderColor: colors.border,
  },
  warning: {
    backgroundColor: colors.warningBg,
    borderColor: '#fde68a',
  },
});
