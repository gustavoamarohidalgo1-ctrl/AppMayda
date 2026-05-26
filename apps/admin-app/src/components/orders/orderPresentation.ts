import type { AdminOrder, OrderStatus, PaymentStatus } from '@appmayda/shared/admin';
import { getAdminOrderAgeMinutes, isDelayedAdminOrder, paymentStatusLabels } from '@appmayda/shared/admin';

export const orderStatusMeta: Record<OrderStatus, { bg: string; color: string; label: string }> = {
  pending: { label: 'Pendiente', color: '#b45309', bg: '#fffbeb' },
  confirmed: { label: 'Confirmado', color: '#1d4ed8', bg: '#eff6ff' },
  ready: { label: 'Listo', color: '#0f766e', bg: '#f0fdfa' },
  delivered: { label: 'Entregado', color: '#166534', bg: '#f0fdf4' },
  cancelled: { label: 'Cancelado', color: '#b42318', bg: '#fef2f2' },
};

export const paymentStatusMeta: Record<PaymentStatus, { bg: string; color: string; label: string }> = {
  pending: { bg: '#fffbeb', color: '#b45309', label: paymentStatusLabels.pending },
  review_required: { bg: '#fff7ed', color: '#c2410c', label: paymentStatusLabels.review_required },
  verified: { bg: '#f0fdf4', color: '#166534', label: paymentStatusLabels.verified },
  rejected: { bg: '#fef2f2', color: '#b42318', label: paymentStatusLabels.rejected },
  refunded: { bg: '#eff6ff', color: '#1d4ed8', label: paymentStatusLabels.refunded },
};

export const getOrderAgeMinutes = getAdminOrderAgeMinutes;
export const isDelayedOrder = isDelayedAdminOrder;

export const formatAgeLabel = (minutes: number) => {
  if (minutes < 60) {
    return `${minutes} min`;
  }

  const hours = Math.floor(minutes / 60);
  const restMinutes = minutes % 60;

  return restMinutes > 0 ? `${hours} h ${restMinutes} min` : `${hours} h`;
};

export const formatEtaLabel = (value?: string) => {
  if (!value) {
    return 'Sin ETA';
  }

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return 'ETA invalido';
  }

  const hour = String(date.getHours()).padStart(2, '0');
  const minute = String(date.getMinutes()).padStart(2, '0');

  return `${hour}:${minute}`;
};

export const formatOrderDate = (value: string) => {
  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return 'Fecha no disponible';
  }

  const day = String(date.getDate()).padStart(2, '0');
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const hour = String(date.getHours()).padStart(2, '0');
  const minute = String(date.getMinutes()).padStart(2, '0');

  return `${day}/${month} ${hour}:${minute}`;
};

export const formatOrderTime = (value: string) => {
  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return '--:--';
  }

  const hour = String(date.getHours()).padStart(2, '0');
  const minute = String(date.getMinutes()).padStart(2, '0');

  return `${hour}:${minute}`;
};

export type OrderStatusChange = (orderId: string, status: AdminOrder['status']) => void;
