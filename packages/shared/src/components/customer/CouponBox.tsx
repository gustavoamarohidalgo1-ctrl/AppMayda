import { Ticket } from 'lucide-react-native';
import { StyleSheet, Text, View } from 'react-native';

import { AppButton, AppPanel, AppTextField } from '../ui';
import type { PromotionSettings } from '../../services/promotionService';
import { formatCurrency } from '../../utils/currency';

export function CouponBox({
  appliedCode,
  code,
  discount,
  message,
  onApply,
  onChangeCode,
  onClear,
  promotions,
  subtotal,
}: {
  appliedCode: string;
  code: string;
  discount: number;
  message: string;
  promotions: PromotionSettings | null;
  subtotal: number;
  onApply: () => void;
  onChangeCode: (value: string) => void;
  onClear: () => void;
}) {
  const coupon = promotions?.coupon.active ? promotions.coupon : null;

  if (!coupon) {
    return null;
  }

  const isApplied = Boolean(appliedCode) && discount > 0;
  const remaining = Math.max(0, coupon.minAmount - subtotal);

  return (
    <AppPanel variant="muted" style={styles.panel}>
      <View style={styles.header}>
        <View style={styles.icon}>
          <Ticket color="#0f766e" size={18} strokeWidth={2.6} />
        </View>
        <View style={styles.copy}>
          <Text style={styles.title}>Cupon manual</Text>
          <Text style={styles.text}>
            {remaining > 0
              ? `Faltan ${formatCurrency(remaining)} para usar ${coupon.code}.`
              : `Codigo disponible: ${coupon.code}`}
          </Text>
        </View>
      </View>

      <View style={styles.inputRow}>
        <AppTextField
          autoCapitalize="characters"
          containerStyle={styles.inputContainer}
          placeholder="Codigo"
          inputStyle={styles.input}
          shellStyle={styles.inputShell}
          testID="coupon-input"
          value={code}
          onChangeText={onChangeCode}
        />
        {isApplied ? (
          <AppButton testID="coupon-clear-button" label="Quitar" variant="danger" onPress={onClear} />
        ) : (
          <AppButton testID="coupon-apply-button" label="Aplicar" onPress={onApply} />
        )}
      </View>

      {isApplied ? (
        <Text style={styles.successText}>Descuento aplicado: {formatCurrency(discount)}</Text>
      ) : message ? (
        <Text style={styles.messageText}>{message}</Text>
      ) : null}
    </AppPanel>
  );
}

const styles = StyleSheet.create({
  copy: {
    flex: 1,
  },
  header: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 10,
  },
  icon: {
    alignItems: 'center',
    backgroundColor: '#ecfdf5',
    borderRadius: 8,
    height: 38,
    justifyContent: 'center',
    width: 38,
  },
  input: {
    minHeight: 44,
  },
  inputContainer: {
    flex: 1,
  },
  inputRow: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 8,
    marginTop: 12,
  },
  inputShell: {
    minHeight: 44,
  },
  messageText: {
    color: '#b45309',
    fontSize: 12,
    fontWeight: '800',
    marginTop: 8,
  },
  panel: {
    gap: 0,
  },
  successText: {
    color: '#0f766e',
    fontSize: 12,
    fontWeight: '900',
    marginTop: 8,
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
