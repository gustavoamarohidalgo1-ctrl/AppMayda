import type {
  AdminOrder,
  AdminOrderDateFilter,
  AdminOrderFilter,
  AdminPaymentFilter,
  AdminProductFilter,
  AdminProductSort,
  AuditEntityType,
  CustomerCrmInsight,
  CustomerCrmTag,
  CriticalApprovalRequirement,
  PaymentMethod,
  StrongConfirmationAction,
} from '@appmayda/shared/admin';

export type { AdminStyles } from '../styles/adminStyles';

export type ProductFilter = AdminProductFilter;
export type ProductSort = AdminProductSort;
export type OrderFilter = AdminOrderFilter;
export type OrderDateFilter = AdminOrderDateFilter;
export type PaymentFilter = AdminPaymentFilter;

export type OperationalAlertTone = 'blue' | 'green' | 'red' | 'yellow';
export type RealtimeStatus = 'connected' | 'connecting' | 'disabled' | 'error';
export type OperationalAlertKind =
  | 'cash'
  | 'cash_difference'
  | 'delayed'
  | 'healthy'
  | 'outbox'
  | 'pending'
  | 'ready'
  | 'ready_unassigned'
  | 'stock'
  | 'stock_critical'
  | 'sync';

export type OperationalAlert = {
  actionLabel: string;
  id: string;
  kind: OperationalAlertKind;
  meta: string;
  text: string;
  title: string;
  tone: OperationalAlertTone;
};

export type OrderTimelineEvent = {
  at: string;
  detail: string;
  id: string;
  kind: 'audit' | 'courier' | 'note' | 'payment' | 'status' | 'stock';
  title: string;
  tone: 'blue' | 'green' | 'red' | 'slate' | 'yellow';
};

export type PaymentSummary = {
  method: PaymentMethod;
  count: number;
  total: number;
};

export type DashboardStats = {
  activeOrders: number;
  activeProducts: number;
  averageTicket: number;
  fulfillmentRate: number;
  historicalOrders: number;
  lowStock: number;
  ordersToday: number;
  pendingOrders: number;
  salesMonth: number;
  salesToday: number;
  salesWeek: number;
  totalSales: number;
};

export type CustomerSegment = CustomerCrmTag;
export type CustomerSegmentFilter = 'all' | 'recordatorio' | CustomerSegment;
export type CustomerInsight = CustomerCrmInsight<AdminOrder>;

export type CategoryDraft = {
  accent: string;
  name: string;
};

export type ComboDraft = {
  name: string;
  price: string;
  productIds: string[];
};

export type StrongConfirmationRequest = {
  action: StrongConfirmationAction;
  detail: string;
  entityId: string;
  entityType: AuditEntityType;
  message: string;
  minimumReasonLength?: number;
  onConfirm: (approvalReason?: string) => Promise<void>;
  approvalRequirement?: CriticalApprovalRequirement;
  phrase: string;
  reasonLabel?: string;
  reasonRequired?: boolean;
  requiresRemote?: boolean;
  requiresOwnerApproval?: boolean;
  title: string;
};

export type ProductDraft = {
  id?: string;
  name: string;
  description: string;
  cost: string;
  price: string;
  oldPrice: string;
  stock: string;
  minStock: string;
  categoryId: string;
  imageUrl: string;
  unit: string;
  tag: string;
  active: boolean;
  barcode: string;
};

export type PurchaseDraft = {
  expectedAt: string;
  note: string;
  paidAmount: string;
  paymentNote: string;
  productId: string;
  quantity: string;
  supplierName: string;
  unitCost: string;
};
