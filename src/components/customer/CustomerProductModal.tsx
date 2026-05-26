import { Modal, View } from 'react-native';

import type { Product } from '@appmayda/shared/customer';
import { customerStyles as styles } from '../../styles/customerStyles';
import { ProductDetailSheet } from './ProductDetailSheet';

export function CustomerProductModal({
  categoryName,
  favoriteProductIds,
  onAdd,
  onBuyNow,
  onClose,
  onOpenRelated,
  onToggleFavorite,
  product,
  relatedProducts,
}: {
  categoryName: string;
  favoriteProductIds: string[];
  product: Product | null;
  relatedProducts: Product[];
  onAdd: (product: Product) => void;
  onBuyNow: (product: Product) => void;
  onClose: () => void;
  onOpenRelated: (product: Product) => void;
  onToggleFavorite: (productId: string) => void;
}) {
  return (
    <Modal visible={product !== null} animationType="slide" transparent>
      <View style={styles.modalOverlay}>
        <View style={styles.modalCard}>
          {product ? (
            <ProductDetailSheet
              categoryName={categoryName}
              isFavorite={favoriteProductIds.includes(product.id)}
              product={product}
              relatedProducts={relatedProducts}
              onAdd={() => onAdd(product)}
              onBuyNow={() => onBuyNow(product)}
              onClose={onClose}
              onOpenRelated={onOpenRelated}
              onToggleFavorite={() => onToggleFavorite(product.id)}
            />
          ) : null}
        </View>
      </View>
    </Modal>
  );
}
