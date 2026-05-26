import { Plus, Sparkles } from 'lucide-react-native';
import { Image, type ImageStyle, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { AppIconButton, AppPanel } from '../ui';
import type { Product } from '../../types/shop';
import { formatCurrency } from '../../utils/currency';

export function ProductShelf({
  onAdd,
  onOpen,
  products,
  subtitle,
  title,
}: {
  onAdd: (product: Product) => void;
  onOpen: (product: Product) => void;
  products: Product[];
  subtitle: string;
  title: string;
}) {
  if (products.length === 0) {
    return null;
  }

  return (
    <AppPanel variant="surface" style={styles.shelf}>
      <View style={styles.header}>
        <View>
          <Text style={styles.eyebrow}>{title}</Text>
          <Text style={styles.title}>{subtitle}</Text>
        </View>
        <Sparkles color="#f59e0b" size={19} strokeWidth={2.4} />
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.row}>
        {products.map((product) => (
          <Pressable key={`${title}-${product.id}`} style={styles.card} onPress={() => onOpen(product)}>
            <Image source={{ uri: product.imageUrl }} style={styles.image as ImageStyle} />
            <Text numberOfLines={2} style={styles.name}>
              {product.name}
            </Text>
            <Text style={styles.price}>{formatCurrency(product.price)}</Text>
            <View style={styles.footer}>
              <Text style={styles.meta}>
                {product.stock <= (product.minStock ?? 5) ? 'Pocas unidades' : `${product.stock} disp.`}
              </Text>
              <AppIconButton
                accessibilityLabel={`Agregar ${product.name}`}
                disabled={product.stock <= 0}
                size={30}
                variant="primary"
                onPress={(event) => {
                  event.stopPropagation();
                  onAdd(product);
                }}
              >
                <Plus color="#ffffff" size={14} strokeWidth={3} />
              </AppIconButton>
            </View>
          </Pressable>
        ))}
      </ScrollView>
    </AppPanel>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: '#ffffff',
    borderColor: '#e2e8f0',
    borderRadius: 8,
    borderWidth: 1,
    padding: 10,
    width: 146,
  },
  eyebrow: {
    color: '#0f766e',
    fontSize: 11,
    fontWeight: '900',
    letterSpacing: 0,
    textTransform: 'uppercase',
  },
  footer: {
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 8,
  },
  header: {
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  image: {
    backgroundColor: '#eef4f8',
    borderRadius: 8,
    height: 86,
    width: '100%',
  },
  meta: {
    color: '#64748b',
    fontSize: 11,
    fontWeight: '800',
  },
  name: {
    color: '#0f172a',
    fontSize: 13,
    fontWeight: '900',
    lineHeight: 17,
    marginTop: 8,
    minHeight: 34,
  },
  price: {
    color: '#0f766e',
    fontSize: 14,
    fontWeight: '900',
    marginTop: 4,
  },
  row: {
    gap: 10,
    paddingTop: 12,
  },
  shelf: {
    padding: 14,
  },
  title: {
    color: '#0f172a',
    fontSize: 16,
    fontWeight: '900',
    marginTop: 2,
  },
});
