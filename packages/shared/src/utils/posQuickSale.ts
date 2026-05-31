import type { AdminOrder } from '../services/adminOrderService';
import type { StockMovement } from '../services/inventoryService';
import type { PaymentMethod, Product } from '../types/shop';
import { buildUnifiedAccountingLedger, type UnifiedLedgerEntry } from './unifiedAccountingLedger';
import { normalizeBarcode } from './barcode';
import { DEFAULT_STORE_ID, normalizeStoreId } from './multiStore';

export type PosCartLine = {
  barcode?: string;
  productId: string;
  productName: string;
  quantity: number;
  stockAvailable: number;
  unitPrice: number;
};

export type PosQuickSaleDraft = {
  amountReceived?: number;
  cart: PosCartLine[];
  customerName?: string;
  discount?: number;
  note?: string;
  paymentMethod: PaymentMethod;
  storeId?: string;
};

export type PosQuickSaleReceipt = {
  cashierEmail: string;
  changeDue: number;
  id: string;
  itemCount: number;
  lines: PosCartLine[];
  orderId: string;
  paidAmount: number;
  paymentMethod: PaymentMethod;
  receiptNumber: string;
  soldAt: string;
  storeId: string;
  subtotal: number;
  total: number;
};

export type PosQuickSaleResult = {
  ledgerEntries: UnifiedLedgerEntry[];
  nextProducts: Product[];
  order: AdminOrder;
  receipt: PosQuickSaleReceipt;
  stockMovements: StockMovement[];
};

export type PosQuickSaleValidation = {
  errors: string[];
  ok: boolean;
};

const roundMoney = (value: number) => Math.round(value * 100) / 100;
const createPosOrderId = (timestamp: number) => `POS-${timestamp.toString(36).toUpperCase()}`;
const normalizeQuantity = (quantity: number) => Math.max(1, Math.floor(quantity || 1));

export const createEmptyPosQuickSaleDraft = (storeId = DEFAULT_STORE_ID): PosQuickSaleDraft => ({
  cart: [],
  discount: 0,
  paymentMethod: 'Efectivo',
  storeId: normalizeStoreId(storeId),
});

export const addPosCartLine = ({
  cart,
  product,
  quantity = 1,
}: {
  cart: PosCartLine[];
  product: Product;
  quantity?: number;
}) => {
  if (!product.active || product.archivedAt) {
    throw new Error('product_not_available_for_pos');
  }

  const nextQuantity = normalizeQuantity(quantity);
  const existingLine = cart.find((line) => line.productId === product.id);

  if (existingLine) {
    return cart.map((line) =>
      line.productId === product.id
        ? {
            ...line,
            quantity: Math.min(product.stock, line.quantity + nextQuantity),
            stockAvailable: product.stock,
            unitPrice: product.price,
          }
        : line,
    );
  }

  return [
    ...cart,
    {
      barcode: normalizeBarcode(product.barcode) || undefined,
      productId: product.id,
      productName: product.name,
      quantity: Math.min(product.stock, nextQuantity),
      stockAvailable: product.stock,
      unitPrice: product.price,
    },
  ];
};

export const updatePosCartLineQuantity = ({
  cart,
  productId,
  quantity,
}: {
  cart: PosCartLine[];
  productId: string;
  quantity: number;
}) => {
  if (quantity <= 0) {
    return cart.filter((line) => line.productId !== productId);
  }

  return cart.map((line) =>
    line.productId === productId
      ? { ...line, quantity: Math.min(line.stockAvailable, normalizeQuantity(quantity)) }
      : line,
  );
};

export const calculatePosTotals = ({
  amountReceived,
  cart,
  discount = 0,
}: Pick<PosQuickSaleDraft, 'amountReceived' | 'cart' | 'discount'>) => {
  const subtotal = roundMoney(cart.reduce((total, line) => total + line.unitPrice * line.quantity, 0));
  const normalizedDiscount = roundMoney(Math.min(Math.max(0, discount), subtotal));
  const total = roundMoney(subtotal - normalizedDiscount);
  const paidAmount = roundMoney(Math.max(0, amountReceived ?? total));

  return {
    changeDue: roundMoney(Math.max(0, paidAmount - total)),
    discount: normalizedDiscount,
    itemCount: cart.reduce((total, line) => total + line.quantity, 0),
    paidAmount,
    subtotal,
    total,
  };
};

export const validatePosQuickSale = ({
  draft,
  products,
}: {
  draft: PosQuickSaleDraft;
  products: Product[];
}): PosQuickSaleValidation => {
  const errors: string[] = [];
  const productsById = new Map(products.map((product) => [product.id, product]));
  const totals = calculatePosTotals(draft);

  if (draft.cart.length === 0) {
    errors.push('Agrega al menos un producto.');
  }

  draft.cart.forEach((line) => {
    const product = productsById.get(line.productId);

    if (!product || !product.active || product.archivedAt) {
      errors.push(`${line.productName} no esta disponible para venta.`);
      return;
    }

    if (line.quantity > product.stock) {
      errors.push(`${line.productName} solo tiene ${product.stock} unidad(es).`);
    }
  });

  if (draft.paymentMethod === 'Efectivo' && (draft.amountReceived ?? totals.total) < totals.total) {
    errors.push('El efectivo recibido no cubre el total.');
  }

  return {
    errors,
    ok: errors.length === 0,
  };
};

export const createPosReceiptText = (receipt: PosQuickSaleReceipt) => [
  `Comprobante ${receipt.receiptNumber}`,
  `Pedido ${receipt.orderId}`,
  `Fecha ${receipt.soldAt}`,
  `Pago ${receipt.paymentMethod}`,
  '',
  ...receipt.lines.map((line) =>
    `${line.quantity} x ${line.productName} - S/ ${roundMoney(line.quantity * line.unitPrice).toFixed(2)}`,
  ),
  '',
  `Subtotal S/ ${receipt.subtotal.toFixed(2)}`,
  `Total S/ ${receipt.total.toFixed(2)}`,
  `Pagado S/ ${receipt.paidAmount.toFixed(2)}`,
  `Vuelto S/ ${receipt.changeDue.toFixed(2)}`,
].join('\n');

export const completePosQuickSale = ({
  cashierEmail,
  draft,
  now = new Date().toISOString(),
  products,
}: {
  cashierEmail: string;
  draft: PosQuickSaleDraft;
  now?: string;
  products: Product[];
}): PosQuickSaleResult => {
  const validation = validatePosQuickSale({ draft, products });

  if (!validation.ok) {
    throw new Error(validation.errors.join('\n'));
  }

  const timestamp = Date.parse(now) || Date.now();
  const orderId = createPosOrderId(timestamp);
  const storeId = normalizeStoreId(draft.storeId);
  const totals = calculatePosTotals(draft);
  const productById = new Map(products.map((product) => [product.id, product]));
  const nextProducts = products.map((product) => {
    const line = draft.cart.find((cartLine) => cartLine.productId === product.id);

    return line ? { ...product, stock: Math.max(0, product.stock - line.quantity) } : product;
  });
  const stockMovements = draft.cart.flatMap((line): StockMovement[] => {
    const currentProduct = productById.get(line.productId);
    const nextProduct = nextProducts.find((product) => product.id === line.productId);

    if (!currentProduct || !nextProduct) {
      return [];
    }

    return [{
      createdAt: now,
      id: `mov-${orderId}-${line.productId}`,
      nextStock: nextProduct.stock,
      previousStock: currentProduct.stock,
      productId: line.productId,
      productName: line.productName,
      quantity: -line.quantity,
      reason: `Venta rapida ${orderId}`,
      storeId,
      type: 'sale',
    }];
  });
  const order: AdminOrder = {
    createdAt: now,
    customerAddress: 'Mostrador',
    customerName: draft.customerName?.trim() || 'Venta mostrador',
    customerPhone: '',
    deliveryFee: 0,
    deliveryMethod: 'pickup',
    deliveryZoneId: 'store',
    deliveryWindow: 'Venta rapida',
    discount: totals.discount,
    id: orderId,
    internalNote: draft.note?.trim() || undefined,
    items: draft.cart.map((line) => ({
      price: line.unitPrice,
      productId: line.productId,
      productName: line.productName,
      quantity: line.quantity,
    })),
    paymentMethod: draft.paymentMethod,
    paymentStatus: 'verified',
    paymentTiming: 'now',
    status: 'delivered',
    storeId,
    subtotal: totals.subtotal,
    syncStatus: 'local',
    total: totals.total,
  };
  const receipt: PosQuickSaleReceipt = {
    cashierEmail,
    changeDue: totals.changeDue,
    id: `receipt-${orderId}`,
    itemCount: totals.itemCount,
    lines: draft.cart,
    orderId,
    paidAmount: totals.paidAmount,
    paymentMethod: draft.paymentMethod,
    receiptNumber: orderId,
    soldAt: now,
    storeId,
    subtotal: totals.subtotal,
    total: totals.total,
  };

  return {
    ledgerEntries: buildUnifiedAccountingLedger({
      generatedAt: now,
      orders: [order],
      products,
      stockMovements,
    }).entries,
    nextProducts,
    order,
    receipt,
    stockMovements,
  };
};
