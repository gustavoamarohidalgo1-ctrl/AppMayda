import type { AdminOrder } from '../services/adminOrderService';
import type { Product, Category } from '../types/shop';
import { normalizeAdminSearchText } from './adminPerformance';
import type { PurchaseEntry } from './purchasePlanning';
import { normalizePurchaseEntry } from './purchasePlanning';

export type CatalogQualityIssueType =
  | 'broken_image'
  | 'duplicate_name'
  | 'invalid_category'
  | 'missing_cost'
  | 'missing_sku'
  | 'no_rotation'
  | 'supplier_missing'
  | 'text_inconsistent';

export type CatalogQualitySeverity = 'high' | 'low' | 'medium';

export type CatalogQualityLine = {
  detail: string;
  issueType: CatalogQualityIssueType;
  productId: string;
  productName: string;
  recommendation: string;
  severity: CatalogQualitySeverity;
};

export type CatalogQualityReport = {
  lines: CatalogQualityLine[];
  summary: {
    brokenImageCount: number;
    duplicateCount: number;
    highSeverityCount: number;
    invalidCategoryCount: number;
    missingCostCount: number;
    missingSkuCount: number;
    noRotationCount: number;
    productCount: number;
    supplierMissingCount: number;
    textIssueCount: number;
  };
};

const isValidImageUrl = (value: string) => {
  try {
    const url = new URL(value);

    return ['http:', 'https:'].includes(url.protocol);
  } catch {
    return false;
  }
};

const hasWeakSku = (product: Product) => {
  const normalizedId = product.id.trim().toLowerCase();

  return !normalizedId || normalizedId.startsWith('product-') || normalizedId.startsWith('purchase-');
};

const hasTextIssue = (product: Product) =>
  product.name.trim() !== product.name ||
  product.description.trim().length < 8 ||
  product.name === product.name.toUpperCase() ||
  product.name === product.name.toLowerCase();

const buildSoldQuantityByProductId = (orders: AdminOrder[]) =>
  orders.reduce<Record<string, number>>((totals, order) => {
    if (order.status === 'cancelled') {
      return totals;
    }

    order.items.forEach((item) => {
      totals[item.productId] = (totals[item.productId] ?? 0) + item.quantity;
    });

    return totals;
  }, {});

const getDuplicateNameGroups = (products: Product[]) =>
  products.reduce<Record<string, Product[]>>((groups, product) => {
    const key = normalizeAdminSearchText(`${product.name}:${product.unit}`);
    groups[key] = [...(groups[key] ?? []), product];
    return groups;
  }, {});

const sortCatalogQualityLines = (first: CatalogQualityLine, second: CatalogQualityLine) => {
  const rank: Record<CatalogQualitySeverity, number> = { high: 0, medium: 1, low: 2 };

  return rank[first.severity] - rank[second.severity] || first.productName.localeCompare(second.productName);
};

export const buildCatalogQualityReport = ({
  categories,
  orders = [],
  products,
  purchases = [],
}: {
  categories: Category[];
  orders?: AdminOrder[];
  products: Product[];
  purchases?: PurchaseEntry[];
}): CatalogQualityReport => {
  const validCategoryIds = new Set(categories.map((category) => category.id));
  const soldQuantityByProductId = buildSoldQuantityByProductId(orders);
  const purchaseProductIds = new Set(purchases.map(normalizePurchaseEntry).map((entry) => entry.productId));
  const duplicateGroups = getDuplicateNameGroups(products);
  const duplicateProductIds = new Set(
    Object.values(duplicateGroups)
      .filter((group) => group.length > 1)
      .flat()
      .map((product) => product.id),
  );
  const lines = products.flatMap<CatalogQualityLine>((product) => {
    const productLines: CatalogQualityLine[] = [];

    if (duplicateProductIds.has(product.id)) {
      productLines.push({
        detail: `${product.name} comparte nombre y unidad con otro producto.`,
        issueType: 'duplicate_name',
        productId: product.id,
        productName: product.name,
        recommendation: 'Unificar ficha o diferenciar presentacion.',
        severity: 'high',
      });
    }

    if (product.cost === undefined || product.cost <= 0) {
      productLines.push({
        detail: 'No tiene costo unitario confiable.',
        issueType: 'missing_cost',
        productId: product.id,
        productName: product.name,
        recommendation: 'Registrar costo antes de vender o promocionar.',
        severity: 'high',
      });
    }

    if (!isValidImageUrl(product.imageUrl)) {
      productLines.push({
        detail: 'La imagen no es una URL http/https valida.',
        issueType: 'broken_image',
        productId: product.id,
        productName: product.name,
        recommendation: 'Reemplazar imagen para evitar tarjetas rotas.',
        severity: 'medium',
      });
    }

    if (!validCategoryIds.has(product.categoryId)) {
      productLines.push({
        detail: `Categoria ${product.categoryId} no existe en el catalogo.`,
        issueType: 'invalid_category',
        productId: product.id,
        productName: product.name,
        recommendation: 'Asignar categoria valida.',
        severity: 'medium',
      });
    }

    if (hasWeakSku(product)) {
      productLines.push({
        detail: 'El ID no parece un SKU operativo estable.',
        issueType: 'missing_sku',
        productId: product.id,
        productName: product.name,
        recommendation: 'Definir codigo/SKU para compras, conteo y soporte.',
        severity: 'low',
      });
    }

    if (!purchaseProductIds.has(product.id)) {
      productLines.push({
        detail: 'No hay proveedor o compra asociada.',
        issueType: 'supplier_missing',
        productId: product.id,
        productName: product.name,
        recommendation: 'Asignar proveedor recomendado.',
        severity: 'medium',
      });
    }

    if ((soldQuantityByProductId[product.id] ?? product.soldCount ?? 0) <= 0 && product.stock > 0) {
      productLines.push({
        detail: `Stock ${product.stock} sin rotacion registrada.`,
        issueType: 'no_rotation',
        productId: product.id,
        productName: product.name,
        recommendation: 'Revisar precio, foto, categoria o liquidacion.',
        severity: 'low',
      });
    }

    if (hasTextIssue(product)) {
      productLines.push({
        detail: 'Nombre o descripcion necesita estandarizacion.',
        issueType: 'text_inconsistent',
        productId: product.id,
        productName: product.name,
        recommendation: 'Normalizar nombre, descripcion y presentacion.',
        severity: 'low',
      });
    }

    return productLines;
  }).sort(sortCatalogQualityLines);

  return {
    lines,
    summary: {
      brokenImageCount: lines.filter((line) => line.issueType === 'broken_image').length,
      duplicateCount: lines.filter((line) => line.issueType === 'duplicate_name').length,
      highSeverityCount: lines.filter((line) => line.severity === 'high').length,
      invalidCategoryCount: lines.filter((line) => line.issueType === 'invalid_category').length,
      missingCostCount: lines.filter((line) => line.issueType === 'missing_cost').length,
      missingSkuCount: lines.filter((line) => line.issueType === 'missing_sku').length,
      noRotationCount: lines.filter((line) => line.issueType === 'no_rotation').length,
      productCount: products.length,
      supplierMissingCount: lines.filter((line) => line.issueType === 'supplier_missing').length,
      textIssueCount: lines.filter((line) => line.issueType === 'text_inconsistent').length,
    },
  };
};
