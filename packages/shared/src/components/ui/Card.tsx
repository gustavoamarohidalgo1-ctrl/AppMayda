import type { ReactNode } from 'react';
import type { StyleProp, ViewStyle } from 'react-native';

import { AppCard } from './AppCard';

export function Card({
  children,
  style,
}: {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
}) {
  return <AppCard style={style}>{children}</AppCard>;
}
