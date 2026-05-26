import assert from 'node:assert/strict';
import test from 'node:test';

import { hasCheckoutErrors, validateCheckoutForm } from '../packages/shared/src/utils/checkout';
import type { CheckoutForm } from '../packages/shared/src/types/shop';

const validForm: CheckoutForm = {
  address: 'Av. Central 123',
  addressReference: 'Puerta azul',
  deliveryWindow: 'Hoy 6:00 p.m.',
  deliveryZoneId: 'standard',
  name: 'Mayda Flores',
  note: '',
  paymentTiming: 'onDelivery',
  phone: '987 654 321',
};

test('delivery checkout accepts a complete valid form', () => {
  const errors = validateCheckoutForm(validForm, 'delivery');

  assert.equal(hasCheckoutErrors(errors), false);
});

test('delivery checkout validates phone, address, window and delivery zone', () => {
  const errors = validateCheckoutForm(
    {
      ...validForm,
      address: 'Av',
      deliveryWindow: '',
      deliveryZoneId: 'unknown',
      name: 'A',
      phone: '12345',
    },
    'delivery',
  );

  assert.equal(errors.name, 'Ingresa el nombre del cliente.');
  assert.equal(errors.phone, 'Ingresa un telefono valido.');
  assert.equal(errors.address, 'Ingresa una direccion o referencia.');
  assert.equal(errors.deliveryWindow, 'Elige un horario de entrega.');
  assert.equal(errors.deliveryZoneId, 'Elige una zona de entrega.');
});

test('pickup checkout does not require delivery address or delivery zone', () => {
  const errors = validateCheckoutForm(
    {
      ...validForm,
      address: '',
      deliveryZoneId: 'unknown',
    },
    'pickup',
  );

  assert.equal(errors.address, undefined);
  assert.equal(errors.deliveryZoneId, undefined);
});
