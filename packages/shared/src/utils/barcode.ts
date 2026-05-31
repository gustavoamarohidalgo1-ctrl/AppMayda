import type { Product } from '../types/shop';

export type BarcodeValidationResult = {
  format: 'ean_13' | 'ean_8' | 'gtin_14' | 'upc_a' | 'unknown';
  normalized: string;
  valid: boolean;
};

const gtinFormats: Record<number, BarcodeValidationResult['format']> = {
  8: 'ean_8',
  12: 'upc_a',
  13: 'ean_13',
  14: 'gtin_14',
};

export const normalizeBarcode = (value?: string | null) =>
  (value ?? '').replace(/[^\d]/g, '').trim();

export const calculateGtinCheckDigit = (digitsWithoutCheck: string) => {
  const normalized = normalizeBarcode(digitsWithoutCheck);
  const sum = normalized
    .split('')
    .reverse()
    .reduce((total, digit, index) => total + Number(digit) * (index % 2 === 0 ? 3 : 1), 0);

  return String((10 - (sum % 10)) % 10);
};

export const validateBarcode = (value?: string | null): BarcodeValidationResult => {
  const normalized = normalizeBarcode(value);
  const format = gtinFormats[normalized.length] ?? 'unknown';

  if (format === 'unknown') {
    return { format, normalized, valid: false };
  }

  const checkDigit = normalized.slice(-1);
  const expected = calculateGtinCheckDigit(normalized.slice(0, -1));

  return {
    format,
    normalized,
    valid: checkDigit === expected,
  };
};

export const findProductByBarcode = <ProductLike extends Pick<Product, 'barcode' | 'id' | 'name'>>(
  products: ProductLike[],
  scanValue?: string | null,
) => {
  const normalized = normalizeBarcode(scanValue);

  if (!normalized) {
    return undefined;
  }

  return products.find((product) => normalizeBarcode(product.barcode) === normalized);
};

export const assignBarcodeToProduct = <ProductLike extends Pick<Product, 'barcode' | 'id'>>({
  barcode,
  product,
  products,
}: {
  barcode: string;
  product: ProductLike;
  products: ProductLike[];
}) => {
  const validation = validateBarcode(barcode);

  if (!validation.valid) {
    throw new Error('invalid_barcode');
  }

  const duplicateProduct = products.find(
    (candidate) =>
      candidate.id !== product.id &&
      normalizeBarcode(candidate.barcode) === validation.normalized,
  );

  if (duplicateProduct) {
    throw new Error('barcode_already_assigned');
  }

  return {
    ...product,
    barcode: validation.normalized,
  };
};
