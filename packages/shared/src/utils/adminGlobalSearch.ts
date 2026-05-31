import type { AdminOrder } from '../services/adminOrderService';
import type { StockMovement } from '../services/inventoryService';
import type { PurchaseEntry } from '../services/purchaseService';
import type { Product } from '../types/shop';
import type { AdminTab } from './adminPermissions';
import { normalizeAdminSearchText } from './adminPerformance';
import type { CustomerCrmInsight } from './customerCrm';
import type { InventoryBatchExpiryReport } from './inventoryBatchExpiry';
import type { OrderClaim } from './orderClaims';
import type { PaymentReconciliationReport } from './paymentReconciliation';

export type AdminGlobalSearchKind =
  | 'batch'
  | 'claim'
  | 'customer'
  | 'order'
  | 'payment'
  | 'product'
  | 'stock'
  | 'supplier';

export type AdminGlobalSearchResult = {
  detail: string;
  entityId?: string;
  id: string;
  kind: AdminGlobalSearchKind;
  searchTerm: string;
  targetTab: AdminTab;
  title: string;
};

export type AdminGlobalSearchReport = {
  query: string;
  results: AdminGlobalSearchResult[];
  summary: {
    batchCount: number;
    claimCount: number;
    customerCount: number;
    orderCount: number;
    paymentCount: number;
    productCount: number;
    resultCount: number;
    stockCount: number;
    supplierCount: number;
  };
};

type BuildAdminGlobalSearchReportInput = {
  claims: OrderClaim[];
  customers: CustomerCrmInsight<AdminOrder>[];
  inventoryBatchExpiryReport: InventoryBatchExpiryReport;
  limit?: number;
  orders: AdminOrder[];
  paymentReconciliationReport: PaymentReconciliationReport;
  products: Product[];
  purchases: PurchaseEntry[];
  query: string;
  stockMovements: StockMovement[];
};

const kindRank: Record<AdminGlobalSearchKind, number> = {
  order: 8,
  customer: 7,
  product: 6,
  payment: 5,
  batch: 4,
  claim: 3,
  supplier: 2,
  stock: 1,
};

const matches = (searchText: string, query: string) => normalizeAdminSearchText(searchText).includes(query);

const buildSupplierResults = (purchases: PurchaseEntry[], query: string): AdminGlobalSearchResult[] => {
  const suppliers = purchases.reduce<Map<string, PurchaseEntry[]>>((groups, purchase) => {
    groups.set(purchase.supplierName, [...(groups.get(purchase.supplierName) ?? []), purchase]);
    return groups;
  }, new Map<string, PurchaseEntry[]>());

  return [...suppliers.entries()]
    .filter(([supplierName, entries]) =>
      matches([
        supplierName,
        entries.map((entry) => entry.productName).join(' '),
        entries.map((entry) => entry.supplierInvoiceNumber ?? '').join(' '),
      ].join(' '), query),
    )
    .map<AdminGlobalSearchResult>(([supplierName, entries]) => ({
      detail: `${entries.length} compra(s) · ${[...new Set(entries.map((entry) => entry.productName))].slice(0, 3).join(', ')}`,
      entityId: supplierName,
      id: `supplier-${supplierName}`,
      kind: 'supplier',
      searchTerm: supplierName,
      targetTab: 'purchases',
      title: supplierName,
    }));
};

export const buildAdminGlobalSearchReport = ({
  claims,
  customers,
  inventoryBatchExpiryReport,
  limit = 12,
  orders,
  paymentReconciliationReport,
  products,
  purchases,
  query,
  stockMovements,
}: BuildAdminGlobalSearchReportInput): AdminGlobalSearchReport => {
  const normalizedQuery = normalizeAdminSearchText(query);

  if (normalizedQuery.length < 2) {
    return {
      query: normalizedQuery,
      results: [],
      summary: {
        batchCount: 0,
        claimCount: 0,
        customerCount: 0,
        orderCount: 0,
        paymentCount: 0,
        productCount: 0,
        resultCount: 0,
        stockCount: 0,
        supplierCount: 0,
      },
    };
  }

  const results: AdminGlobalSearchResult[] = [
    ...orders
      .filter((order) =>
        matches([
          order.id,
          order.customerName,
          order.customerPhone,
          order.customerAddress,
          order.paymentMethod,
          order.paymentOperationNumber ?? '',
          order.paymentProofImageUrl ?? '',
          order.items.map((item) => item.productName).join(' '),
        ].join(' '), normalizedQuery),
      )
      .map<AdminGlobalSearchResult>((order) => ({
        detail: `${order.customerPhone} · ${order.paymentMethod} · ${order.items.map((item) => item.productName).join(', ')}`,
        entityId: order.id,
        id: `order-${order.id}`,
        kind: 'order',
        searchTerm: order.id,
        targetTab: 'orders',
        title: `${order.id} · ${order.customerName}`,
      })),
    ...customers
      .filter((customer) =>
        matches([
          customer.name,
          customer.phone,
          customer.address,
          customer.segment,
          customer.tags.join(' '),
          customer.favoriteProducts.map((product) => product.name).join(' '),
          customer.loyalty.automaticCoupon?.code ?? '',
          customer.loyalty.referralCode,
        ].join(' '), normalizedQuery),
      )
      .map<AdminGlobalSearchResult>((customer) => ({
        detail: `${customer.phone} · ${customer.segment} · ${customer.frequencyLabel}`,
        entityId: customer.phone,
        id: `customer-${customer.phone}`,
        kind: 'customer',
        searchTerm: customer.phone,
        targetTab: 'customers',
        title: customer.name,
      })),
    ...products
      .filter((product) =>
        matches([product.id, product.name, product.description, product.categoryId, product.tag ?? '', product.unit].join(' '), normalizedQuery),
      )
      .map<AdminGlobalSearchResult>((product) => ({
        detail: `stock ${product.stock} · S/ ${product.price.toFixed(2)} · ${product.active ? 'activo' : 'pausado'}`,
        entityId: product.id,
        id: `product-${product.id}`,
        kind: 'product',
        searchTerm: product.name,
        targetTab: 'products',
        title: product.name,
      })),
    ...paymentReconciliationReport.issues
      .filter((issue) => matches([issue.orderId, issue.method, issue.title, issue.detail, issue.relatedOrderIds.join(' ')].join(' '), normalizedQuery))
      .map<AdminGlobalSearchResult>((issue) => ({
        detail: `${issue.method} · ${issue.detail}`,
        entityId: issue.orderId,
        id: `payment-${issue.id}`,
        kind: 'payment',
        searchTerm: issue.orderId,
        targetTab: 'orders',
        title: `${issue.orderId} · ${issue.title}`,
      })),
    ...inventoryBatchExpiryReport.batches
      .filter((batch) =>
        matches([batch.productName, batch.productId, batch.batchCode, batch.supplierName, batch.expirationDate, batch.status].join(' '), normalizedQuery),
      )
      .map<AdminGlobalSearchResult>((batch) => ({
        detail: `lote ${batch.batchCode} · vence ${batch.expirationDate} · quedan ${batch.remainingQuantity}`,
        entityId: batch.productId,
        id: `batch-${batch.id}`,
        kind: 'batch',
        searchTerm: batch.productName,
        targetTab: 'products',
        title: batch.productName,
      })),
    ...claims
      .filter((claim) => matches([claim.id, claim.orderId, claim.customerName, claim.customerPhone, claim.reason, claim.status, claim.note ?? ''].join(' '), normalizedQuery))
      .map<AdminGlobalSearchResult>((claim) => ({
        detail: `${claim.customerName} · ${claim.reason} · ${claim.status}`,
        entityId: claim.orderId,
        id: `claim-${claim.id}`,
        kind: 'claim',
        searchTerm: claim.orderId,
        targetTab: 'orders',
        title: `Reclamo ${claim.orderId}`,
      })),
    ...buildSupplierResults(purchases, normalizedQuery),
    ...stockMovements
      .filter((movement) => matches([movement.id, movement.productName, movement.productId, movement.reason, movement.type].join(' '), normalizedQuery))
      .map<AdminGlobalSearchResult>((movement) => ({
        detail: `${movement.productName} · ${movement.quantity > 0 ? '+' : ''}${movement.quantity} · ${movement.reason}`,
        entityId: movement.productId,
        id: `stock-${movement.id}`,
        kind: 'stock',
        searchTerm: movement.productName,
        targetTab: 'products',
        title: 'Movimiento de stock',
      })),
  ];
  const sortedResults = results
    .sort((first, second) => kindRank[second.kind] - kindRank[first.kind] || first.title.localeCompare(second.title))
    .slice(0, limit);
  const countByKind = (kind: AdminGlobalSearchKind) => sortedResults.filter((result) => result.kind === kind).length;

  return {
    query: normalizedQuery,
    results: sortedResults,
    summary: {
      batchCount: countByKind('batch'),
      claimCount: countByKind('claim'),
      customerCount: countByKind('customer'),
      orderCount: countByKind('order'),
      paymentCount: countByKind('payment'),
      productCount: countByKind('product'),
      resultCount: sortedResults.length,
      stockCount: countByKind('stock'),
      supplierCount: countByKind('supplier'),
    },
  };
};
