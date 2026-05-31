import type { AdminOrder } from '../services/adminOrderService';
import type { AdminRole } from '../services/adminAuthService';
import type { AdminTeamMember } from '../services/adminTeamService';
import type { CashClosure } from '../services/cashCloseService';
import type { StockMovement } from '../services/inventoryService';
import type { Product } from '../types/shop';
import { DEFAULT_STORE_ID, normalizeStoreId } from './multiStore';

export type StoreOperationsLine = {
  activeOrderCount: number;
  cashDifference: number;
  cashExpectedTotal: number;
  cashLastClosedAt?: string;
  orderCount: number;
  permissionSummary: string;
  productCount: number;
  reportScope: string;
  revenue: number;
  roleCounts: Partial<Record<AdminRole, number>>;
  stockAtRiskCount: number;
  storeId: string;
  transferOpportunityCount: number;
  userCount: number;
};

export type StoreTransferSuggestion = {
  fromStoreId: string;
  id: string;
  productKey: string;
  productName: string;
  quantity: number;
  reason: string;
  sourceAvailableAfter: number;
  sourceProductId: string;
  targetAvailableAfter: number;
  targetProductId: string;
  toStoreId: string;
  urgency: 'critical' | 'warning';
};

export type MultiStoreOperationsReport = {
  generatedAt: string;
  stores: StoreOperationsLine[];
  summary: {
    activeOrderCount: number;
    cashDifference: number;
    storeCount: number;
    stockAtRiskCount: number;
    transferSuggestionCount: number;
    userCount: number;
  };
  transferSuggestions: StoreTransferSuggestion[];
};

export type AdminStoreRecord = {
  id: string;
  name: string;
  status?: 'active' | 'inactive';
};

export type AdminStoreScope = {
  canRead: boolean;
  canWrite: boolean;
  role?: AdminRole;
  storeId: string;
  userEmail: string;
};

export type StoreSelectorOption = {
  canRead: boolean;
  canWrite: boolean;
  id: string;
  isActive: boolean;
  label: string;
};

const activeOrderStatuses = new Set<AdminOrder['status']>(['pending', 'confirmed', 'ready']);

const normalizeProductKey = (product: Pick<Product, 'name' | 'unit'>) =>
  `${product.name.trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')}:${product.unit ?? ''}`;

const getProductMinStock = (product: Pick<Product, 'minStock'>) => Math.max(1, product.minStock ?? 5);

const getProductShortage = (product: Product) => {
  const minStock = getProductMinStock(product);

  return Math.max(0, minStock - Math.max(0, product.stock));
};

const getProductSurplus = (product: Product) => {
  const minStock = getProductMinStock(product);

  return Math.max(0, Math.max(0, product.stock) - minStock);
};

const createEmptyStoreLine = (storeId: string): StoreOperationsLine => ({
  activeOrderCount: 0,
  cashDifference: 0,
  cashExpectedTotal: 0,
  orderCount: 0,
  permissionSummary: 'Sin usuarios asignados',
  productCount: 0,
  reportScope: storeId === DEFAULT_STORE_ID ? 'Sucursal principal' : `Sucursal ${storeId}`,
  revenue: 0,
  roleCounts: {},
  stockAtRiskCount: 0,
  storeId,
  transferOpportunityCount: 0,
  userCount: 0,
});

const ensureStoreLine = (stores: Map<string, StoreOperationsLine>, storeId?: string | null) => {
  const normalizedStoreId = normalizeStoreId(storeId);
  const current = stores.get(normalizedStoreId) ?? createEmptyStoreLine(normalizedStoreId);

  stores.set(normalizedStoreId, current);
  return current;
};

const getPermissionSummary = (roleCounts: Partial<Record<AdminRole, number>>) => {
  const ownerCount = roleCounts.owner ?? 0;
  const cashierCount = roleCounts.cashier ?? 0;
  const accountantCount = roleCounts.accountant ?? 0;
  const courierCount = roleCounts.courier ?? 0;
  const sellerCount = roleCounts.seller ?? 0;

  if (ownerCount > 0) {
    return `${ownerCount} dueno(s) · caja ${cashierCount + accountantCount} · reparto ${courierCount}`;
  }

  if (cashierCount + accountantCount > 0) {
    return `Sin dueno local · caja ${cashierCount + accountantCount} · ventas ${sellerCount}`;
  }

  return `Sin dueno/caja local · ventas ${sellerCount} · reparto ${courierCount}`;
};

const normalizeEmail = (email?: string) => email?.trim().toLowerCase() ?? '';

export const canAdminAccessStore = ({
  role,
  scopes = [],
  storeId,
  userEmail,
  write = false,
}: {
  role: AdminRole;
  scopes?: AdminStoreScope[];
  storeId: string;
  userEmail?: string;
  write?: boolean;
}) => {
  if (role === 'owner') {
    return true;
  }

  const normalizedEmail = normalizeEmail(userEmail);
  const normalizedStoreId = normalizeStoreId(storeId);
  const scope = scopes.find(
    (candidate) =>
      normalizeEmail(candidate.userEmail) === normalizedEmail &&
      normalizeStoreId(candidate.storeId) === normalizedStoreId &&
      (!candidate.role || candidate.role === role),
  );

  return write ? Boolean(scope?.canWrite) : Boolean(scope?.canRead || scope?.canWrite);
};

export const buildStoreSelectorOptions = ({
  activeStoreId = DEFAULT_STORE_ID,
  role,
  scopes = [],
  stores,
  userEmail,
}: {
  activeStoreId?: string;
  role: AdminRole;
  scopes?: AdminStoreScope[];
  stores: AdminStoreRecord[];
  userEmail?: string;
}): StoreSelectorOption[] => {
  const normalizedActiveStoreId = normalizeStoreId(activeStoreId);
  const sourceStores = stores.length > 0 ? stores : [{ id: DEFAULT_STORE_ID, name: 'Sucursal principal' }];

  return sourceStores
    .filter((store) => store.status !== 'inactive')
    .map((store) => {
      const id = normalizeStoreId(store.id);

      return {
        canRead: canAdminAccessStore({ role, scopes, storeId: id, userEmail }),
        canWrite: canAdminAccessStore({ role, scopes, storeId: id, userEmail, write: true }),
        id,
        isActive: id === normalizedActiveStoreId,
        label: store.name || (id === DEFAULT_STORE_ID ? 'Sucursal principal' : `Sucursal ${id}`),
      };
    })
    .filter((option) => option.canRead)
    .sort((first, second) => Number(second.isActive) - Number(first.isActive) || first.label.localeCompare(second.label));
};

export const buildStoreTransferSuggestions = (products: Product[]): StoreTransferSuggestion[] => {
  const productGroups = products.reduce<Map<string, Product[]>>((groups, product) => {
    const key = normalizeProductKey(product);

    groups.set(key, [...(groups.get(key) ?? []), product]);
    return groups;
  }, new Map());
  const suggestions: StoreTransferSuggestion[] = [];

  productGroups.forEach((group, productKey) => {
    const targets = group.filter((product) => product.active !== false && getProductShortage(product) > 0);
    const sources = group
      .filter((product) => product.active !== false && getProductSurplus(product) > 0)
      .sort((first, second) => getProductSurplus(second) - getProductSurplus(first));

    targets.forEach((target) => {
      const source = sources.find((candidate) => normalizeStoreId(candidate.storeId) !== normalizeStoreId(target.storeId));

      if (!source) {
        return;
      }

      const shortage = getProductShortage(target);
      const surplus = getProductSurplus(source);
      const quantity = Math.max(1, Math.min(shortage, surplus));

      suggestions.push({
        fromStoreId: normalizeStoreId(source.storeId),
        id: `transfer-${normalizeStoreId(source.storeId)}-${normalizeStoreId(target.storeId)}-${target.id}`,
        productKey,
        productName: target.name,
        quantity,
        reason: `${target.name} esta bajo minimo en ${normalizeStoreId(target.storeId)} y ${normalizeStoreId(source.storeId)} tiene excedente.`,
        sourceAvailableAfter: Math.max(0, source.stock - quantity),
        sourceProductId: source.id,
        targetAvailableAfter: Math.max(0, target.stock + quantity),
        targetProductId: target.id,
        toStoreId: normalizeStoreId(target.storeId),
        urgency: target.stock <= Math.floor(getProductMinStock(target) / 2) ? 'critical' : 'warning',
      });
    });
  });

  return suggestions.sort((first, second) => {
    if (first.urgency !== second.urgency) {
      return first.urgency === 'critical' ? -1 : 1;
    }

    return second.quantity - first.quantity || first.productName.localeCompare(second.productName);
  });
};

export const createStoreTransferStockMovements = (
  suggestion: StoreTransferSuggestion,
  {
    createdAt = new Date().toISOString(),
  }: {
    createdAt?: string;
  } = {},
): StockMovement[] => [
  {
    createdAt,
    id: `transfer-out-${suggestion.id}-${Date.parse(createdAt) || Date.now()}`,
    nextStock: suggestion.sourceAvailableAfter,
    previousStock: suggestion.sourceAvailableAfter + suggestion.quantity,
    productId: suggestion.sourceProductId,
    productName: suggestion.productName,
    quantity: -suggestion.quantity,
    reason: `Transferencia a ${suggestion.toStoreId}`,
    storeId: suggestion.fromStoreId,
    type: 'adjustment',
  },
  {
    createdAt,
    id: `transfer-in-${suggestion.id}-${Date.parse(createdAt) || Date.now()}`,
    nextStock: suggestion.targetAvailableAfter,
    previousStock: Math.max(0, suggestion.targetAvailableAfter - suggestion.quantity),
    productId: suggestion.targetProductId,
    productName: suggestion.productName,
    quantity: suggestion.quantity,
    reason: `Transferencia desde ${suggestion.fromStoreId}`,
    storeId: suggestion.toStoreId,
    type: 'entry',
  },
];

export const buildMultiStoreOperationsReport = ({
  cashClosures = [],
  generatedAt = new Date().toISOString(),
  orders,
  products,
  teamMembers = [],
}: {
  cashClosures?: CashClosure[];
  generatedAt?: string;
  orders: AdminOrder[];
  products: Product[];
  teamMembers?: AdminTeamMember[];
}): MultiStoreOperationsReport => {
  const storeLines = new Map<string, StoreOperationsLine>();
  const transferSuggestions = buildStoreTransferSuggestions(products);

  products.forEach((product) => {
    const line = ensureStoreLine(storeLines, product.storeId);

    line.productCount += 1;
    line.stockAtRiskCount += product.active !== false && product.stock <= getProductMinStock(product) ? 1 : 0;
  });

  orders.forEach((order) => {
    const line = ensureStoreLine(storeLines, order.storeId);

    line.orderCount += 1;
    line.activeOrderCount += activeOrderStatuses.has(order.status) ? 1 : 0;
    line.revenue += order.status === 'cancelled' ? 0 : Math.max(0, order.total);
  });

  cashClosures.forEach((closure) => {
    const line = ensureStoreLine(storeLines, closure.storeId);

    line.cashDifference += closure.difference;
    line.cashExpectedTotal += closure.expectedTotal;

    if (!line.cashLastClosedAt || Date.parse(closure.closedAt) > Date.parse(line.cashLastClosedAt)) {
      line.cashLastClosedAt = closure.closedAt;
    }
  });

  teamMembers.forEach((member) => {
    const line = ensureStoreLine(storeLines, member.storeId);

    line.userCount += 1;
    line.roleCounts[member.role] = (line.roleCounts[member.role] ?? 0) + 1;
  });

  transferSuggestions.forEach((suggestion) => {
    ensureStoreLine(storeLines, suggestion.toStoreId).transferOpportunityCount += 1;
    ensureStoreLine(storeLines, suggestion.fromStoreId);
  });

  const stores = [...storeLines.values()]
    .map((line) => ({
      ...line,
      permissionSummary: getPermissionSummary(line.roleCounts),
    }))
    .sort((first, second) =>
      second.activeOrderCount - first.activeOrderCount ||
      second.stockAtRiskCount - first.stockAtRiskCount ||
      first.storeId.localeCompare(second.storeId),
    );

  return {
    generatedAt,
    stores,
    summary: {
      activeOrderCount: stores.reduce((total, store) => total + store.activeOrderCount, 0),
      cashDifference: stores.reduce((total, store) => total + store.cashDifference, 0),
      storeCount: stores.length,
      stockAtRiskCount: stores.reduce((total, store) => total + store.stockAtRiskCount, 0),
      transferSuggestionCount: transferSuggestions.length,
      userCount: stores.reduce((total, store) => total + store.userCount, 0),
    },
    transferSuggestions,
  };
};
