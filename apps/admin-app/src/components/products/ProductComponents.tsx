import {
  Image,
  type ImageStyle,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from 'react-native';
import {
  BarChart3,
  Boxes,
  CheckCircle2,
  Download,
  Edit3,
  Eye,
  EyeOff,
  Archive,
  ArchiveRestore,
  ImagePlus,
  PackagePlus,
  Plus,
} from 'lucide-react-native';

import type { Category, Product } from '@appmayda/shared/admin';
import type { StockMovement } from '@appmayda/shared/admin';
import type { AdminProductSort } from '@appmayda/shared/admin';
import { formatCurrency, getInventoryRisk, optimizeProductImageUrl } from '@appmayda/shared/admin';
import { styles } from '../../styles/adminStyles';
import type { ProductDraft } from '../../types/admin';

import { AdminField, EmptyAdminState } from '../common/AdminCommon';
import { formatOrderDate } from '../orders/orderPresentation';

const productSortOptions: Array<{ label: string; value: AdminProductSort }> = [
  { label: 'Mas vendidos', value: 'sales' },
  { label: 'Stock bajo', value: 'stockAsc' },
  { label: 'Mayor stock', value: 'stockDesc' },
  { label: 'Menor precio', value: 'priceAsc' },
  { label: 'Mayor precio', value: 'priceDesc' },
];

export function ProductCsvPanel({
  onChangeText,
  onExport,
  onImport,
  value,
}: {
  value: string;
  onChangeText: (value: string) => void;
  onExport: () => void;
  onImport: () => void;
}) {
  return (
    <View style={styles.csvPanel}>
      <View style={styles.analyticsHeader}>
        <View>
          <Text style={styles.controlKicker}>CSV</Text>
          <Text style={styles.controlTitle}>Importar o exportar productos</Text>
        </View>
        <Download color="#0f172a" size={21} strokeWidth={2.5} />
      </View>
      <TextInput
        multiline
        placeholder="Pega CSV con encabezados: id,name,description,price,stock,minStock,categoryId,imageUrl,unit,tag,active,barcode,cost,oldPrice"
        placeholderTextColor="#94a3b8"
        style={styles.csvInput}
        value={value}
        onChangeText={onChangeText}
      />
      <View style={styles.csvActions}>
        <Pressable style={styles.secondaryAction} onPress={onExport}>
          <Download color="#0f172a" size={15} />
          <Text style={styles.secondaryActionText}>Exportar</Text>
        </Pressable>
        <Pressable style={[styles.secondaryAction, !value.trim() && styles.secondaryActionDisabled]} disabled={!value.trim()} onPress={onImport}>
          <PackagePlus color="#0f172a" size={15} />
          <Text style={styles.secondaryActionText}>Importar</Text>
        </Pressable>
      </View>
    </View>
  );
}

export function ProductSortPanel({
  onSelectSort,
  selectedSort,
}: {
  selectedSort: AdminProductSort;
  onSelectSort: (sort: AdminProductSort) => void;
}) {
  return (
    <View style={styles.productSortPanel}>
      <View style={styles.productSortHeader}>
        <BarChart3 color="#0f172a" size={18} strokeWidth={2.5} />
        <Text style={styles.productSortTitle}>Orden inteligente</Text>
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.productSortRow}>
        {productSortOptions.map((option) => (
          <Pressable
            key={option.value}
            style={[styles.productSortChip, selectedSort === option.value && styles.productSortChipActive]}
            onPress={() => onSelectSort(option.value)}
          >
            <Text
              style={[
                styles.productSortChipText,
                selectedSort === option.value && styles.productSortChipTextActive,
              ]}
            >
              {option.label}
            </Text>
          </Pressable>
        ))}
      </ScrollView>
    </View>
  );
}

export function ProductAdminCard({
  canDelete,
  canEditStock,
  canToggleActive,
  categoryName,
  product,
  onDecrease,
  onEdit,
  onIncrease,
  onRemove,
  onRestore,
  onRestock,
  onOpenHistory,
  onToggleSelected,
  onToggleActive,
  selected,
}: {
  canDelete: boolean;
  canEditStock: boolean;
  canToggleActive: boolean;
  categoryName: string;
  product: Product;
  onDecrease: () => void;
  onEdit: () => void;
  onIncrease: () => void;
  onRemove: () => void;
  onRestore: () => void;
  onRestock: () => void;
  onOpenHistory: () => void;
  onToggleSelected: () => void;
  onToggleActive: () => void;
  selected: boolean;
}) {
  const isArchived = Boolean(product.archivedAt);
  const minStock = product.minStock ?? 5;
  const inventoryRisk = getInventoryRisk(product);
  const stockLabel = isArchived
    ? 'Archivado'
    : !product.active
    ? 'Pausado'
    : product.stock === 0
      ? 'Sin stock'
      : inventoryRisk.level === 'risk'
        ? 'Riesgo'
        : product.stock <= minStock
          ? 'Stock bajo'
          : 'Disponible';
  const stockPillStyle =
    isArchived
      ? styles.stockPillWarning
      : product.stock === 0
      ? styles.stockPillDanger
      : product.stock <= minStock || inventoryRisk.level === 'risk' || !product.active
        ? styles.stockPillWarning
        : styles.stockPillOk;
  const stockTextStyle =
    isArchived
      ? styles.stockPillTextWarning
      : product.stock === 0
      ? styles.stockPillTextDanger
      : product.stock <= minStock || inventoryRisk.level === 'risk' || !product.active
        ? styles.stockPillTextWarning
        : styles.stockPillTextOk;

  return (
    <View style={styles.productCard}>
      <Image source={{ uri: optimizeProductImageUrl(product.imageUrl, 420) }} style={styles.productImage as ImageStyle} />
      <View style={styles.productBody}>
        <View style={styles.productTopRow}>
          <Pressable style={styles.productSelectRow} onPress={onToggleSelected}>
            <View style={[styles.productSelectBox, selected && styles.productSelectBoxActive]}>
              {selected ? <CheckCircle2 color="#ffffff" size={14} strokeWidth={3} /> : null}
            </View>
            <Text numberOfLines={1} style={styles.productName}>
              {product.name}
            </Text>
          </Pressable>
          <View style={[styles.activePill, (!product.active || isArchived) && styles.inactivePill]}>
            {isArchived ? <Archive color="#64748b" size={13} /> : product.active ? <Eye color="#0f766e" size={13} /> : <EyeOff color="#64748b" size={13} />}
            <Text style={[styles.activePillText, (!product.active || isArchived) && styles.inactivePillText]}>
              {isArchived ? 'Archivado' : product.active ? 'Activo' : 'Pausado'}
            </Text>
          </View>
        </View>

        <Text numberOfLines={2} style={styles.productDescription}>
          {product.description}
        </Text>
        {isArchived ? (
          <Text numberOfLines={2} style={styles.productDescription}>
            Archivado por {product.archivedBy ?? 'admin'}{product.archiveReason ? ` · ${product.archiveReason}` : ''}
          </Text>
        ) : null}

        <View style={styles.productBadgesRow}>
          <View style={[styles.stockPill, stockPillStyle]}>
            <Text style={[styles.stockPillText, stockTextStyle]}>{stockLabel}</Text>
          </View>
          <Text numberOfLines={1} style={styles.categoryLabel}>
            {categoryName} · min. {minStock}{inventoryRisk.level === 'risk' ? ` · riesgo <= ${inventoryRisk.riskThreshold}` : ''}
          </Text>
          {product.barcode ? (
            <Text numberOfLines={1} style={styles.categoryLabel}>
              Codigo {product.barcode}
            </Text>
          ) : null}
        </View>

        <View style={styles.productMetaRow}>
          <View>
            <Text style={styles.productPrice}>{formatCurrency(product.price)}</Text>
            <Text style={styles.productUnit}>
              {product.cost ? `costo ${formatCurrency(product.cost)}` : `por ${product.unit}`}
            </Text>
          </View>
          {canEditStock && !isArchived ? (
            <View style={styles.stockControl}>
              <Pressable style={styles.stockButton} onPress={onDecrease}>
                <Text style={styles.stockButtonText}>-</Text>
              </Pressable>
              <Text style={styles.stockValue}>{product.stock}</Text>
              <Pressable style={styles.stockButton} onPress={onIncrease}>
                <Text style={styles.stockButtonText}>+</Text>
              </Pressable>
            </View>
          ) : (
            <Text style={styles.stockReadonlyValue}>{product.stock}</Text>
          )}
        </View>

        <View style={styles.productActions}>
          <Pressable style={styles.secondaryAction} onPress={onEdit}>
            <Edit3 color="#0f172a" size={15} />
            <Text style={styles.secondaryActionText}>Editar</Text>
          </Pressable>
          {isArchived && canDelete ? (
            <Pressable style={styles.secondaryAction} onPress={onRestore}>
              <ArchiveRestore color="#0f172a" size={15} />
              <Text style={styles.secondaryActionText}>Restaurar</Text>
            </Pressable>
          ) : canToggleActive ? (
            <Pressable style={styles.secondaryAction} onPress={onToggleActive}>
              {product.active ? <EyeOff color="#0f172a" size={15} /> : <Eye color="#0f172a" size={15} />}
              <Text style={styles.secondaryActionText}>{product.active ? 'Pausar venta' : 'Reactivar'}</Text>
            </Pressable>
          ) : null}
          {canEditStock && !isArchived ? (
            <Pressable style={styles.secondaryAction} onPress={onRestock}>
              <PackagePlus color="#0f172a" size={15} />
              <Text style={styles.secondaryActionText}>Entrada +10</Text>
            </Pressable>
          ) : null}
          <Pressable style={styles.secondaryAction} onPress={onOpenHistory}>
            <Boxes color="#0f172a" size={15} />
            <Text style={styles.secondaryActionText}>Historial</Text>
          </Pressable>
          {canDelete && !isArchived ? (
            <Pressable style={styles.dangerAction} onPress={onRemove}>
              <Archive color="#b42318" size={15} />
              <Text style={styles.dangerActionText}>Archivar</Text>
            </Pressable>
          ) : null}
        </View>
      </View>
    </View>
  );
}

export function ProductModal({
  canEditPrice,
  canEditStock,
  canEditVisibility,
  categories,
  draft,
  isUploadingImage,
  lockWarning,
  locked,
  onChange,
  onClose,
  onPickImage,
  onSave,
}: {
  canEditPrice: boolean;
  canEditStock: boolean;
  canEditVisibility: boolean;
  categories: Category[];
  draft: ProductDraft | null;
  isUploadingImage?: boolean;
  lockWarning?: string | null;
  locked?: boolean;
  onChange: (field: keyof ProductDraft, value: string | boolean) => void;
  onClose: () => void;
  onPickImage: () => void;
  onSave: () => void;
}) {
  return (
    <Modal visible={draft !== null} animationType="slide" transparent>
      <View style={styles.modalOverlay}>
        <KeyboardAvoidingView
          behavior={Platform.select({ ios: 'padding', android: undefined })}
          style={styles.modalKeyboard}
        >
          <View style={styles.modalCard}>
            {draft ? (
              <>
                <View style={styles.modalHeader}>
                  <View>
                    <Text style={styles.modalTitle}>{draft.id ? 'Editar producto' : 'Nuevo producto'}</Text>
                    <Text style={styles.modalCaption}>Los cambios quedan guardados localmente.</Text>
                  </View>
                  <Pressable style={styles.modalClose} onPress={onClose}>
                    <Text style={styles.modalCloseText}>Cerrar</Text>
                  </Pressable>
                </View>
                {lockWarning ? (
                  <View style={styles.diagnosticsLine}>
                    <View style={styles.diagnosticsCopy}>
                      <Text style={styles.diagnosticsEntity}>Edicion en vivo</Text>
                      <Text style={styles.diagnosticsError}>{lockWarning}</Text>
                    </View>
                  </View>
                ) : null}

                <ScrollView showsVerticalScrollIndicator={false}>
                  <AdminField label="Nombre" value={draft.name} onChangeText={(value) => onChange('name', value)} />
                  <AdminField
                    label="Descripcion"
                    multiline
                    value={draft.description}
                    onChangeText={(value) => onChange('description', value)}
                  />
                  <View style={styles.twoColumns}>
                    <AdminField
                      editable={canEditPrice}
                      keyboardType="decimal-pad"
                      label="Costo"
                      value={draft.cost}
                      onChangeText={(value) => onChange('cost', value)}
                    />
                    <AdminField
                      editable={canEditPrice}
                      keyboardType="decimal-pad"
                      label="Precio"
                      value={draft.price}
                      onChangeText={(value) => onChange('price', value)}
                    />
                    <AdminField
                      editable={canEditStock}
                      keyboardType="number-pad"
                      label="Stock"
                      value={draft.stock}
                      onChangeText={(value) => onChange('stock', value)}
                    />
                  </View>
                  <View style={styles.twoColumns}>
                    <AdminField
                      editable={canEditStock}
                      keyboardType="number-pad"
                      label="Stock minimo"
                      value={draft.minStock}
                      onChangeText={(value) => onChange('minStock', value)}
                    />
                    <AdminField
                      editable={canEditPrice}
                      keyboardType="decimal-pad"
                      label="Precio anterior"
                      value={draft.oldPrice}
                      onChangeText={(value) => onChange('oldPrice', value)}
                    />
                  </View>
                  <View style={styles.twoColumns}>
                    <AdminField label="Unidad" value={draft.unit} onChangeText={(value) => onChange('unit', value)} />
                    <AdminField
                      keyboardType="number-pad"
                      label="Codigo de barras"
                      value={draft.barcode}
                      onChangeText={(value) => onChange('barcode', value)}
                    />
                  </View>
                  <AdminField
                    label="URL de imagen"
                    value={draft.imageUrl}
                    onChangeText={(value) => onChange('imageUrl', value)}
                  />
                  <View style={styles.productActions}>
                    {draft.imageUrl.trim() ? (
                      <Image
                        source={{ uri: optimizeProductImageUrl(draft.imageUrl, 420) }}
                        style={styles.productImage as ImageStyle}
                      />
                    ) : null}
                    <Pressable
                      disabled={isUploadingImage}
                      style={[styles.secondaryAction, isUploadingImage && styles.secondaryActionDisabled]}
                      onPress={onPickImage}
                    >
                      <ImagePlus color="#0f172a" size={15} />
                      <Text style={styles.secondaryActionText}>
                        {isUploadingImage ? 'Subiendo...' : 'Subir imagen'}
                      </Text>
                    </Pressable>
                  </View>
                  <AdminField label="Etiqueta" value={draft.tag} onChangeText={(value) => onChange('tag', value)} />

                  <Text style={styles.fieldLabel}>Categoria</Text>
                  <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.categoryPicker}>
                    {categories
                      .filter((category) => category.id !== 'all')
                      .map((category) => (
                        <Pressable
                          key={category.id}
                          style={[
                            styles.categoryOption,
                            draft.categoryId === category.id && styles.categoryOptionActive,
                          ]}
                          onPress={() => onChange('categoryId', category.id)}
                        >
                          <Text
                            style={[
                              styles.categoryOptionText,
                              draft.categoryId === category.id && styles.categoryOptionTextActive,
                            ]}
                          >
                            {category.name}
                          </Text>
                        </Pressable>
                      ))}
                  </ScrollView>

                  <Pressable
                    disabled={!canEditVisibility}
                    style={[
                      styles.visibilityOption,
                      draft.active && styles.visibilityOptionActive,
                      !canEditVisibility && styles.visibilityOptionDisabled,
                    ]}
                    onPress={() => onChange('active', !draft.active)}
                  >
                    {draft.active ? <Eye color="#0f766e" size={18} /> : <EyeOff color="#64748b" size={18} />}
                    <View style={styles.visibilityCopy}>
                      <Text style={styles.visibilityTitle}>
                        {draft.active ? 'Disponible para venta' : 'No disponible temporalmente'}
                      </Text>
                      <Text style={styles.visibilityText}>Controla si el cliente puede comprarlo ahora.</Text>
                    </View>
                  </Pressable>
                </ScrollView>

                <Pressable
                  disabled={locked}
                  style={[styles.primaryButton, locked && styles.primaryButtonDisabled]}
                  onPress={onSave}
                >
                  <Plus color="#ffffff" size={18} strokeWidth={2.7} />
                  <Text style={styles.primaryButtonText}>Guardar producto</Text>
                </Pressable>
              </>
            ) : null}
          </View>
        </KeyboardAvoidingView>
      </View>
    </Modal>
  );
}

export function ProductHistoryModal({
  movements,
  onClose,
  product,
  visible,
}: {
  movements: StockMovement[];
  onClose: () => void;
  product: Product | null;
  visible: boolean;
}) {
  return (
    <Modal visible={visible} animationType="slide" transparent>
      <View style={styles.modalOverlay}>
        <View style={styles.modalCard}>
          <View style={styles.modalHeader}>
            <View>
              <Text style={styles.modalTitle}>Historial de producto</Text>
              <Text style={styles.modalCaption}>{product?.name ?? 'Producto no encontrado'}</Text>
            </View>
            <Pressable style={styles.modalClose} onPress={onClose}>
              <Text style={styles.modalCloseText}>Cerrar</Text>
            </Pressable>
          </View>

          <ScrollView showsVerticalScrollIndicator={false}>
            {movements.length === 0 ? (
              <EmptyAdminState title="Sin movimientos" text="Este producto aun no tiene historial registrado." />
            ) : (
              movements.map((movement) => (
                <View key={movement.id} style={styles.movementLine}>
                  <View style={styles.movementQuantityBox}>
                    <Text style={styles.movementQuantity}>
                      {movement.quantity > 0 ? `+${movement.quantity}` : movement.quantity}
                    </Text>
                  </View>
                  <View style={styles.movementCopy}>
                    <Text style={styles.movementProduct}>{movement.reason}</Text>
                    <Text style={styles.movementReason}>{formatOrderDate(movement.createdAt)}</Text>
                  </View>
                  <Text style={styles.movementStock}>{movement.nextStock}</Text>
                </View>
              ))
            )}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}
