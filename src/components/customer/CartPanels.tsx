import { Image, type ImageStyle, Pressable, Text, View } from 'react-native';
import { ChevronRight, Clock3, Plus, RotateCcw, Sparkles, Truck, X } from 'lucide-react-native';

import type { CustomerStyles } from '../../styles/customerStyles';
import {
  DELIVERY_ZONES,
  calculateDeliveryFee,
  formatCurrency,
  type Product,
  type ReplacementSuggestion,
} from '@appmayda/shared/customer';

export function SmartUpsellPanel({
  onAdd,
  onOpen,
  products,
  styles,
}: {
  products: Product[];
  onAdd: (product: Product) => void;
  onOpen: (product: Product) => void;
  styles: CustomerStyles;
}) {
  return (
    <View style={styles.upsellPanel}>
      <View style={styles.upsellHeader}>
        <View>
          <Text style={styles.eyebrow}>Sugerencias</Text>
          <Text style={styles.upsellTitle}>Completa el pedido</Text>
        </View>
        <Sparkles color="#f59e0b" size={20} strokeWidth={2.4} />
      </View>

      <View style={styles.upsellList}>
        {products.map((product) => (
          <Pressable key={product.id} style={styles.upsellLine} onPress={() => onOpen(product)}>
            <Image source={{ uri: product.imageUrl }} style={styles.upsellImage as ImageStyle} />
            <View style={styles.upsellCopy}>
              <Text numberOfLines={1} style={styles.upsellName}>
                {product.name}
              </Text>
              <Text style={styles.upsellMeta}>
                {formatCurrency(product.price)} - stock {product.stock}
              </Text>
            </View>
            <Pressable
              style={styles.upsellAddButton}
              onPress={(event) => {
                event.stopPropagation();
                onAdd(product);
              }}
            >
              <Plus color="#ffffff" size={16} strokeWidth={3} />
            </Pressable>
          </Pressable>
        ))}
      </View>
    </View>
  );
}

export function ReplacementSuggestionsPanel({
  onAdd,
  onDismiss,
  onOpen,
  styles,
  suggestions,
}: {
  suggestions: ReplacementSuggestion[];
  onAdd: (product: Product) => void;
  onDismiss: () => void;
  onOpen: (product: Product) => void;
  styles: CustomerStyles;
}) {
  if (suggestions.length === 0) {
    return null;
  }

  return (
    <View testID="replacement-suggestions-panel" style={styles.replacementPanel}>
      <View style={styles.replacementHeader}>
        <View>
          <Text style={styles.eyebrow}>Reemplazos</Text>
          <Text style={styles.replacementTitle}>Alternativas con stock</Text>
        </View>
        <Pressable style={styles.replacementDismissButton} onPress={onDismiss}>
          <X color="#64748b" size={17} strokeWidth={2.6} />
        </Pressable>
      </View>

      {suggestions.map((suggestion) => (
        <View key={`replacement-${suggestion.sourceProductId}`} style={styles.replacementGroup}>
          <Text numberOfLines={1} style={styles.replacementSource}>
            En lugar de {suggestion.sourceName}
          </Text>
          <View style={styles.upsellList}>
            {suggestion.products.map((product) => (
              <Pressable
                key={`${suggestion.sourceProductId}-${product.id}`}
                style={styles.upsellLine}
                onPress={() => onOpen(product)}
              >
                <Image source={{ uri: product.imageUrl }} style={styles.upsellImage as ImageStyle} />
                <View style={styles.upsellCopy}>
                  <Text numberOfLines={1} style={styles.upsellName}>
                    {product.name}
                  </Text>
                  <Text style={styles.upsellMeta}>
                    {formatCurrency(product.price)} - stock {product.stock}
                  </Text>
                </View>
                <Pressable
                  style={styles.upsellAddButton}
                  onPress={(event) => {
                    event.stopPropagation();
                    onAdd(product);
                  }}
                >
                  <Plus color="#ffffff" size={16} strokeWidth={3} />
                </Pressable>
              </Pressable>
            ))}
          </View>
        </View>
      ))}
    </View>
  );
}

export function FastCheckoutPanel({
  hasLastOrder,
  hasProfile,
  onFastCheckout,
  onRepeatLastOrder,
  styles,
}: {
  hasLastOrder: boolean;
  hasProfile: boolean;
  onFastCheckout: () => void;
  onRepeatLastOrder?: () => void;
  styles: CustomerStyles;
}) {
  return (
    <View style={styles.fastCheckoutPanel}>
      <View style={styles.fastCheckoutHeader}>
        <View style={styles.fastCheckoutIcon}>
          <Clock3 color="#ffffff" size={18} strokeWidth={2.6} />
        </View>
        <View style={styles.fastCheckoutCopy}>
          <Text style={styles.fastCheckoutTitle}>Checkout rapido</Text>
          <Text style={styles.fastCheckoutText}>
            {hasProfile ? 'Usa tus datos guardados y pasa directo a confirmar.' : 'Usa los datos de tu ultimo pedido.'}
          </Text>
        </View>
      </View>
      <View style={styles.fastCheckoutActions}>
        {hasLastOrder && onRepeatLastOrder ? (
          <Pressable style={styles.fastCheckoutSecondary} onPress={onRepeatLastOrder}>
            <RotateCcw color="#0f172a" size={15} strokeWidth={2.6} />
            <Text style={styles.fastCheckoutSecondaryText}>Repetir ultimo</Text>
          </Pressable>
        ) : null}
        <Pressable style={styles.fastCheckoutPrimary} onPress={onFastCheckout}>
          <ChevronRight color="#ffffff" size={16} strokeWidth={2.8} />
          <Text style={styles.fastCheckoutPrimaryText}>Ir a confirmar</Text>
        </Pressable>
      </View>
    </View>
  );
}

export function DeliveryCostPreviewPanel({
  onSelectZone,
  selectedZoneId,
  styles,
  subtotal,
}: {
  selectedZoneId: string;
  subtotal: number;
  onSelectZone: (zoneId: string) => void;
  styles: CustomerStyles;
}) {
  return (
    <View style={styles.deliveryPreviewPanel}>
      <View style={styles.deliveryPreviewHeader}>
        <View>
          <Text style={styles.eyebrow}>Delivery</Text>
          <Text style={styles.deliveryPreviewTitle}>Valida zona y costo antes de seguir</Text>
        </View>
        <Truck color="#0f766e" size={19} strokeWidth={2.5} />
      </View>

      <View style={styles.deliveryPreviewGrid}>
        {DELIVERY_ZONES.map((zone) => {
          const isSelected = selectedZoneId === zone.id;
          const fee = calculateDeliveryFee(zone.id, Math.max(0, subtotal));

          return (
            <Pressable
              key={`preview-${zone.id}`}
              style={[styles.deliveryPreviewCard, isSelected && styles.deliveryPreviewCardActive]}
              onPress={() => onSelectZone(zone.id)}
            >
              <Text style={[styles.deliveryPreviewName, isSelected && styles.deliveryPreviewNameActive]}>
                {zone.label}
              </Text>
              <Text style={[styles.deliveryPreviewPrice, isSelected && styles.deliveryPreviewPriceActive]}>
                {fee === 0 ? 'Gratis' : formatCurrency(fee)}
              </Text>
              <Text numberOfLines={2} style={[styles.deliveryPreviewHint, isSelected && styles.deliveryPreviewHintActive]}>
                {zone.hint}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}
