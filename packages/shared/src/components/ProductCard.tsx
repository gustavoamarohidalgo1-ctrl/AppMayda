import { Package, ShoppingCart, Star } from 'lucide-react-native';
import { Image, type ImageStyle, Pressable, StyleSheet, Text, View } from 'react-native';

import type { Product } from '../types/shop';
import { formatCurrency } from '../utils/currency';

type ProductCardProps = {
  product: Product;
  onAdd: () => void;
  onOpen: () => void;
};

export function ProductCard({ product, onAdd, onOpen }: ProductCardProps) {
  const isOutOfStock = product.stock <= 0;
  const isLowStock = !isOutOfStock && product.stock <= (product.minStock ?? 5);
  const displayTag = isOutOfStock ? 'Sin stock' : isLowStock ? 'Pocas unidades' : product.tag;

  return (
    <Pressable testID={`product-card-${product.id}`} style={styles.card} onPress={onOpen}>
      <View style={styles.imageWrap}>
        <Image source={{ uri: product.imageUrl }} style={styles.image as ImageStyle} />
        {displayTag ? <Text style={[styles.tag, isLowStock && styles.lowStockTag]}>{displayTag}</Text> : null}
        {product.rating ? (
          <View style={styles.ratingBadge}>
            <Star color="#f59e0b" fill="#f59e0b" size={13} />
            <Text style={styles.ratingText}>{product.rating.toFixed(1)}</Text>
          </View>
        ) : null}
      </View>

      <View style={styles.body}>
        <View>
          <Text numberOfLines={2} style={styles.name}>
            {product.name}
          </Text>

          <Text numberOfLines={2} style={styles.description}>
            {product.description}
          </Text>

          <View style={styles.stockRow}>
            <Package color="#64748b" size={14} />
            <Text style={styles.stockText}>{product.stock} disponibles</Text>
          </View>
          {product.soldCount ? <Text style={styles.soldText}>{product.soldCount} vendidos este mes</Text> : null}
        </View>

        <View style={styles.metaRow}>
          <View>
            {product.oldPrice ? <Text style={styles.oldPrice}>{formatCurrency(product.oldPrice)}</Text> : null}
            <Text style={styles.price}>{formatCurrency(product.price)}</Text>
            <Text style={styles.unit}>por {product.unit}</Text>
          </View>
          <Pressable
            disabled={isOutOfStock}
            testID={`add-product-${product.id}`}
            style={[styles.addButton, isOutOfStock && styles.addButtonDisabled]}
            onPress={(event) => {
              event.stopPropagation();
              onAdd();
            }}
          >
            {isOutOfStock ? (
              <Text style={styles.addButtonText}>Sin stock</Text>
            ) : (
              <>
                <ShoppingCart color="#ffffff" size={15} strokeWidth={2.8} />
                <Text style={styles.addButtonText}>Agregar</Text>
              </>
            )}
          </Pressable>
        </View>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: '#ffffff',
    borderColor: '#dbe4ee',
    borderRadius: 8,
    borderWidth: 1,
    elevation: 2,
    flexBasis: '48%',
    flexGrow: 1,
    maxWidth: '48.8%',
    minWidth: 156,
    overflow: 'hidden',
    shadowColor: '#0f172a',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.07,
    shadowRadius: 16,
  },
  imageWrap: {
    backgroundColor: '#f3f7fb',
    height: 136,
    position: 'relative',
  },
  image: {
    backgroundColor: '#f3f7fb',
    height: '100%',
    width: '100%',
  },
  body: {
    flex: 1,
    justifyContent: 'space-between',
    minHeight: 176,
    padding: 13,
  },
  name: {
    color: '#0f172a',
    fontSize: 15,
    fontWeight: '900',
    lineHeight: 19,
  },
  tag: {
    backgroundColor: '#2563eb',
    borderRadius: 6,
    color: '#ffffff',
    fontSize: 11,
    fontWeight: '900',
    overflow: 'hidden',
    paddingHorizontal: 8,
    paddingVertical: 4,
    position: 'absolute',
    left: 8,
    top: 8,
  },
  lowStockTag: {
    backgroundColor: '#b45309',
  },
  ratingBadge: {
    alignItems: 'center',
    backgroundColor: '#ffffff',
    borderColor: '#e2e8f0',
    borderWidth: 1,
    borderRadius: 8,
    bottom: 8,
    flexDirection: 'row',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 5,
    position: 'absolute',
    right: 8,
  },
  ratingText: {
    color: '#0f172a',
    fontSize: 11,
    fontWeight: '900',
  },
  description: {
    color: '#64748b',
    fontSize: 12,
    lineHeight: 17,
    marginTop: 6,
  },
  stockRow: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 5,
    marginTop: 8,
  },
  stockText: {
    color: '#64748b',
    fontSize: 12,
    fontWeight: '700',
  },
  soldText: {
    color: '#94a3b8',
    fontSize: 11,
    fontWeight: '700',
    marginTop: 4,
  },
  metaRow: {
    alignItems: 'flex-end',
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 14,
  },
  price: {
    color: '#0f766e',
    fontSize: 18,
    fontWeight: '900',
  },
  oldPrice: {
    color: '#94a3b8',
    fontSize: 12,
    fontWeight: '800',
    textDecorationLine: 'line-through',
  },
  unit: {
    color: '#94a3b8',
    fontSize: 12,
    fontWeight: '600',
    marginTop: 1,
  },
  addButton: {
    alignItems: 'center',
    backgroundColor: '#0b3b35',
    borderRadius: 8,
    flexDirection: 'row',
    gap: 6,
    height: 38,
    justifyContent: 'center',
    minWidth: 92,
    paddingHorizontal: 11,
  },
  addButtonDisabled: {
    backgroundColor: '#a8b3bd',
  },
  addButtonText: {
    color: '#ffffff',
    fontSize: 13,
    fontWeight: '900',
  },
});
