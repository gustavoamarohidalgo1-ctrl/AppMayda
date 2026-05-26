import { BUSINESS_WHATSAPP, getDeliveryZoneById } from '../config/business';
import type { CartLine, CheckoutForm, DeliveryMethod, PaymentMethod, PaymentTiming, Product } from '../types/shop';
import { formatCurrency } from './currency';

type OrderLine = CartLine & {
  product: Product;
};

type OrderMessageInput = {
  orderId: string;
  businessName: string;
  items: OrderLine[];
  form: CheckoutForm;
  deliveryMethod: DeliveryMethod;
  paymentMethod: PaymentMethod;
  paymentOperationNumber?: string;
  paymentProofImageUrl?: string;
  deliveryFee?: number;
  discount?: number;
  subtotal?: number;
  total: number;
};

const paymentTimingLabels: Record<PaymentTiming, string> = {
  now: 'Pagar ahora',
  onDelivery: 'Pagar al recibir',
};

export const createOrderMessage = ({
  orderId,
  businessName,
  items,
  form,
  deliveryMethod,
  deliveryFee = 0,
  discount = 0,
  paymentMethod,
  paymentOperationNumber,
  paymentProofImageUrl,
  subtotal,
  total,
}: OrderMessageInput) => {
  const productLines = items.map((item) => {
    const lineTotal = item.product.price * item.quantity;
    return `- ${item.quantity} x ${item.product.name}: ${formatCurrency(lineTotal)}`;
  });

  return [
    `Hola ${businessName}, quiero hacer este pedido:`,
    `Pedido: ${orderId}`,
    '',
    ...productLines,
    '',
    subtotal !== undefined ? `Subtotal: ${formatCurrency(subtotal)}` : '',
    discount > 0 ? `Descuento: -${formatCurrency(discount)}` : '',
    deliveryFee > 0 ? `Delivery: ${formatCurrency(deliveryFee)}` : '',
    `Total: ${formatCurrency(total)}`,
    `Pago: ${paymentMethod} - ${paymentTimingLabels[form.paymentTiming] ?? 'Por coordinar'}`,
    paymentOperationNumber?.trim() ? `Operacion: ${paymentOperationNumber.trim()}` : '',
    paymentProofImageUrl?.trim() ? 'Comprobante: imagen adjunta en el pedido' : '',
    `Entrega: ${deliveryMethod === 'delivery' ? 'Delivery' : 'Recojo en tienda'}`,
    deliveryMethod === 'delivery' ? `Zona: ${getDeliveryZoneById(form.deliveryZoneId)?.label ?? 'Por confirmar'}` : '',
    `Horario: ${form.deliveryWindow || 'Por coordinar'}`,
    '',
    `Cliente: ${form.name.trim()}`,
    `Telefono: ${form.phone.trim()}`,
    form.address.trim() ? `Direccion/referencia: ${form.address.trim()}` : '',
    form.addressReference?.trim() ? `Referencia exacta: ${form.addressReference.trim()}` : '',
    form.note.trim() ? `Nota: ${form.note.trim()}` : '',
  ]
    .filter(Boolean)
    .join('\n');
};

export const buildWhatsAppUrl = (message: string) => {
  const encodedMessage = encodeURIComponent(message);
  const phone = BUSINESS_WHATSAPP.trim();

  if (!phone) {
    return `https://wa.me/?text=${encodedMessage}`;
  }

  return `https://wa.me/${phone}?text=${encodedMessage}`;
};
