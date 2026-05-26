import type { ComponentProps, ReactNode } from 'react';
import { AlertCircle, CheckCircle2, Clock3, Package, Ticket } from 'lucide-react-native';
import { Pressable, Text, TextInput, View } from 'react-native';

import {
  formatCurrency,
  getPhoneValidationState,
  type CartProductLine,
  type DeliveryMethod,
  type PromotionSettings,
} from '@appmayda/shared/customer';
import { customerStyles as styles } from '../../styles/customerStyles';

export function StoreTimingNotice({ detail, hint }: { detail: string; hint: string }) {
  return (
    <View style={styles.storeTimingNotice}>
      <View style={styles.storeTimingIcon}>
        <Clock3 color="#ffffff" size={20} strokeWidth={2.6} />
      </View>
      <View style={styles.storeTimingCopy}>
        <Text style={styles.storeTimingTitle}>Tienda cerrada ahora</Text>
        <Text style={styles.storeTimingText}>
          Puedes dejar tu pedido listo; lo confirmaremos apenas vuelva la atencion.
        </Text>
        <Text style={styles.storeTimingMeta}>{detail} - {hint}</Text>
      </View>
    </View>
  );
}

export function CheckoutSection({
  caption,
  children,
  icon,
  title,
}: {
  caption: string;
  children: ReactNode;
  icon: ReactNode;
  title: string;
}) {
  return (
    <View style={styles.checkoutSection}>
      <View style={styles.checkoutSectionHeader}>
        <View style={styles.checkoutSectionIcon}>{icon}</View>
        <View style={styles.checkoutSectionCopy}>
          <Text style={styles.checkoutSectionTitle}>{title}</Text>
          <Text style={styles.checkoutSectionCaption}>{caption}</Text>
        </View>
      </View>
      {children}
    </View>
  );
}

export function CatalogSkeleton() {
  return (
    <View style={styles.skeletonGrid}>
      {[0, 1, 2, 3].map((item) => (
        <View key={item} style={styles.skeletonCard}>
          <View style={styles.skeletonImage} />
          <View style={styles.skeletonLineWide} />
          <View style={styles.skeletonLine} />
          <View style={styles.skeletonFooter} />
        </View>
      ))}
    </View>
  );
}

export function CouponPanel({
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
    <View style={styles.couponPanel}>
      <View style={styles.couponHeader}>
        <View style={styles.couponIcon}>
          <Ticket color="#0f766e" size={18} strokeWidth={2.6} />
        </View>
        <View style={styles.couponCopy}>
          <Text style={styles.couponTitle}>Cupon manual</Text>
          <Text style={styles.couponText}>
            {remaining > 0
              ? `Faltan ${formatCurrency(remaining)} para usar ${coupon.code}.`
              : `Codigo disponible: ${coupon.code}`}
          </Text>
        </View>
      </View>

      <View style={styles.couponInputRow}>
        <TextInput
          autoCapitalize="characters"
          placeholder="Codigo"
          placeholderTextColor="#94a3b8"
          style={styles.couponInput}
          testID="coupon-input"
          value={code}
          onChangeText={onChangeCode}
        />
        {isApplied ? (
          <Pressable testID="coupon-clear-button" style={styles.couponClearButton} onPress={onClear}>
            <Text style={styles.couponClearText}>Quitar</Text>
          </Pressable>
        ) : (
          <Pressable testID="coupon-apply-button" style={styles.couponApplyButton} onPress={onApply}>
            <Text style={styles.couponApplyText}>Aplicar</Text>
          </Pressable>
        )}
      </View>

      {isApplied ? (
        <Text style={styles.couponSuccessText}>Descuento aplicado: {formatCurrency(discount)}</Text>
      ) : message ? (
        <Text style={styles.couponMessageText}>{message}</Text>
      ) : null}
    </View>
  );
}

export function EmptyState({
  title,
  text,
  actionLabel,
  onAction,
}: {
  title: string;
  text: string;
  actionLabel: string;
  onAction: () => void;
}) {
  return (
    <View style={styles.emptyState}>
      <View style={styles.emptyIcon}>
        <Package color="#64748b" size={26} />
      </View>
      <Text style={styles.emptyTitle}>{title}</Text>
      <Text style={styles.emptyText}>{text}</Text>
      <Pressable style={styles.secondaryButton} onPress={onAction}>
        <Text style={styles.secondaryButtonText}>{actionLabel}</Text>
      </Pressable>
    </View>
  );
}

export function CheckoutSteps() {
  return (
    <View style={styles.stepsPanel}>
      <View style={styles.stepItem}>
        <View style={[styles.stepDot, styles.stepDotDone]}>
          <CheckCircle2 color="#ffffff" size={14} strokeWidth={3} />
        </View>
        <Text style={styles.stepText}>Carrito</Text>
      </View>
      <View style={styles.stepLine} />
      <View style={styles.stepItem}>
        <View style={[styles.stepDot, styles.stepDotActive]}>
          <Text style={styles.stepNumber}>2</Text>
        </View>
        <Text style={styles.stepText}>Datos</Text>
      </View>
      <View style={styles.stepLine} />
      <View style={styles.stepItem}>
        <View style={styles.stepDot}>
          <Text style={styles.stepNumberMuted}>3</Text>
        </View>
        <Text style={styles.stepTextMuted}>Enviar</Text>
      </View>
    </View>
  );
}

export function PhoneValidationHint({ value }: { value: string }) {
  const state = getPhoneValidationState(value);
  const rowStyle =
    state.tone === 'success'
      ? styles.phoneHintSuccess
      : state.tone === 'warning'
        ? styles.phoneHintWarning
        : styles.phoneHintDanger;
  const textStyle =
    state.tone === 'success'
      ? styles.phoneHintTextSuccess
      : state.tone === 'warning'
        ? styles.phoneHintTextWarning
        : styles.phoneHintTextDanger;

  return (
    <View style={[styles.phoneHint, rowStyle]}>
      {state.tone === 'success' ? (
        <CheckCircle2 color="#0f766e" size={14} strokeWidth={2.6} />
      ) : (
        <AlertCircle color={state.tone === 'warning' ? '#b45309' : '#b42318'} size={14} strokeWidth={2.6} />
      )}
      <Text style={[styles.phoneHintText, textStyle]}>{state.label}</Text>
    </View>
  );
}

export function FormField({
  icon,
  label,
  error,
  multiline,
  ...inputProps
}: ComponentProps<typeof TextInput> & { icon: ReactNode; label: string; error?: string }) {
  return (
    <View>
      <Text style={styles.inputLabel}>{label}</Text>
      <View style={[styles.inputShell, multiline && styles.inputShellTall, error && styles.inputShellError]}>
        <View style={styles.inputIcon}>{icon}</View>
        <TextInput
          {...inputProps}
          multiline={multiline}
          placeholderTextColor="#94a3b8"
          style={[styles.formInput, multiline && styles.noteInput]}
        />
      </View>
      {error ? (
        <View style={styles.errorRow}>
          <AlertCircle color="#b42318" size={14} />
          <Text style={styles.errorText}>{error}</Text>
        </View>
      ) : null}
    </View>
  );
}

export function OrderSummary({
  cartItems,
  total,
  compact,
  deliveryMethod,
  deliveryFee = 0,
  discount = 0,
  subtotal,
}: {
  cartItems: CartProductLine[];
  total: number;
  compact: boolean;
  deliveryMethod?: DeliveryMethod;
  deliveryFee?: number;
  discount?: number;
  subtotal?: number;
}) {
  return (
    <View style={styles.summaryPanel}>
      <View style={styles.summaryHeader}>
        <Text style={styles.summaryTitle}>Resumen</Text>
        <Text style={styles.summaryCount}>{cartItems.length} lineas</Text>
      </View>
      {compact
        ? cartItems.map((item) => (
            <View key={item.productId} style={styles.summaryLine}>
              <Text numberOfLines={1} style={styles.summaryLabel}>
                {item.quantity} x {item.product.name}
              </Text>
              <Text style={styles.summaryValue}>{formatCurrency(item.product.price * item.quantity)}</Text>
            </View>
          ))
        : null}
      <View style={styles.summaryLine}>
        <Text style={styles.summaryLabel}>Subtotal</Text>
        <Text style={styles.summaryValue}>{formatCurrency(subtotal ?? total)}</Text>
      </View>
      {discount > 0 ? (
        <View style={styles.summaryLine}>
          <Text style={styles.summaryDiscountLabel}>Cupon aplicado</Text>
          <Text style={styles.summaryDiscountValue}>-{formatCurrency(discount)}</Text>
        </View>
      ) : null}
      <View style={styles.summaryLine}>
        <Text style={styles.summaryLabel}>Entrega</Text>
        <Text style={styles.summaryMuted}>
          {deliveryMethod ? (deliveryMethod === 'delivery' ? 'Delivery' : 'Recojo') : 'Coordinar'}
        </Text>
      </View>
      {deliveryMethod === 'delivery' ? (
        <View style={styles.summaryLine}>
          <Text style={styles.summaryLabel}>Costo delivery</Text>
          <Text style={styles.summaryValue}>{deliveryFee === 0 ? 'Gratis' : formatCurrency(deliveryFee)}</Text>
        </View>
      ) : null}
      <View style={styles.summaryDivider} />
      <View style={styles.summaryLine}>
        <Text style={styles.totalLabel}>Total</Text>
        <Text style={styles.totalValue}>{formatCurrency(total)}</Text>
      </View>
    </View>
  );
}
