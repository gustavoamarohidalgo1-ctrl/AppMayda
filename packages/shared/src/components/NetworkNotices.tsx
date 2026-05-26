import { AlertCircle, WifiOff } from 'lucide-react-native';
import { StyleSheet, Text, View } from 'react-native';

import { colors } from '../theme/colors';

export function InlineNotice({ text, title }: { text: string; title: string }) {
  return (
    <View style={styles.inlineNotice}>
      <AlertCircle color="#b45309" size={18} />
      <View style={styles.noticeCopy}>
        <Text style={styles.inlineNoticeTitle}>{title}</Text>
        <Text style={styles.inlineNoticeText}>{text}</Text>
      </View>
    </View>
  );
}

export function OfflineNotice() {
  return (
    <View style={styles.offlineNotice}>
      <WifiOff color="#b42318" size={18} />
      <View style={styles.noticeCopy}>
        <Text style={styles.offlineNoticeTitle}>Sin conexion</Text>
        <Text style={styles.offlineNoticeText}>Puedes revisar productos guardados, pero algunas acciones pueden tardar.</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  inlineNotice: {
    alignItems: 'center',
    backgroundColor: colors.warningBg,
    borderColor: '#fde68a',
    borderRadius: 8,
    borderWidth: 1,
    flexDirection: 'row',
    gap: 9,
    marginBottom: 12,
    padding: 12,
  },
  offlineNotice: {
    alignItems: 'center',
    backgroundColor: colors.dangerBg,
    borderColor: '#fecaca',
    borderRadius: 8,
    borderWidth: 1,
    flexDirection: 'row',
    gap: 9,
    marginBottom: 12,
    padding: 12,
  },
  noticeCopy: {
    flex: 1,
  },
  inlineNoticeTitle: {
    color: '#92400e',
    fontSize: 13,
    fontWeight: '900',
  },
  inlineNoticeText: {
    color: colors.warning,
    fontSize: 12,
    fontWeight: '700',
    lineHeight: 17,
    marginTop: 2,
  },
  offlineNoticeTitle: {
    color: '#991b1b',
    fontSize: 13,
    fontWeight: '900',
  },
  offlineNoticeText: {
    color: colors.danger,
    fontSize: 12,
    fontWeight: '700',
    lineHeight: 17,
    marginTop: 2,
  },
});
