import type { ReactNode } from 'react';
import { Pressable, Text, View } from 'react-native';
import {
  AlertCircle,
  CheckCircle2,
  Clock3,
  CreditCard,
  Home,
  MapPin,
  MessageCircle,
  ReceiptText,
  ShieldCheck,
  ShoppingBag,
  Truck,
  User,
} from 'lucide-react-native';

import type { CustomerStyles } from '../../styles/customerStyles';
import {
  formatCurrency,
  getDeliveryZoneById,
  type CheckoutForm,
  type CheckoutReadinessItem,
  type CustomerAddress,
  type DeliveryMethod,
  type PaymentMethod,
  type PaymentTiming,
} from '@appmayda/shared/customer';

const paymentTimingLabels: Record<PaymentTiming, string> = {
  now: 'Pagar ahora',
  onDelivery: 'Pagar al recibir',
};

export function CheckoutHeroPanel({
  deliveryFee,
  deliveryMethod,
  itemCount,
  readyCount,
  storeDetail,
  styles,
  total,
  totalSteps,
}: {
  deliveryFee: number;
  deliveryMethod: DeliveryMethod;
  itemCount: number;
  readyCount: number;
  storeDetail: string;
  styles: CustomerStyles;
  total: number;
  totalSteps: number;
}) {
  const deliveryLabel =
    deliveryMethod === 'delivery'
      ? deliveryFee === 0
        ? 'Delivery gratis'
        : `Delivery ${formatCurrency(deliveryFee)}`
      : 'Recojo en tienda';

  return (
    <View style={styles.checkoutHeroPanel}>
      <View style={styles.checkoutHeroTop}>
        <View style={styles.checkoutHeroIcon}>
          <ReceiptText color="#ffffff" size={23} strokeWidth={2.6} />
        </View>
        <View style={styles.checkoutHeroCopy}>
          <Text style={styles.checkoutHeroKicker}>Pedido listo para revisar</Text>
          <Text style={styles.checkoutHeroTitle}>{formatCurrency(total)}</Text>
        </View>
        <View style={styles.checkoutHeroProgress}>
          <Text style={styles.checkoutHeroProgressValue}>{readyCount}/{totalSteps}</Text>
          <Text style={styles.checkoutHeroProgressLabel}>listo</Text>
        </View>
      </View>

      <View style={styles.checkoutHeroMetaRow}>
        <CheckoutHeroMeta icon={<ShoppingBag color="#bfdbfe" size={15} />} label={`${itemCount} productos`} styles={styles} />
        <CheckoutHeroMeta icon={<Truck color="#bfdbfe" size={15} />} label={deliveryLabel} styles={styles} />
        <CheckoutHeroMeta icon={<Clock3 color="#bfdbfe" size={15} />} label={storeDetail} styles={styles} />
      </View>
    </View>
  );
}

function CheckoutHeroMeta({ icon, label, styles }: { icon: ReactNode; label: string; styles: CustomerStyles }) {
  return (
    <View style={styles.checkoutHeroMeta}>
      {icon}
      <Text numberOfLines={1} style={styles.checkoutHeroMetaText}>
        {label}
      </Text>
    </View>
  );
}

export function CheckoutAssurancePanel({
  deliveryMethod,
  paymentMethod,
  storeDetail,
  styles,
}: {
  deliveryMethod: DeliveryMethod;
  paymentMethod: PaymentMethod;
  storeDetail: string;
  styles: CustomerStyles;
}) {
  const deliveryLabel = deliveryMethod === 'delivery' ? 'Delivery validado' : 'Recojo coordinado';

  return (
    <View style={styles.checkoutAssurancePanel}>
      <View style={styles.checkoutAssuranceHeader}>
        <ShieldCheck color="#0f766e" size={19} strokeWidth={2.6} />
        <Text style={styles.checkoutAssuranceTitle}>Compra clara antes de enviar</Text>
      </View>
      <View style={styles.checkoutAssuranceGrid}>
        <AssuranceItem icon={<MessageCircle color="#2563eb" size={16} />} label="Confirmacion" styles={styles} value="Por WhatsApp" />
        <AssuranceItem icon={<CreditCard color="#0f766e" size={16} />} label="Pago" styles={styles} value={paymentMethod} />
        <AssuranceItem icon={<Truck color="#b45309" size={16} />} label="Entrega" styles={styles} value={deliveryLabel} />
        <AssuranceItem icon={<Clock3 color="#64748b" size={16} />} label="Horario" styles={styles} value={storeDetail} />
      </View>
    </View>
  );
}

export function CheckoutFocusPanel({
  items,
  styles,
}: {
  items: CheckoutReadinessItem[];
  styles: CustomerStyles;
}) {
  const pendingItem = items.find((item) => !item.ready);

  return (
    <View style={styles.checkoutFocusPanel}>
      <View style={[styles.checkoutFocusIcon, !pendingItem && styles.checkoutFocusIconReady]}>
        {pendingItem ? (
          <AlertCircle color="#b45309" size={18} strokeWidth={2.7} />
        ) : (
          <CheckCircle2 color="#ffffff" size={18} strokeWidth={2.7} />
        )}
      </View>
      <View style={styles.checkoutFocusCopy}>
        <Text style={styles.checkoutFocusTitle}>
          {pendingItem ? `Siguiente: ${pendingItem.label}` : 'Todo listo para enviar'}
        </Text>
        <Text style={styles.checkoutFocusText}>
          {pendingItem ? pendingItem.detail : 'Solo revisa el resumen final y envia el pedido por WhatsApp.'}
        </Text>
      </View>
    </View>
  );
}

function AssuranceItem({
  icon,
  label,
  styles,
  value,
}: {
  icon: ReactNode;
  label: string;
  styles: CustomerStyles;
  value: string;
}) {
  return (
    <View style={styles.assuranceItem}>
      <View style={styles.assuranceIcon}>{icon}</View>
      <View style={styles.assuranceCopy}>
        <Text style={styles.assuranceLabel}>{label}</Text>
        <Text numberOfLines={1} style={styles.assuranceValue}>
          {value}
        </Text>
      </View>
    </View>
  );
}

export function CheckoutNextStepsPanel({
  deliveryMethod,
  styles,
}: {
  deliveryMethod: DeliveryMethod;
  styles: CustomerStyles;
}) {
  const finalStep = deliveryMethod === 'delivery' ? 'Despacho' : 'Recojo';

  return (
    <View style={styles.checkoutNextStepsPanel}>
      <Text style={styles.checkoutNextStepsTitle}>Despues de enviar</Text>
      <View style={styles.checkoutNextStepsRow}>
        <NextStepItem icon={<MessageCircle color="#ffffff" size={15} />} label="WhatsApp" styles={styles} />
        <View style={styles.checkoutNextStepLine} />
        <NextStepItem icon={<CheckCircle2 color="#ffffff" size={15} />} label="Confirmado" styles={styles} />
        <View style={styles.checkoutNextStepLine} />
        <NextStepItem icon={<Truck color="#ffffff" size={15} />} label={finalStep} styles={styles} />
      </View>
    </View>
  );
}

function NextStepItem({ icon, label, styles }: { icon: ReactNode; label: string; styles: CustomerStyles }) {
  return (
    <View style={styles.nextStepItem}>
      <View style={styles.nextStepIcon}>{icon}</View>
      <Text style={styles.nextStepText}>{label}</Text>
    </View>
  );
}

export function CheckoutReadinessPanel({
  items,
  styles,
  total,
}: {
  items: CheckoutReadinessItem[];
  styles: CustomerStyles;
  total: number;
}) {
  const readyCount = items.filter((item) => item.ready).length;
  const progress = Math.round((readyCount / items.length) * 100);

  return (
    <View style={styles.checkoutReadinessPanel}>
      <View style={styles.checkoutReadinessHeader}>
        <View>
          <Text style={styles.eyebrow}>Revision rapida</Text>
          <Text style={styles.checkoutReadinessTitle}>
            {readyCount === items.length ? 'Pedido listo para confirmar' : 'Completa lo pendiente'}
          </Text>
        </View>
        <View style={styles.checkoutReadinessTotal}>
          <Text style={styles.checkoutReadinessTotalLabel}>Total</Text>
          <Text style={styles.checkoutReadinessTotalValue}>{formatCurrency(total)}</Text>
        </View>
      </View>

      <View style={styles.checkoutProgressTrack}>
        <View style={[styles.checkoutProgressBar, { width: `${progress}%` }]} />
      </View>

      <View style={styles.checkoutReadinessList}>
        {items.map((item) => (
          <View key={item.label} style={styles.checkoutReadinessItem}>
            <View style={[styles.checkoutReadinessIcon, item.ready ? styles.checkoutReadinessIconReady : styles.checkoutReadinessIconPending]}>
              {item.ready ? (
                <CheckCircle2 color="#ffffff" size={15} strokeWidth={2.7} />
              ) : (
                <AlertCircle color="#b45309" size={15} strokeWidth={2.7} />
              )}
            </View>
            <View style={styles.checkoutReadinessCopy}>
              <Text style={styles.checkoutReadinessLabel}>{item.label}</Text>
              <Text numberOfLines={1} style={styles.checkoutReadinessDetail}>
                {item.detail}
              </Text>
            </View>
          </View>
        ))}
      </View>
    </View>
  );
}

export function AddressBookPanel({
  addresses,
  onUseAddress,
  styles,
}: {
  addresses: CustomerAddress[];
  onUseAddress: (address: CustomerAddress) => void;
  styles: CustomerStyles;
}) {
  if (addresses.length === 0) {
    return null;
  }

  return (
    <View style={styles.addressPanel}>
      <View style={styles.addressHeader}>
        <View>
          <Text style={styles.eyebrow}>Direcciones frecuentes</Text>
          <Text style={styles.addressTitle}>Autocompleta entrega</Text>
          <Text style={styles.addressHint}>Direccion, referencia y zona en un toque.</Text>
        </View>
        <MapPin color="#0f766e" size={19} strokeWidth={2.5} />
      </View>

      <View style={styles.addressList}>
        {addresses.map((address) => (
          <Pressable
            key={`${address.address}-${address.addressReference}`}
            style={styles.addressLine}
            onPress={() => onUseAddress(address)}
          >
            <View style={styles.addressIcon}>
              <Home color="#0f766e" size={15} strokeWidth={2.6} />
            </View>
            <View style={styles.addressCopy}>
              <Text numberOfLines={1} style={styles.addressText}>
                {address.address}
              </Text>
              <Text numberOfLines={1} style={styles.addressMeta}>
                {address.addressReference || getDeliveryZoneById(address.deliveryZoneId).label}
              </Text>
            </View>
            <View style={styles.addressBadge}>
              <Text style={styles.addressBadgeText}>{getDeliveryZoneById(address.deliveryZoneId).label}</Text>
            </View>
            <Text style={styles.addressUseText}>Usar</Text>
          </Pressable>
        ))}
      </View>
    </View>
  );
}

export function SavedProfilePanel({
  onUseProfile,
  profile,
  styles,
}: {
  profile: CheckoutForm;
  onUseProfile: () => void;
  styles: CustomerStyles;
}) {
  return (
    <View style={styles.profilePanel}>
      <View style={styles.profileIcon}>
        <User color="#0f766e" size={19} strokeWidth={2.5} />
      </View>
      <View style={styles.profileCopy}>
        <Text style={styles.profileTitle}>Autocompletar contacto</Text>
        <Text numberOfLines={1} style={styles.profileText}>
          {profile.name || 'Cliente frecuente'} - {profile.phone || 'Telefono pendiente'}
        </Text>
        <View style={styles.profileFacts}>
          <Text numberOfLines={1} style={styles.profileFact}>
            {profile.address || 'Sin direccion'}
          </Text>
          <Text numberOfLines={1} style={styles.profileFact}>
            {getDeliveryZoneById(profile.deliveryZoneId).label}
          </Text>
        </View>
      </View>
      <Pressable style={styles.profileButton} onPress={onUseProfile}>
        <Text style={styles.profileButtonText}>Rellenar</Text>
      </Pressable>
    </View>
  );
}

export function WhatsAppReviewPanel({
  customerName,
  deliveryMethod,
  deliveryWindow,
  itemCount,
  paymentMethod,
  paymentTiming,
  styles,
  total,
}: {
  customerName: string;
  deliveryMethod: DeliveryMethod;
  deliveryWindow: string;
  itemCount: number;
  paymentMethod: PaymentMethod;
  paymentTiming: PaymentTiming;
  styles: CustomerStyles;
  total: number;
}) {
  return (
    <View style={styles.whatsAppReview}>
      <View style={styles.whatsAppReviewHeader}>
        <MessageCircle color="#0f766e" size={18} strokeWidth={2.6} />
        <Text style={styles.whatsAppReviewTitle}>Antes de WhatsApp</Text>
      </View>
      <View style={styles.reviewGrid}>
        <ReviewItem label="Cliente" styles={styles} value={customerName || 'Por completar'} />
        <ReviewItem label="Productos" styles={styles} value={String(itemCount)} />
        <ReviewItem label="Entrega" styles={styles} value={deliveryMethod === 'delivery' ? 'Delivery' : 'Recojo'} />
        <ReviewItem label="Horario" styles={styles} value={deliveryWindow || 'Por coordinar'} />
        <ReviewItem label="Pago" styles={styles} value={`${paymentMethod} - ${paymentTimingLabels[paymentTiming]}`} />
      </View>
      <View style={styles.reviewTotalLine}>
        <Text style={styles.reviewTotalLabel}>Total a enviar</Text>
        <Text style={styles.reviewTotalValue}>{formatCurrency(total)}</Text>
      </View>
    </View>
  );
}

function ReviewItem({ label, styles, value }: { label: string; styles: CustomerStyles; value: string }) {
  return (
    <View style={styles.reviewItem}>
      <Text style={styles.reviewItemLabel}>{label}</Text>
      <Text numberOfLines={1} style={styles.reviewItemValue}>
        {value}
      </Text>
    </View>
  );
}
