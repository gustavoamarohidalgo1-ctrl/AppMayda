import { useState } from 'react';
import { Alert } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import type { Dispatch, SetStateAction } from 'react';

import {
  type AuditEntityType,
  type AuditEvent,
  type Category,
  type Product,
  type StockMovement,
  buildCriticalApprovalRequirement,
  buildStrongConfirmationPhrase,
  cleanupOrphanProductImages,
  createPurchaseEntry,
  evaluateProductPricing,
  exportTextFile,
  formatCurrency,
  normalizeStoreId,
  recordStockMovement,
  savePurchaseEntry,
  shouldRequireLargeStockAdjustmentApproval,
  syncAdminStockAdjustment,
  uploadProductImage,
  normalizeBarcode,
  validateBarcode,
} from '@appmayda/shared/admin';
import {
  createProductId,
  saveProductPatch,
  saveProductRecord,
  saveProducts,
} from '@appmayda/shared/catalog';

import type { ProductDraft, StrongConfirmationRequest } from '../types/admin';

type RecordAdminAudit = (
  action: string,
  entityType: AuditEntityType,
  entityId: string,
  detail: string,
  riskLevel?: AuditEvent['riskLevel'],
  metadata?: AuditEvent['metadata'],
) => Promise<void>;

type UseAdminProductMutationsParams = {
  adminCategories: Category[];
  canCreateProducts: boolean;
  canDeleteProducts: boolean;
  canEditProductDetails: boolean;
  canEditProductPrice: boolean;
  canEditProductStock: boolean;
  canEditProductVisibility: boolean;
  canExportProducts: boolean;
  currentAdminEmail?: string;
  currentStoreId: string;
  onRecordAudit: RecordAdminAudit;
  persistBackupRecord: (reason: string) => Promise<unknown>;
  productCsvDraft: string;
  productDraft: ProductDraft | null;
  productExportRows?: Product[];
  products: Product[];
  requestStrongConfirmation: (request: StrongConfirmationRequest) => void;
  selectedProductIds: string[];
  setProductCsvDraft: Dispatch<SetStateAction<string>>;
  setProductDraft: Dispatch<SetStateAction<ProductDraft | null>>;
  setProducts: Dispatch<SetStateAction<Product[]>>;
  setSelectedProductIds: Dispatch<SetStateAction<string[]>>;
  setStockMovements: Dispatch<SetStateAction<StockMovement[]>>;
};

const placeholderImage =
  'https://images.unsplash.com/photo-1542838132-92c53300491e?auto=format&fit=crop&w=900&q=80';

const emptyDraft: ProductDraft = {
  name: '',
  description: '',
  cost: '',
  price: '',
  oldPrice: '',
  stock: '',
  minStock: '5',
  categoryId: 'groceries',
  imageUrl: '',
  unit: 'unidad',
  tag: '',
  active: true,
  barcode: '',
};

const createExportTimestamp = () => new Date().toISOString().replace(/[:.]/g, '-');

const escapeCsvValue = (value: string) => `"${value.replace(/"/g, '""')}"`;

const parseCsvLine = (line: string) => {
  const values: string[] = [];
  let currentValue = '';
  let isQuoted = false;

  for (let index = 0; index < line.length; index += 1) {
    const char = line[index];
    const nextChar = line[index + 1];

    if (char === '"' && isQuoted && nextChar === '"') {
      currentValue += '"';
      index += 1;
      continue;
    }

    if (char === '"') {
      isQuoted = !isQuoted;
      continue;
    }

    if (char === ',' && !isQuoted) {
      values.push(currentValue);
      currentValue = '';
      continue;
    }

    currentValue += char;
  }

  values.push(currentValue);
  return values;
};

export function useAdminProductMutations({
  adminCategories,
  canCreateProducts,
  canDeleteProducts,
  canEditProductDetails,
  canEditProductPrice,
  canEditProductStock,
  canEditProductVisibility,
  canExportProducts,
  currentAdminEmail,
  currentStoreId,
  onRecordAudit,
  persistBackupRecord,
  productCsvDraft,
  productDraft,
  productExportRows,
  products,
  requestStrongConfirmation,
  selectedProductIds,
  setProductCsvDraft,
  setProductDraft,
  setProducts,
  setSelectedProductIds,
  setStockMovements,
}: UseAdminProductMutationsParams) {
  const [isUploadingProductImage, setIsUploadingProductImage] = useState(false);

  const showProductConflictAlert = () => {
    Alert.alert(
      'Producto actualizado por otra sesion',
      'Recarga el catalogo antes de guardar para no sobrescribir cambios recientes de stock, precio o visibilidad.',
    );
  };

  const adjustStock = async (
    productId: string,
    amount: number,
    reason = 'Ajuste manual de stock',
    sourceProducts = products,
    skipLargeStockApproval = false,
  ) => {
    if (!canEditProductStock) {
      Alert.alert('Accion no permitida', 'Tu rol no puede modificar stock.');
      return sourceProducts;
    }

    const currentProduct = sourceProducts.find((product) => product.id === productId);

    if (!currentProduct) {
      return sourceProducts;
    }

    const nextStock = Math.max(0, currentProduct.stock + amount);
    const realAmount = nextStock - currentProduct.stock;

    if (realAmount === 0) {
      return sourceProducts;
    }

    if (
      !skipLargeStockApproval &&
      shouldRequireLargeStockAdjustmentApproval(currentProduct.stock, nextStock)
    ) {
      const approval = buildCriticalApprovalRequirement({
        action: 'stock_adjustment_large',
        currentLabel: String(currentProduct.stock),
        nextLabel: String(nextStock),
        targetLabel: currentProduct.name,
      });

      requestStrongConfirmation({
        action: 'approve_stock_adjustment',
        approvalRequirement: approval,
        detail: approval.detail,
        entityId: productId,
        entityType: 'stock',
        message: approval.message,
        minimumReasonLength: approval.minimumReasonLength,
        onConfirm: async () => {
          await adjustStock(productId, amount, reason, sourceProducts, true);
        },
        phrase: buildStrongConfirmationPhrase('approve_stock_adjustment', currentProduct.name),
        reasonLabel: 'Motivo del ajuste',
        reasonRequired: approval.requiresReason,
        requiresRemote: true,
        requiresOwnerApproval: approval.requiresOwner,
        title: approval.title,
      });
      return sourceProducts;
    }

    const nextProducts = sourceProducts.map((product) =>
      product.id === productId ? { ...product, stock: nextStock } : product,
    );

    setProducts(nextProducts);
    await saveProducts(nextProducts, { syncRemote: false });
    const movement = await recordStockMovement({
      productId,
      productName: currentProduct.name,
      quantity: realAmount,
      previousStock: currentProduct.stock,
      nextStock,
      storeId: normalizeStoreId(currentProduct.storeId ?? currentStoreId),
      type: realAmount > 0 ? 'entry' : 'adjustment',
      reason,
    }, { syncRemote: false });
    setStockMovements((current) => [movement, ...current].slice(0, 80));

    if (realAmount > 0) {
      await savePurchaseEntry(
        createPurchaseEntry({
          note: reason,
          product: currentProduct,
          quantity: realAmount,
          unitCost: currentProduct.cost ?? 0,
        }),
      );
    } else {
      await syncAdminStockAdjustment({
        productId,
        productName: currentProduct.name,
        quantityDelta: realAmount,
        reason,
        storeId: normalizeStoreId(currentProduct.storeId ?? currentStoreId),
      });
    }

    await onRecordAudit(
      'stock_adjusted',
      'stock',
      productId,
      `${currentProduct.name}: ${realAmount > 0 ? '+' : ''}${realAmount}`,
      'normal',
      { storeId: normalizeStoreId(currentProduct.storeId ?? currentStoreId) },
    );
    return nextProducts;
  };

  const openProductModal = (product?: Product) => {
    if (!product) {
      if (!canCreateProducts) {
        Alert.alert('Accion no permitida', 'Tu rol no puede crear productos nuevos ni definir precios.');
        return;
      }

      setProductDraft(emptyDraft);
      return;
    }

    if (!canEditProductDetails && !canEditProductPrice && !canEditProductStock && !canEditProductVisibility) {
      Alert.alert('Accion no permitida', 'Tu rol no puede editar productos.');
      return;
    }

    setProductDraft({
      id: product.id,
      name: product.name,
      description: product.description,
      cost: product.cost ? String(product.cost) : '',
      price: String(product.price),
      oldPrice: product.oldPrice ? String(product.oldPrice) : '',
      stock: String(product.stock),
      minStock: String(product.minStock ?? 5),
      categoryId: product.categoryId,
      imageUrl: product.imageUrl,
      unit: product.unit,
      tag: product.tag ?? '',
      active: product.active,
      barcode: product.barcode ?? '',
    });
  };

  const updateDraft = (field: keyof ProductDraft, value: string | boolean) => {
    setProductDraft((current) => (current ? { ...current, [field]: value } : current));
  };

  const pickProductImage = async () => {
    if (!productDraft) {
      return;
    }

    if (!canEditProductDetails && !canCreateProducts) {
      Alert.alert('Accion no permitida', 'Tu rol no puede cambiar imagenes del catalogo.');
      return;
    }

    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();

    if (!permission.granted) {
      Alert.alert('Permiso requerido', 'Autoriza acceso a fotos para subir imagenes de producto.');
      return;
    }

    const result = await ImagePicker.launchImageLibraryAsync({
      allowsEditing: true,
      aspect: [4, 3],
      mediaTypes: ['images'],
      quality: 0.82,
      selectionLimit: 1,
    });

    if (result.canceled || !result.assets[0]) {
      return;
    }

    const asset = result.assets[0];
    const productId = productDraft.id ?? createProductId();

    setIsUploadingProductImage(true);

    try {
      const imageUrl = await uploadProductImage({
        fileName: asset.fileName,
        fileSize: asset.fileSize,
        mimeType: asset.mimeType,
        productId,
        uri: asset.uri,
      });

      setProductDraft((current) =>
        current
          ? {
              ...current,
              id: current.id ?? productId,
              imageUrl,
            }
          : current,
      );
      await onRecordAudit(
        'product_image_uploaded',
        'product',
        productId,
        `${productDraft.name.trim() || productId}: imagen del catalogo subida`,
        'normal',
        {
          file_name: asset.fileName ?? null,
          file_size: asset.fileSize ?? null,
          image_url: imageUrl,
          mime_type: asset.mimeType ?? null,
          storeId: currentStoreId,
        },
      );
      await cleanupOrphanProductImages(24).catch(() => undefined);
    } catch (error) {
      Alert.alert(
        'No se pudo subir la imagen',
        error instanceof Error ? error.message : 'Valida formato, tamano y sesion de Supabase.',
      );
    } finally {
      setIsUploadingProductImage(false);
    }
  };

  const persistProductDraft = async (skipPriceApproval = false, skipStockApproval = false) => {
    if (!productDraft) {
      return;
    }

    const price = Number(productDraft.price);
    const cost = Number(productDraft.cost);
    const oldPrice = Number(productDraft.oldPrice);
    const stock = Number.parseInt(productDraft.stock, 10);
    const minStock = Number.parseInt(productDraft.minStock, 10);

    if (
      !productDraft.name.trim() ||
      Number.isNaN(price) ||
      price <= 0 ||
      (productDraft.cost.trim() && (Number.isNaN(cost) || cost < 0)) ||
      Number.isNaN(stock) ||
      Number.isNaN(minStock)
    ) {
      Alert.alert('Producto incompleto', 'Completa nombre, precio, stock y minimo correctamente.');
      return;
    }

    const currentProduct = productDraft.id ? products.find((product) => product.id === productDraft.id) : undefined;
    const draftCost = productDraft.cost.trim() && !Number.isNaN(cost) ? cost : undefined;
    const draftOldPrice = productDraft.oldPrice.trim() && !Number.isNaN(oldPrice) ? oldPrice : undefined;
    const draftStock = Math.max(0, stock);
    const draftMinStock = Math.max(0, minStock);
    const draftBarcode = normalizeBarcode(productDraft.barcode);
    const priceChanged = currentProduct
      ? currentProduct.price !== price ||
        currentProduct.cost !== draftCost ||
        currentProduct.oldPrice !== draftOldPrice
      : false;
    const stockChanged = currentProduct
      ? currentProduct.stock !== draftStock || (currentProduct.minStock ?? 5) !== draftMinStock
      : false;

    if (!currentProduct && !canCreateProducts) {
      Alert.alert('Accion no permitida', 'Solo el dueno puede crear productos nuevos.');
      return;
    }

    if (draftBarcode && !validateBarcode(draftBarcode).valid) {
      Alert.alert('Codigo invalido', 'Ingresa un EAN/UPC valido con digito verificador correcto.');
      return;
    }

    if (
      draftBarcode &&
      products.some((product) => product.id !== currentProduct?.id && normalizeBarcode(product.barcode) === draftBarcode)
    ) {
      Alert.alert('Codigo duplicado', 'Ese codigo de barras ya esta asignado a otro producto.');
      return;
    }

    if (currentProduct) {
      if (priceChanged && !canEditProductPrice) {
        Alert.alert('Precio protegido', 'Tu rol puede ajustar stock, pero no cambiar precio, costo ni precio anterior.');
        return;
      }

      if (stockChanged && !canEditProductStock) {
        Alert.alert('Stock protegido', 'Tu rol no puede cambiar stock ni stock minimo.');
        return;
      }

      if (currentProduct.active !== productDraft.active && !canEditProductVisibility) {
        Alert.alert('Disponibilidad protegida', 'Tu rol no puede pausar o reactivar productos.');
        return;
      }
    }

    const nextProduct: Product = {
      id: productDraft.id ?? createProductId(),
      name: productDraft.name.trim(),
      description: productDraft.description.trim() || 'Producto disponible para pedido.',
      cost: draftCost,
      price,
      oldPrice: draftOldPrice,
      stock: draftStock,
      minStock: draftMinStock,
      categoryId: productDraft.categoryId,
      imageUrl: productDraft.imageUrl.trim() || placeholderImage,
      unit: productDraft.unit.trim() || 'unidad',
      tag: productDraft.tag.trim() || undefined,
      rating: currentProduct?.rating ?? 4.7,
      soldCount: currentProduct?.soldCount ?? 0,
      storeId: normalizeStoreId(currentProduct?.storeId ?? currentStoreId),
      active: productDraft.active,
      barcode: draftBarcode || undefined,
    };
    const pricingSignal = evaluateProductPricing(nextProduct);

    if (canEditProductPrice && pricingSignal.status === 'blocked') {
      Alert.alert(
        'Precio bloqueado por margen',
        `El precio de ${nextProduct.name} queda por debajo del margen minimo. Precio minimo sugerido: ${formatCurrency(pricingSignal.minAllowedPrice)}.`,
      );
      return;
    }

    if (
      currentProduct &&
      priceChanged &&
      !skipPriceApproval &&
      Math.abs(nextProduct.price - currentProduct.price) / Math.max(currentProduct.price, 1) >= 0.15
    ) {
      const approval = buildCriticalApprovalRequirement({
        action: 'price_change_large',
        currentLabel: formatCurrency(currentProduct.price),
        nextLabel: formatCurrency(nextProduct.price),
        targetLabel: nextProduct.name,
      });

      requestStrongConfirmation({
        action: 'approve_price_change',
        approvalRequirement: approval,
        detail: approval.detail,
        entityId: nextProduct.id,
        entityType: 'product',
        message: approval.message,
        minimumReasonLength: approval.minimumReasonLength,
        onConfirm: () => persistProductDraft(true, skipStockApproval),
        phrase: buildStrongConfirmationPhrase('approve_price_change', nextProduct.name),
        reasonLabel: 'Motivo del cambio de precio',
        reasonRequired: approval.requiresReason,
        requiresRemote: true,
        requiresOwnerApproval: approval.requiresOwner,
        title: approval.title,
      });
      return;
    }

    if (
      currentProduct &&
      stockChanged &&
      !skipStockApproval &&
      shouldRequireLargeStockAdjustmentApproval(currentProduct.stock, nextProduct.stock)
    ) {
      const approval = buildCriticalApprovalRequirement({
        action: 'stock_adjustment_large',
        currentLabel: String(currentProduct.stock),
        nextLabel: String(nextProduct.stock),
        targetLabel: nextProduct.name,
      });

      requestStrongConfirmation({
        action: 'approve_stock_adjustment',
        approvalRequirement: approval,
        detail: approval.detail,
        entityId: nextProduct.id,
        entityType: 'stock',
        message: approval.message,
        minimumReasonLength: approval.minimumReasonLength,
        onConfirm: () => persistProductDraft(skipPriceApproval, true),
        phrase: buildStrongConfirmationPhrase('approve_stock_adjustment', nextProduct.name),
        reasonLabel: 'Motivo del ajuste de stock',
        reasonRequired: approval.requiresReason,
        requiresRemote: true,
        requiresOwnerApproval: approval.requiresOwner,
        title: approval.title,
      });
      return;
    }

    let savedProducts = products;

    if (currentProduct) {
      try {
        const productPatch = {
          ...(canEditProductVisibility ? { active: nextProduct.active } : {}),
          ...(canEditProductDetails
            ? {
                categoryId: nextProduct.categoryId,
                description: nextProduct.description,
                imageUrl: nextProduct.imageUrl,
                name: nextProduct.name,
                tag: nextProduct.tag,
                unit: nextProduct.unit,
                barcode: nextProduct.barcode,
              }
            : {}),
          ...(canEditProductPrice
            ? {
                cost: nextProduct.cost,
                oldPrice: nextProduct.oldPrice,
                price: nextProduct.price,
              }
            : {}),
          ...(canEditProductStock ? { minStock: nextProduct.minStock } : {}),
        };
        const savedPatch = await saveProductPatch(
          products,
          currentProduct.id,
          productPatch,
          { expectedUpdatedAt: currentProduct.updatedAt },
        );
        savedProducts = savedPatch.products;
        setProducts(savedProducts);
      } catch {
        showProductConflictAlert();
        return;
      }
    } else {
      const savedRecord = await saveProductRecord(products, nextProduct);
      savedProducts = savedRecord.products;
      setProducts(savedProducts);
    }

    if (!currentProduct && nextProduct.stock > 0) {
      const movement = await recordStockMovement({
        productId: nextProduct.id,
        productName: nextProduct.name,
        quantity: nextProduct.stock,
        previousStock: 0,
        nextStock: nextProduct.stock,
        storeId: normalizeStoreId(nextProduct.storeId),
        type: 'entry',
        reason: 'Producto creado con stock inicial',
      });
      setStockMovements((current) => [movement, ...current].slice(0, 80));
    }

    if (currentProduct && currentProduct.stock !== nextProduct.stock) {
      savedProducts = await adjustStock(
        nextProduct.id,
        nextProduct.stock - currentProduct.stock,
        'Stock actualizado desde ficha de producto',
        savedProducts,
      );
    }

    await onRecordAudit(
      productDraft.id ? 'product_updated' : 'product_created',
      'product',
      nextProduct.id,
      currentProduct
        ? `${nextProduct.name} - ${[
            priceChanged ? `precio ${currentProduct.price} -> ${nextProduct.price}` : '',
            stockChanged ? `stock ${currentProduct.stock} -> ${nextProduct.stock}` : '',
          ].filter(Boolean).join(', ') || 'datos actualizados'}`
        : `${nextProduct.name} - precio ${nextProduct.price} - stock ${nextProduct.stock}`,
      priceChanged ? 'high' : 'normal',
      {
        margin_rate: pricingSignal.marginRate,
        margin_status: pricingSignal.status,
        min_allowed_price: pricingSignal.minAllowedPrice,
        new_price: nextProduct.price,
        new_stock: nextProduct.stock,
        previous_cost: currentProduct?.cost ?? null,
        previous_price: currentProduct?.price ?? null,
        previous_stock: currentProduct?.stock ?? null,
        price_changed: priceChanged,
        suggested_price: pricingSignal.suggestedPrice,
        storeId: normalizeStoreId(nextProduct.storeId),
        stock_changed: stockChanged,
      },
    );
    setProductDraft(null);
  };

  const saveProductDraft = async () => persistProductDraft(false);

  const removeProduct = async (productId: string) => {
    if (!canDeleteProducts) {
      Alert.alert('Accion no permitida', 'Solo el dueno puede archivar productos.');
      return;
    }

    const product = products.find((item) => item.id === productId);

    if (!product) {
      Alert.alert('Producto no encontrado', 'Recarga el catalogo antes de archivar.');
      return;
    }

    const approval = buildCriticalApprovalRequirement({
      action: 'product_archive',
      targetLabel: product.name,
    });

    requestStrongConfirmation({
      action: 'archive_product',
      approvalRequirement: approval,
      detail: product.name,
      entityId: productId,
      entityType: 'product',
      message: approval.message,
      minimumReasonLength: approval.minimumReasonLength,
      onConfirm: async (approvalReason) => {
        try {
          const archivedAt = new Date().toISOString();
          const savedPatch = await saveProductPatch(
            products,
            productId,
            {
              active: false,
              archivedAt,
              archivedBy: currentAdminEmail ?? 'admin-local',
              archiveReason: approvalReason ?? 'Archivado desde admin',
            },
            { expectedUpdatedAt: product.updatedAt },
          );
          setProducts(savedPatch.products);
          setSelectedProductIds((current) => current.filter((selectedId) => selectedId !== productId));
          await onRecordAudit(
            'product_archived',
            'product',
            productId,
            `${product.name} archivado: oculto del catalogo publico sin borrar historial.`,
            'high',
            {
              active: false,
              archived_at: archivedAt,
              archived_by: currentAdminEmail ?? 'admin-local',
              archive_reason: approvalReason ?? null,
              previous_active: product.active,
              storeId: normalizeStoreId(product.storeId ?? currentStoreId),
            },
          );
        } catch (error) {
          showProductConflictAlert();
          throw error;
        }
      },
      phrase: buildStrongConfirmationPhrase('archive_product', product.name),
      reasonLabel: 'Motivo para archivar',
      reasonRequired: approval.requiresReason,
      requiresRemote: true,
      requiresOwnerApproval: approval.requiresOwner,
      title: 'Archivar producto',
    });
  };

  const restoreProduct = async (productId: string) => {
    if (!canDeleteProducts) {
      Alert.alert('Accion no permitida', 'Solo el dueno puede restaurar productos archivados.');
      return;
    }

    const product = products.find((item) => item.id === productId);

    if (!product) {
      Alert.alert('Producto no encontrado', 'Recarga el catalogo antes de restaurar.');
      return;
    }

    if (!product.archivedAt) {
      Alert.alert('Producto no archivado', `${product.name} solo esta pausado o activo.`);
      return;
    }

    try {
      const savedPatch = await saveProductPatch(
        products,
        productId,
        {
          active: true,
          archivedAt: undefined,
          archivedBy: undefined,
          archiveReason: undefined,
        },
        { expectedUpdatedAt: product.updatedAt },
      );
      setProducts(savedPatch.products);
      await onRecordAudit(
        'product_restored',
        'product',
        productId,
        `${product.name} restaurado al catalogo activo.`,
        'high',
        {
          previous_archived_at: product.archivedAt,
          restored_by: currentAdminEmail ?? 'admin-local',
          storeId: normalizeStoreId(product.storeId ?? currentStoreId),
        },
      );
    } catch {
      showProductConflictAlert();
    }
  };

  const toggleProductActive = async (productId: string) => {
    if (!canEditProductVisibility) {
      Alert.alert('Accion no permitida', 'Tu rol no puede pausar o reactivar productos.');
      return;
    }

    const currentProduct = products.find((product) => product.id === productId);

    if (!currentProduct) {
      return;
    }

    if (currentProduct.archivedAt) {
      Alert.alert('Producto archivado', 'Restaura el producto antes de pausar o reactivar venta.');
      return;
    }

    let savedPatch;

    try {
      savedPatch = await saveProductPatch(
        products,
        productId,
        { active: !currentProduct.active },
        { expectedUpdatedAt: currentProduct.updatedAt },
      );
    } catch {
      showProductConflictAlert();
      return;
    }

    setProducts(savedPatch.products);
    const product = savedPatch.product;
    await onRecordAudit(
      'product_visibility_changed',
      'product',
      productId,
      `${product?.name ?? productId}: ${product?.active ? 'reactivado' : 'no disponible temporalmente'}`,
    );
  };

  const toggleProductSelection = (productId: string) => {
    setSelectedProductIds((current) =>
      current.includes(productId) ? current.filter((id) => id !== productId) : [...current, productId],
    );
  };

  const applyBulkProductVisibility = async (active: boolean) => {
    if (!canEditProductVisibility) {
      Alert.alert('Accion no permitida', 'Tu rol no puede pausar o reactivar productos.');
      return;
    }

    if (selectedProductIds.length === 0) {
      return;
    }

    let nextProducts = products;

    try {
      for (const productId of selectedProductIds) {
        const product = nextProducts.find((item) => item.id === productId);

        if (!product || product.archivedAt || product.active === active) {
          continue;
        }

        const savedPatch = await saveProductPatch(
          nextProducts,
          productId,
          { active },
          { expectedUpdatedAt: product.updatedAt },
        );
        nextProducts = savedPatch.products;
      }
    } catch {
      showProductConflictAlert();
      return;
    }

    setProducts(nextProducts);
    await onRecordAudit(
      active ? 'products_bulk_reactivated' : 'products_bulk_paused',
      'product',
      'bulk',
      `${selectedProductIds.length} productos ${active ? 'reactivados' : 'pausados temporalmente'}`,
    );
    setSelectedProductIds([]);
  };

  const applyBulkRestock = async () => {
    if (!canEditProductStock) {
      Alert.alert('Accion no permitida', 'Tu rol no puede modificar stock.');
      return;
    }

    if (selectedProductIds.length === 0) {
      return;
    }

    let nextProducts = products;

    for (const productId of selectedProductIds) {
      const product = nextProducts.find((item) => item.id === productId);

      if (product?.archivedAt) {
        continue;
      }

      nextProducts = await adjustStock(productId, 10, 'Entrada masiva de mercaderia', nextProducts);
    }

    await onRecordAudit('products_bulk_restocked', 'stock', 'bulk', `${selectedProductIds.length} productos +10`);
    setSelectedProductIds([]);
  };

  const exportProductsCsv = async () => {
    if (!canExportProducts) {
      Alert.alert('Accion no permitida', 'Solo el dueno puede exportar productos con precios y costos.');
      return;
    }

    const headers = [
      'id',
      'name',
      'description',
      'price',
      'stock',
      'minStock',
      'categoryId',
      'imageUrl',
      'unit',
      'tag',
      'active',
      'archivedAt',
      'archivedBy',
      'archiveReason',
      'barcode',
      'cost',
      'oldPrice',
      'storeId',
    ];
    const rows = [
      headers,
      ...(productExportRows ?? products).map((product) => [
        product.id,
        product.name,
        product.description,
        String(product.price),
        String(product.stock),
        String(product.minStock ?? 5),
        product.categoryId,
        product.imageUrl,
        product.unit,
        product.tag ?? '',
        product.active ? 'true' : 'false',
        product.archivedAt ?? '',
        product.archivedBy ?? '',
        product.archiveReason ?? '',
        product.barcode ?? '',
        product.cost === undefined ? '' : String(product.cost),
        product.oldPrice === undefined ? '' : String(product.oldPrice),
        normalizeStoreId(product.storeId),
      ]),
    ];
    const csv = rows.map((row) => row.map(escapeCsvValue).join(',')).join('\n');

    try {
      await exportTextFile({
        content: csv,
        dialogTitle: 'Compartir productos Mayda',
        fileName: `appmayda-productos-${createExportTimestamp()}.csv`,
        mimeType: 'text/csv',
        uti: 'public.comma-separated-values-text',
      });
    } catch {
      Alert.alert('No se pudo exportar', 'Intenta nuevamente o revisa permisos para compartir archivos.');
    } finally {
      await onRecordAudit('products_exported', 'product', 'csv', `${(productExportRows ?? products).length} productos`);
    }
  };

  const importProductsCsv = async () => {
    if (!canExportProducts) {
      Alert.alert('Accion no permitida', 'Solo el dueno puede importar productos con precios y costos.');
      return;
    }

    const lines = productCsvDraft
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter(Boolean);

    if (lines.length < 2) {
      Alert.alert('CSV vacio', 'Pega un CSV con encabezados y al menos un producto.');
      return;
    }

    const headers = parseCsvLine(lines[0]);
    const rows = lines.slice(1).map(parseCsvLine);
    const headerIndex = (name: string) => headers.findIndex((header) => header.trim() === name);
    const readValue = (row: string[], name: string) => {
      const index = headerIndex(name);
      return index >= 0 ? row[index]?.trim() ?? '' : '';
    };

    const importedProducts = rows.flatMap((row, rowIndex): Product[] => {
      const name = readValue(row, 'name');
      const price = Number(readValue(row, 'price'));
      const stock = Number.parseInt(readValue(row, 'stock'), 10);

      if (!name || Number.isNaN(price) || Number.isNaN(stock)) {
        return [];
      }

      const minStock = Number.parseInt(readValue(row, 'minStock'), 10);
      const cost = Number(readValue(row, 'cost'));
      const oldPrice = Number(readValue(row, 'oldPrice'));
      const id = readValue(row, 'id') || `${createProductId()}-${rowIndex}`;
      const existingProduct = products.find((product) => product.id === id);
      const storeId = normalizeStoreId(readValue(row, 'storeId') || existingProduct?.storeId || currentStoreId);
      const archivedAt = readValue(row, 'archivedAt') || undefined;
      const active = readValue(row, 'active') ? readValue(row, 'active').toLowerCase() !== 'false' : true;

      return [{
        active: archivedAt ? false : active,
        archivedAt,
        archivedBy: readValue(row, 'archivedBy') || undefined,
        archiveReason: readValue(row, 'archiveReason') || undefined,
        barcode: readValue(row, 'barcode') || undefined,
        categoryId: readValue(row, 'categoryId') || adminCategories.find((category) => category.id !== 'all')?.id || 'groceries',
        cost: Number.isNaN(cost) ? undefined : cost,
        description: readValue(row, 'description') || 'Producto disponible para pedido.',
        id,
        imageUrl: readValue(row, 'imageUrl') || placeholderImage,
        minStock: Number.isNaN(minStock) ? 5 : Math.max(0, minStock),
        name,
        oldPrice: Number.isNaN(oldPrice) ? undefined : oldPrice,
        price,
        rating: existingProduct?.rating ?? 4.7,
        soldCount: existingProduct?.soldCount ?? 0,
        stock: Math.max(0, stock),
        storeId,
        tag: readValue(row, 'tag') || undefined,
        unit: readValue(row, 'unit') || 'unidad',
      }];
    });

    if (importedProducts.length === 0) {
      Alert.alert('CSV invalido', 'No encontramos productos validos para importar.');
      return;
    }

    try {
      await persistBackupRecord('automatic_before_csv_import');
      await onRecordAudit('backup_auto_created', 'report', 'backup', 'Antes de importacion CSV');
    } catch {
      Alert.alert('Importacion detenida', 'No se pudo crear el respaldo automatico previo. Intenta liberar espacio o exporta un respaldo manual.');
      return;
    }

    let nextProducts = products;

    try {
      for (const importedProduct of importedProducts) {
        const existingProduct = nextProducts.find((product) => product.id === importedProduct.id);

        if (!existingProduct) {
          const savedRecord = await saveProductRecord(nextProducts, importedProduct);
          nextProducts = savedRecord.products;
          continue;
        }

        const savedPatch = await saveProductPatch(
          nextProducts,
          importedProduct.id,
          {
            active: importedProduct.active,
            archivedAt: importedProduct.archivedAt,
            archivedBy: importedProduct.archivedBy,
            archiveReason: importedProduct.archiveReason,
            barcode: importedProduct.barcode,
            categoryId: importedProduct.categoryId,
            cost: importedProduct.cost,
            description: importedProduct.description,
            imageUrl: importedProduct.imageUrl,
            minStock: importedProduct.minStock,
            name: importedProduct.name,
            oldPrice: importedProduct.oldPrice,
            price: importedProduct.price,
            storeId: importedProduct.storeId,
            tag: importedProduct.tag,
            unit: importedProduct.unit,
          },
          { expectedUpdatedAt: existingProduct.updatedAt },
        );
        nextProducts = savedPatch.products;

        if (existingProduct.stock !== importedProduct.stock) {
          nextProducts = await adjustStock(
            importedProduct.id,
            importedProduct.stock - existingProduct.stock,
            'Stock actualizado por importacion CSV',
            nextProducts,
          );
        }
      }
    } catch {
      showProductConflictAlert();
      return;
    }

    setProducts(nextProducts);
    await onRecordAudit('products_imported', 'product', 'csv', `${importedProducts.length} productos`);
    setProductCsvDraft('');
  };

  return {
    adjustStock,
    applyBulkProductVisibility,
    applyBulkRestock,
    exportProductsCsv,
    importProductsCsv,
    isUploadingProductImage,
    openProductModal,
    pickProductImage,
    removeProduct,
    restoreProduct,
    saveProductDraft,
    toggleProductActive,
    toggleProductSelection,
    updateDraft,
  };
}
