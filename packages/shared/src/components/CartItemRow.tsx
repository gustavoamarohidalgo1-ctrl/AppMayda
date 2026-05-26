import { Minus, Plus, Trash2 } from 'lucide-react-native';
import { Image, type ImageStyle, Pressable, StyleSheet, Text, View } from 'react-native';

import type { CartLine, Product } from '../types/shop';
import { formatCurrency } from '../utils/currency';

type CartProductLine = CartLine & {
  product: Product;
};

type CartItemRowProps = {
  item: CartProductLine;
  onDecrease: () => void;
  onIncrease: () => void;
  onRemove: () => void;
};

export function CartItemRow({ item, onDecrease, onIncrease, onRemove }: CartItemRowProps) {
  return (
    <View style={styles.row}>
      <Image source={{ uri: item.product.imageUrl }} style={styles.image as ImageStyle} />
      <View style={styles.body}>
        <View style={styles.headerRow}>
          <Text numberOfLines={1} style={styles.name}>
            {item.product.name}
          </Text>
          <Pressable onPress={onRemove} style={styles.removeButton}>
            <Trash2 color="#b42318" size={16} strokeWidth={2.5} />
          </Pressable>
        </View>
        <View style={styles.priceRow}>
          <Text style={styles.price}>{formatCurrency(item.product.price * item.quantity)}</Text>
          <Text style={styles.unitPrice}>{formatCurrency(item.product.price)} c/u</Text>
        </View>
        <View style={styles.quantityRow}>
          <Pressable style={styles.quantityButton} onPress={onDecrease}>
            <Minus color="#0f172a" size={16} strokeWidth={2.8} />
          </Pressable>
          <Text style={styles.quantityText}>{item.quantity}</Text>
          <Pressable style={styles.quantityButton} onPress={onIncrease}>
            <Plus color="#0f172a" size={16} strokeWidth={2.8} />
          </Pressable>
          <View style={styles.stockPill}>
            <Text style={styles.stockText}>Stock {item.product.stock}</Text>
          </View>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    backgroundColor: '#ffffff',
    borderColor: '#e2e8f0',
    borderRadius: 8,
    borderWidth: 1,
    elevation: 1,
    flexDirection: 'row',
    gap: 12,
    padding: 10,
    shadowColor: '#0f172a',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.05,
    shadowRadius: 12,
  },
  image: {
    backgroundColor: '#eef4f8',
    borderRadius: 8,
    height: 82,
    width: 78,
  },
  body: {
    flex: 1,
    justifyContent: 'space-between',
  },
  headerRow: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 8,
  },
  name: {
    color: '#0f172a',
    flex: 1,
    fontSize: 15,
    fontWeight: '900',
  },
  removeButton: {
    alignItems: 'center',
    backgroundColor: '#fef2f2',
    borderRadius: 8,
    height: 32,
    justifyContent: 'center',
    width: 32,
  },
  priceRow: {
    alignItems: 'baseline',
    flexDirection: 'row',
    gap: 8,
    marginTop: 4,
  },
  price: {
    color: '#0f766e',
    fontSize: 16,
    fontWeight: '900',
  },
  unitPrice: {
    color: '#94a3b8',
    fontSize: 12,
    fontWeight: '700',
  },
  quantityRow: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 8,
    marginTop: 8,
  },
  quantityButton: {
    alignItems: 'center',
    backgroundColor: '#eef2f7',
    borderRadius: 8,
    height: 30,
    justifyContent: 'center',
    width: 30,
  },
  quantityText: {
    color: '#0f172a',
    fontSize: 15,
    fontWeight: '900',
    minWidth: 22,
    textAlign: 'center',
  },
  stockText: {
    color: '#475569',
    fontSize: 12,
    fontWeight: '800',
  },
  stockPill: {
    backgroundColor: '#eef6f4',
    borderRadius: 8,
    marginLeft: 4,
    paddingHorizontal: 8,
    paddingVertical: 6,
  },
});
