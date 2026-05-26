import type { ReactNode } from 'react';
import { StyleSheet, Text, type StyleProp, type TextStyle, View, type ViewStyle } from 'react-native';

import { colors } from '../../theme/colors';

export function SectionHeader({
  action,
  caption,
  captionStyle,
  containerStyle,
  copyStyle,
  title,
  titleStyle,
}: {
  action?: ReactNode;
  caption?: string;
  captionStyle?: StyleProp<TextStyle>;
  containerStyle?: StyleProp<ViewStyle>;
  copyStyle?: StyleProp<ViewStyle>;
  title: string;
  titleStyle?: StyleProp<TextStyle>;
}) {
  return (
    <View style={[styles.sectionHeader, containerStyle]}>
      <View style={[styles.sectionCopy, copyStyle]}>
        <Text style={[styles.sectionTitle, titleStyle]}>{title}</Text>
        {caption ? <Text style={[styles.sectionCaption, captionStyle]}>{caption}</Text> : null}
      </View>
      {action}
    </View>
  );
}

const styles = StyleSheet.create({
  sectionCaption: {
    color: colors.muted,
    fontSize: 12,
    fontWeight: '700',
    lineHeight: 17,
    marginTop: 3,
  },
  sectionCopy: {
    flex: 1,
  },
  sectionHeader: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 12,
    justifyContent: 'space-between',
  },
  sectionTitle: {
    color: colors.ink,
    fontSize: 17,
    fontWeight: '900',
  },
});
