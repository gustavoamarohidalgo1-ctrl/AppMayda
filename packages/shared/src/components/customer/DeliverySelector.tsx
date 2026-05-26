import { AlertCircle, Clock3, Store, Truck } from 'lucide-react-native';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { AppBadge, AppPanel } from '../ui';
import {
  DELIVERY_ZONES,
  PICKUP_LABEL,
  STORE_HOURS,
  calculateDeliveryFee,
} from '../../config/business';
import type { CheckoutForm, DeliveryMethod } from '../../types/shop';
import { formatCurrency } from '../../utils/currency';

export function DeliverySelector({
  cartSubtotal,
  couponDiscount,
  deliveryMethod,
  deliveryWindows,
  errors,
  form,
  onChangeDeliveryMethod,
  onUpdateForm,
}: {
  cartSubtotal: number;
  couponDiscount: number;
  deliveryMethod: DeliveryMethod;
  deliveryWindows: string[];
  errors: Partial<Pick<CheckoutForm, 'deliveryWindow' | 'deliveryZoneId'>>;
  form: CheckoutForm;
  onChangeDeliveryMethod: (method: DeliveryMethod) => void;
  onUpdateForm: <Key extends keyof CheckoutForm>(field: Key, value: CheckoutForm[Key]) => void;
}) {
  return (
    <>
      <Text style={styles.fieldLabel}>Tipo de entrega</Text>
      <View style={styles.deliveryModeRow}>
        <Pressable
          style={[styles.deliveryModeCard, deliveryMethod === 'delivery' && styles.deliveryModeCardActive]}
          onPress={() => onChangeDeliveryMethod('delivery')}
        >
          <Truck color={deliveryMethod === 'delivery' ? '#ffffff' : '#0f766e'} size={20} />
          <View style={styles.deliveryModeCopy}>
            <Text style={[styles.deliveryModeTitle, deliveryMethod === 'delivery' && styles.deliveryModeTitleActive]}>
              Delivery
            </Text>
            <Text style={[styles.deliveryModeText, deliveryMethod === 'delivery' && styles.deliveryModeTextActive]}>
              Enviar a domicilio
            </Text>
          </View>
        </Pressable>
        <Pressable
          style={[styles.deliveryModeCard, deliveryMethod === 'pickup' && styles.deliveryModeCardActive]}
          onPress={() => onChangeDeliveryMethod('pickup')}
        >
          <Store color={deliveryMethod === 'pickup' ? '#ffffff' : '#2563eb'} size={20} />
          <View style={styles.deliveryModeCopy}>
            <Text style={[styles.deliveryModeTitle, deliveryMethod === 'pickup' && styles.deliveryModeTitleActive]}>
              Recojo
            </Text>
            <Text style={[styles.deliveryModeText, deliveryMethod === 'pickup' && styles.deliveryModeTextActive]}>
              Pasar por tienda
            </Text>
          </View>
        </Pressable>
      </View>

      {deliveryMethod === 'delivery' ? (
        <AppPanel variant="muted" style={styles.zonePanel}>
          <View style={styles.zoneHeader}>
            <View>
              <Text style={styles.fieldLabel}>Zona de entrega</Text>
              <Text style={styles.zoneHint}>Elige cobertura y costo antes de enviar.</Text>
            </View>
            <Truck color="#0f766e" size={18} />
          </View>
          <View style={styles.zoneGrid}>
            {DELIVERY_ZONES.map((zone) => {
              const isSelected = form.deliveryZoneId === zone.id;
              const fee = calculateDeliveryFee(zone.id, Math.max(0, cartSubtotal - couponDiscount));

              return (
                <Pressable
                  key={zone.id}
                  style={[styles.zoneCard, isSelected && styles.zoneCardActive]}
                  onPress={() => onUpdateForm('deliveryZoneId', zone.id)}
                >
                  <Text style={[styles.zoneName, isSelected && styles.zoneNameActive]}>{zone.label}</Text>
                  <View style={styles.zoneSignalRow}>
                    <AppBadge label={fee === 0 ? 'Gratis' : formatCurrency(fee)} tone={isSelected ? 'green' : 'blue'} />
                    <Text numberOfLines={1} style={[styles.zoneText, isSelected && styles.zoneTextActive]}>
                      {zone.hint}
                    </Text>
                  </View>
                  {zone.minFreeDelivery ? (
                    <Text style={[styles.zoneFreeText, isSelected && styles.zoneTextActive]}>
                      Gratis desde {formatCurrency(zone.minFreeDelivery)}
                    </Text>
                  ) : null}
                </Pressable>
              );
            })}
          </View>
          {errors.deliveryZoneId ? (
            <View style={styles.errorRow}>
              <AlertCircle color="#b42318" size={14} />
              <Text style={styles.errorText}>{errors.deliveryZoneId}</Text>
            </View>
          ) : null}
        </AppPanel>
      ) : (
        <AppPanel variant="surface" style={styles.pickupNotice}>
          <Store color="#2563eb" size={18} />
          <View style={styles.inlineNoticeCopy}>
            <Text style={styles.pickupNoticeTitle}>{PICKUP_LABEL}</Text>
            <Text style={styles.pickupNoticeText}>Horario: {STORE_HOURS}</Text>
          </View>
        </AppPanel>
      )}

      <Text style={styles.fieldLabel}>Horario de atencion</Text>
      <View style={styles.scheduleStrip}>
        <Clock3 color="#2563eb" size={15} strokeWidth={2.5} />
        <Text numberOfLines={1} style={styles.scheduleStripText}>{STORE_HOURS}</Text>
      </View>
      <View style={styles.deliveryWindowGrid}>
        {deliveryWindows.map((windowLabel) => {
          const isSelected = form.deliveryWindow === windowLabel;

          return (
            <Pressable
              key={windowLabel}
              style={[styles.deliveryWindowChip, isSelected && styles.deliveryWindowChipActive]}
              onPress={() => onUpdateForm('deliveryWindow', windowLabel)}
            >
              <Clock3 color={isSelected ? '#ffffff' : '#64748b'} size={15} strokeWidth={2.5} />
              <Text style={[styles.deliveryWindowText, isSelected && styles.deliveryWindowTextActive]}>
                {windowLabel}
              </Text>
            </Pressable>
          );
        })}
      </View>
      {errors.deliveryWindow ? (
        <View style={styles.errorRow}>
          <AlertCircle color="#b42318" size={14} />
          <Text style={styles.errorText}>{errors.deliveryWindow}</Text>
        </View>
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  deliveryModeCard: {
    alignItems: 'center',
    backgroundColor: '#ffffff',
    borderColor: '#dbe4ee',
    borderRadius: 8,
    borderWidth: 1,
    flex: 1,
    flexDirection: 'row',
    gap: 10,
    minHeight: 70,
    padding: 12,
  },
  deliveryModeCardActive: {
    backgroundColor: '#0f766e',
    borderColor: '#0f766e',
  },
  deliveryModeCopy: {
    flex: 1,
  },
  deliveryModeRow: {
    flexDirection: 'row',
    gap: 10,
  },
  deliveryModeText: {
    color: '#64748b',
    fontSize: 12,
    fontWeight: '700',
    marginTop: 2,
  },
  deliveryModeTextActive: {
    color: '#d1fae5',
  },
  deliveryModeTitle: {
    color: '#0f172a',
    fontSize: 14,
    fontWeight: '900',
  },
  deliveryModeTitleActive: {
    color: '#ffffff',
  },
  deliveryWindowChip: {
    alignItems: 'center',
    backgroundColor: '#ffffff',
    borderColor: '#dbe4ee',
    borderRadius: 8,
    borderWidth: 1,
    flexDirection: 'row',
    gap: 7,
    minHeight: 38,
    paddingHorizontal: 10,
  },
  deliveryWindowChipActive: {
    backgroundColor: '#2563eb',
    borderColor: '#2563eb',
  },
  deliveryWindowGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  deliveryWindowText: {
    color: '#64748b',
    fontSize: 12,
    fontWeight: '900',
  },
  deliveryWindowTextActive: {
    color: '#ffffff',
  },
  errorRow: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 6,
    marginTop: 7,
  },
  errorText: {
    color: '#b42318',
    flex: 1,
    fontSize: 12,
    fontWeight: '800',
  },
  fieldLabel: {
    color: '#334155',
    fontSize: 12,
    fontWeight: '900',
    marginBottom: 8,
    marginTop: 12,
  },
  inlineNoticeCopy: {
    flex: 1,
  },
  pickupNotice: {
    alignItems: 'center',
    flexDirection: 'row',
  },
  pickupNoticeText: {
    color: '#475569',
    fontSize: 12,
    fontWeight: '700',
    marginTop: 2,
  },
  pickupNoticeTitle: {
    color: '#1d4ed8',
    fontSize: 13,
    fontWeight: '900',
  },
  scheduleStrip: {
    alignItems: 'center',
    backgroundColor: '#eff6ff',
    borderColor: '#bfdbfe',
    borderRadius: 8,
    borderWidth: 1,
    flexDirection: 'row',
    gap: 7,
    marginBottom: 8,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  scheduleStripText: {
    color: '#1d4ed8',
    flex: 1,
    fontSize: 12,
    fontWeight: '800',
  },
  zoneCard: {
    backgroundColor: '#ffffff',
    borderColor: '#dbe4ee',
    borderRadius: 8,
    borderWidth: 1,
    flexBasis: '31%',
    flexGrow: 1,
    minWidth: 104,
    padding: 10,
  },
  zoneCardActive: {
    backgroundColor: '#ecfdf5',
    borderColor: '#0f766e',
  },
  zoneFreeText: {
    color: '#64748b',
    fontSize: 10,
    fontWeight: '800',
    marginTop: 6,
  },
  zoneGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 10,
  },
  zoneHeader: {
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  zoneHint: {
    color: '#64748b',
    fontSize: 12,
    fontWeight: '700',
  },
  zoneName: {
    color: '#0f172a',
    fontSize: 13,
    fontWeight: '900',
  },
  zoneNameActive: {
    color: '#0f766e',
  },
  zonePanel: {
    padding: 12,
  },
  zoneSignalRow: {
    alignItems: 'center',
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: 7,
  },
  zoneText: {
    color: '#64748b',
    fontSize: 11,
    flex: 1,
    fontWeight: '700',
    lineHeight: 15,
    minWidth: 68,
  },
  zoneTextActive: {
    color: '#0f766e',
  },
});
