import { ChevronLeft, ChevronRight } from 'lucide-react-native';
import { StyleSheet, Text, View } from 'react-native';

import { AppIconButton, AppPanel } from '../ui';

export function PaginationControls({
  label,
  onNext,
  onPrevious,
  page,
  pageCount,
  rangeEnd,
  rangeStart,
  totalCount,
}: {
  label: string;
  onNext: () => void;
  onPrevious: () => void;
  page: number;
  pageCount: number;
  rangeEnd: number;
  rangeStart: number;
  totalCount: number;
}) {
  if (totalCount === 0) {
    return null;
  }

  return (
    <AppPanel variant="muted" style={styles.panel}>
      <View style={styles.copy}>
        <Text style={styles.title}>
          {rangeStart}-{rangeEnd} de {totalCount}
        </Text>
        <Text style={styles.text}>
          Pagina {page} de {pageCount} - {label}
        </Text>
      </View>
      <View style={styles.actions}>
        <AppIconButton
          accessibilityLabel="Pagina anterior"
          disabled={page <= 1}
          size={38}
          onPress={onPrevious}
        >
          <ChevronLeft color={page <= 1 ? '#94a3b8' : '#0f172a'} size={17} strokeWidth={2.5} />
        </AppIconButton>
        <AppIconButton
          accessibilityLabel="Pagina siguiente"
          disabled={page >= pageCount}
          size={38}
          onPress={onNext}
        >
          <ChevronRight color={page >= pageCount ? '#94a3b8' : '#0f172a'} size={17} strokeWidth={2.5} />
        </AppIconButton>
      </View>
    </AppPanel>
  );
}

const styles = StyleSheet.create({
  actions: {
    flexDirection: 'row',
    gap: 8,
  },
  copy: {
    flex: 1,
  },
  panel: {
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 14,
  },
  text: {
    color: '#64748b',
    fontSize: 12,
    fontWeight: '700',
    marginTop: 2,
  },
  title: {
    color: '#0f172a',
    fontSize: 14,
    fontWeight: '900',
  },
});
