import {
  BadgeCheck,
  ChevronRight,
  Heart,
  MessageCircle,
  Package,
  ShoppingBag,
  ShoppingCart,
  Truck,
  X,
} from 'lucide-react-native';
import type { ReactNode } from 'react';
import {
  Image,
  type ImageStyle,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import { DELIVERY_PROMISE, formatCurrency, type Product } from '@appmayda/shared/customer';

type ProductDetailSheetProps = {
  categoryName: string;
  isFavorite: boolean;
  onAdd: () => void;
  onBuyNow: () => void;
  onClose: () => void;
  onOpenRelated: (product: Product) => void;
  onToggleFavorite: () => void;
  product: Product;
  relatedProducts: Product[];
};

export function ProductDetailSheet({
  categoryName,
  isFavorite,
  onAdd,
  onBuyNow,
  onClose,
  onOpenRelated,
  onToggleFavorite,
  product,
  relatedProducts,
}: ProductDetailSheetProps) {
  const hasStock = product.stock > 0;

  return (
    <ScrollView showsVerticalScrollIndicator={false}>
      <View style={styles.modalHandle} />
      <View style={styles.productSheetHero}>
        <Image resizeMode="cover" source={{ uri: product.imageUrl }} style={styles.productSheetImage as ImageStyle} />
        <View style={styles.productSheetShade} />
        <Pressable style={styles.modalClose} onPress={onClose}>
          <X color="#0f172a" size={21} />
        </Pressable>
        <View style={styles.productSheetBadges}>
          <Text style={styles.productSheetCategory}>{categoryName}</Text>
          {product.tag ? <Text style={styles.productSheetTag}>{product.tag}</Text> : null}
        </View>
      </View>

      <View style={styles.productSheetContent}>
        <View style={styles.productSheetTitleRow}>
          <View style={styles.productSheetTitleCopy}>
            <Text style={styles.productSheetTitle}>{product.name}</Text>
            <Text style={styles.productSheetDescription}>{product.description}</Text>
          </View>
          <Pressable style={styles.productSheetFavorite} onPress={onToggleFavorite}>
            <Heart
              color={isFavorite ? '#b42318' : '#0f172a'}
              fill={isFavorite ? '#b42318' : 'transparent'}
              size={18}
              strokeWidth={2.6}
            />
          </Pressable>
        </View>

        <View style={styles.productSheetPriceRow}>
          <View>
            <Text style={styles.productSheetPrice}>{formatCurrency(product.price)}</Text>
            {product.oldPrice ? (
              <Text style={styles.productSheetOldPrice}>{formatCurrency(product.oldPrice)}</Text>
            ) : null}
          </View>
          <View style={[styles.productSheetAvailability, !hasStock && styles.productSheetAvailabilityOff]}>
            <BadgeCheck color={hasStock ? '#0f766e' : '#b42318'} size={17} />
            <Text style={[styles.productSheetAvailabilityText, !hasStock && styles.productSheetAvailabilityTextOff]}>
              {hasStock ? `Stock ${product.stock}` : 'Sin stock'}
            </Text>
          </View>
        </View>

        <View style={styles.productSheetSignalGrid}>
          <ProductSignal icon={<Truck color="#2563eb" size={16} />} label="Entrega" value={DELIVERY_PROMISE} />
          <ProductSignal icon={<Package color="#0f766e" size={16} />} label="Unidad" value={product.unit} />
          <ProductSignal icon={<ShoppingBag color="#b45309" size={16} />} label="Ventas" value={String(product.soldCount ?? 0)} />
        </View>

        <View style={styles.productSheetActions}>
          <Pressable
            disabled={!hasStock}
            style={[styles.primaryButton, styles.productSheetPrimaryAction, !hasStock && styles.primaryButtonDisabled]}
            onPress={onAdd}
          >
            <ShoppingCart color="#ffffff" size={19} strokeWidth={2.6} />
            <Text style={styles.primaryButtonText}>{hasStock ? 'Agregar al carrito' : 'Producto sin stock'}</Text>
          </Pressable>
          <Pressable
            disabled={!hasStock}
            style={[styles.quickBuyButton, styles.productSheetSecondaryAction, !hasStock && styles.primaryButtonDisabled]}
            onPress={onBuyNow}
          >
            <MessageCircle color="#ffffff" size={18} strokeWidth={2.6} />
            <Text style={styles.quickBuyButtonText}>{hasStock ? 'Comprar ahora' : 'No disponible'}</Text>
          </Pressable>
        </View>

        {relatedProducts.length > 0 ? (
          <View style={styles.productSheetRelated}>
            <Text style={styles.productSheetRelatedTitle}>Tambien podria servirte</Text>
            {relatedProducts.map((relatedProduct) => (
              <Pressable
                key={`related-${relatedProduct.id}`}
                style={styles.productSheetRelatedLine}
                onPress={() => onOpenRelated(relatedProduct)}
              >
                <Image source={{ uri: relatedProduct.imageUrl }} style={styles.productSheetRelatedImage as ImageStyle} />
                <View style={styles.productSheetRelatedCopy}>
                  <Text numberOfLines={1} style={styles.productSheetRelatedName}>
                    {relatedProduct.name}
                  </Text>
                  <Text style={styles.productSheetRelatedMeta}>{formatCurrency(relatedProduct.price)}</Text>
                </View>
                <ChevronRight color="#64748b" size={17} />
              </Pressable>
            ))}
          </View>
        ) : null}
      </View>
    </ScrollView>
  );
}

function ProductSignal({ icon, label, value }: { icon: ReactNode; label: string; value: string }) {
  return (
    <View style={styles.productSignal}>
      <View style={styles.productSignalIcon}>{icon}</View>
      <Text style={styles.productSignalLabel}>{label}</Text>
      <Text numberOfLines={1} style={styles.productSignalValue}>
        {value}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  modalClose: {
    alignItems: 'center',
    backgroundColor: '#ffffff',
    borderRadius: 8,
    height: 38,
    justifyContent: 'center',
    position: 'absolute',
    right: 26,
    top: 28,
    width: 38,
    zIndex: 2,
  },
  modalHandle: {
    alignSelf: 'center',
    backgroundColor: '#cbd5e1',
    borderRadius: 8,
    height: 4,
    marginBottom: 12,
    marginTop: 10,
    width: 48,
  },
  primaryButton: {
    alignItems: 'center',
    backgroundColor: '#0f766e',
    borderRadius: 8,
    flexDirection: 'row',
    gap: 9,
    justifyContent: 'center',
    marginTop: 14,
    paddingHorizontal: 18,
    paddingVertical: 15,
  },
  primaryButtonDisabled: {
    backgroundColor: '#94a3b8',
  },
  primaryButtonText: {
    color: '#ffffff',
    fontSize: 16,
    fontWeight: '900',
  },
  productSheetActions: {
    gap: 10,
  },
  productSheetAvailability: {
    alignItems: 'center',
    backgroundColor: '#f0fdfa',
    borderRadius: 8,
    flexDirection: 'row',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  productSheetAvailabilityOff: {
    backgroundColor: '#fef2f2',
  },
  productSheetAvailabilityText: {
    color: '#0f766e',
    fontSize: 12,
    fontWeight: '900',
  },
  productSheetAvailabilityTextOff: {
    color: '#b42318',
  },
  productSheetBadges: {
    bottom: 14,
    flexDirection: 'row',
    gap: 8,
    left: 14,
    position: 'absolute',
    right: 14,
  },
  productSheetCategory: {
    backgroundColor: 'rgba(255, 255, 255, 0.92)',
    borderRadius: 8,
    color: '#0f172a',
    fontSize: 11,
    fontWeight: '900',
    overflow: 'hidden',
    paddingHorizontal: 10,
    paddingVertical: 7,
  },
  productSheetContent: {
    gap: 14,
    padding: 16,
  },
  productSheetDescription: {
    color: '#475569',
    fontSize: 14,
    fontWeight: '700',
    lineHeight: 21,
    marginTop: 7,
  },
  productSheetFavorite: {
    alignItems: 'center',
    backgroundColor: '#f8fafc',
    borderColor: '#e2e8f0',
    borderRadius: 8,
    borderWidth: 1,
    height: 42,
    justifyContent: 'center',
    width: 42,
  },
  productSheetHero: {
    backgroundColor: '#0b3b35',
    height: 248,
    overflow: 'hidden',
    position: 'relative',
  },
  productSheetImage: {
    height: '100%',
    width: '100%',
  },
  productSheetOldPrice: {
    color: '#94a3b8',
    fontSize: 13,
    fontWeight: '900',
    marginTop: 2,
    textDecorationLine: 'line-through',
  },
  productSheetPrice: {
    color: '#0f766e',
    fontSize: 26,
    fontWeight: '900',
  },
  productSheetPriceRow: {
    alignItems: 'center',
    backgroundColor: '#f8fafc',
    borderRadius: 8,
    flexDirection: 'row',
    justifyContent: 'space-between',
    padding: 12,
  },
  productSheetPrimaryAction: {
    marginTop: 0,
  },
  productSheetRelated: {
    borderTopColor: '#e2e8f0',
    borderTopWidth: 1,
    gap: 8,
    paddingTop: 12,
  },
  productSheetRelatedCopy: {
    flex: 1,
  },
  productSheetRelatedImage: {
    backgroundColor: '#eef4f8',
    borderRadius: 8,
    height: 46,
    width: 46,
  },
  productSheetRelatedLine: {
    alignItems: 'center',
    backgroundColor: '#f8fafc',
    borderRadius: 8,
    flexDirection: 'row',
    gap: 10,
    padding: 9,
  },
  productSheetRelatedMeta: {
    color: '#0f766e',
    fontSize: 12,
    fontWeight: '900',
    marginTop: 2,
  },
  productSheetRelatedName: {
    color: '#0f172a',
    fontSize: 13,
    fontWeight: '900',
  },
  productSheetRelatedTitle: {
    color: '#0f172a',
    fontSize: 14,
    fontWeight: '900',
  },
  productSheetSecondaryAction: {
    marginTop: 0,
  },
  productSheetShade: {
    backgroundColor: 'rgba(7, 31, 29, 0.22)',
    bottom: 0,
    left: 0,
    position: 'absolute',
    right: 0,
    top: 0,
  },
  productSheetSignalGrid: {
    flexDirection: 'row',
    gap: 8,
  },
  productSheetTag: {
    backgroundColor: '#2563eb',
    borderRadius: 8,
    color: '#ffffff',
    fontSize: 11,
    fontWeight: '900',
    overflow: 'hidden',
    paddingHorizontal: 10,
    paddingVertical: 7,
  },
  productSheetTitle: {
    color: '#0f172a',
    fontSize: 24,
    fontWeight: '900',
    lineHeight: 29,
  },
  productSheetTitleCopy: {
    flex: 1,
  },
  productSheetTitleRow: {
    alignItems: 'flex-start',
    flexDirection: 'row',
    gap: 12,
  },
  productSignal: {
    backgroundColor: '#ffffff',
    borderColor: '#e2e8f0',
    borderRadius: 8,
    borderWidth: 1,
    flex: 1,
    gap: 4,
    minHeight: 82,
    padding: 10,
  },
  productSignalIcon: {
    alignItems: 'center',
    backgroundColor: '#f8fafc',
    borderRadius: 8,
    height: 28,
    justifyContent: 'center',
    width: 28,
  },
  productSignalLabel: {
    color: '#64748b',
    fontSize: 10,
    fontWeight: '900',
    textTransform: 'uppercase',
  },
  productSignalValue: {
    color: '#0f172a',
    fontSize: 13,
    fontWeight: '900',
  },
  quickBuyButton: {
    alignItems: 'center',
    backgroundColor: '#2563eb',
    borderRadius: 8,
    flexDirection: 'row',
    gap: 9,
    justifyContent: 'center',
    marginTop: 10,
    paddingHorizontal: 18,
    paddingVertical: 15,
  },
  quickBuyButtonText: {
    color: '#ffffff',
    fontSize: 16,
    fontWeight: '900',
  },
});
