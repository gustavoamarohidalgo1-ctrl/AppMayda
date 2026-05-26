import { StyleSheet, Text, View, type StyleProp, type TextStyle, type ViewStyle } from 'react-native';

import { colors } from '../../theme/colors';

export type AppBadgeTone = 'blue' | 'green' | 'neutral' | 'red' | 'yellow';

export function AppBadge({
  label,
  style,
  textStyle,
  tone = 'neutral',
}: {
  label: string;
  style?: StyleProp<ViewStyle>;
  textStyle?: StyleProp<TextStyle>;
  tone?: AppBadgeTone;
}) {
  return (
    <View style={[styles.badge, badgeToneStyles[tone], style]}>
      <Text numberOfLines={1} style={[styles.badgeText, badgeTextToneStyles[tone], textStyle]}>
        {label}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: {
    alignSelf: 'flex-start',
    borderRadius: 999,
    paddingHorizontal: 9,
    paddingVertical: 5,
  },
  badgeText: {
    fontSize: 11,
    fontWeight: '900',
  },
});

const badgeToneStyles = StyleSheet.create({
  blue: {
    backgroundColor: '#eff6ff',
  },
  green: {
    backgroundColor: '#ecfdf5',
  },
  neutral: {
    backgroundColor: '#f8fafc',
  },
  red: {
    backgroundColor: colors.dangerBg,
  },
  yellow: {
    backgroundColor: colors.warningBg,
  },
});

const badgeTextToneStyles = StyleSheet.create({
  blue: {
    color: colors.secondary,
  },
  green: {
    color: colors.primary,
  },
  neutral: {
    color: colors.muted,
  },
  red: {
    color: colors.danger,
  },
  yellow: {
    color: colors.warning,
  },
});
