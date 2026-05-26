import type { CheckoutForm, DeliveryMethod } from '../types/shop';
import { DELIVERY_ZONES } from '../config/business';

export type CheckoutErrors = Partial<Record<keyof CheckoutForm, string>>;

export const normalizePhone = (value: string) => value.replace(/\D/g, '');

export const getPhoneValidationState = (value: string) => {
  const digits = normalizePhone(value);

  if (digits.length >= 9) {
    return {
      label: 'Telefono listo para confirmar',
      tone: 'success' as const,
    };
  }

  if (digits.length >= 7) {
    return {
      label: 'Agrega codigo o completa 9 digitos si aplica',
      tone: 'warning' as const,
    };
  }

  return {
    label: 'Faltan digitos para contactar al cliente',
    tone: 'danger' as const,
  };
};

export const validateCheckoutForm = (form: CheckoutForm, deliveryMethod: DeliveryMethod): CheckoutErrors => {
  const errors: CheckoutErrors = {};
  const phoneDigits = normalizePhone(form.phone);

  if (form.name.trim().length < 2) {
    errors.name = 'Ingresa el nombre del cliente.';
  }

  if (phoneDigits.length < 9) {
    errors.phone = 'Ingresa un telefono valido.';
  }

  if (deliveryMethod === 'delivery' && form.address.trim().length < 5) {
    errors.address = 'Ingresa una direccion o referencia.';
  }

  if (!form.deliveryWindow.trim()) {
    errors.deliveryWindow = 'Elige un horario de entrega.';
  }

  if (deliveryMethod === 'delivery' && !DELIVERY_ZONES.some((zone) => zone.id === form.deliveryZoneId)) {
    errors.deliveryZoneId = 'Elige una zona de entrega.';
  }

  return errors;
};

export const hasCheckoutErrors = (errors: CheckoutErrors) => Object.keys(errors).length > 0;
