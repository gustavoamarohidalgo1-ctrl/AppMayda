import {
  createErrorBoundaryMetadata,
  recordAppErrorEvent,
  type AppErrorBoundaryContext,
  type PaymentMethod,
} from '@appmayda/shared/admin';
import type { AppBadgeTone } from '@appmayda/shared/components/ui';

import type { PurchaseDraft } from './types/admin';

export const ADMIN_REPORT_MARGIN_KEY = '@appmayda/admin-report-margin';
export const ADMIN_LOGIN_LOCK_STORAGE_KEY = '@appmayda/admin-login-lock';
export const DEFAULT_PROFIT_MARGIN = 0.3;

export const paymentMethods: PaymentMethod[] = ['Efectivo', 'Yape', 'Plin'];

export const emptyPurchaseDraft: PurchaseDraft = {
  expectedAt: '',
  note: '',
  paidAmount: '',
  paymentNote: '',
  productId: '',
  quantity: '',
  supplierName: '',
  unitCost: '',
};

export const recordAdminBoundaryError = async (
  error: Error,
  context: AppErrorBoundaryContext,
) => {
  await recordAppErrorEvent({
    action: 'admin_error_boundary_caught',
    appSurface: context.appSurface,
    error,
    metadata: createErrorBoundaryMetadata(context),
    screen: context.screen,
    severity: 'fatal',
  });
};

export const formatObservabilityTime = (value: string | undefined, now: Date) => {
  const timestamp = Date.parse(value ?? '');

  if (Number.isNaN(timestamp)) {
    return 'Sin dato';
  }

  const diffMs = Math.max(0, now.getTime() - timestamp);
  const minuteMs = 60 * 1000;
  const hourMs = 60 * minuteMs;
  const dayMs = 24 * hourMs;

  if (diffMs < minuteMs) {
    return 'Ahora';
  }

  if (diffMs < hourMs) {
    return `Hace ${Math.floor(diffMs / minuteMs)} min`;
  }

  if (diffMs < dayMs) {
    return `Hace ${Math.floor(diffMs / hourMs)} h`;
  }

  return new Date(timestamp).toLocaleDateString('es-PE', {
    day: '2-digit',
    month: '2-digit',
  });
};

export const toBadgeTone = (tone: 'green' | 'red' | 'yellow'): AppBadgeTone => tone;
