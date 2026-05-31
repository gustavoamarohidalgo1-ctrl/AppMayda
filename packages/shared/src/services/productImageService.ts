import { fetch as expoFetch } from 'expo/fetch';
import { File } from 'expo-file-system';
import { Platform } from 'react-native';

import {
  isSupabaseConfigured,
  loadSupabaseClientId,
  loadSupabaseSession,
  supabaseConfig,
  supabaseFetch,
} from './supabaseClient';

export const PRODUCT_IMAGE_BUCKET = 'product-images';
export const MAX_PRODUCT_IMAGE_BYTES = 5 * 1024 * 1024;

export type ProductImageInput = {
  fileName?: string | null;
  fileSize?: number | null;
  mimeType?: string | null;
  productId: string;
  uri: string;
};

export type ProductImageValidation = {
  contentType: string;
  extension: string;
};

const mimeTypeByExtension: Record<string, string> = {
  heic: 'image/heic',
  heif: 'image/heif',
  jpeg: 'image/jpeg',
  jpg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
};

const allowedMimeTypes = new Set(Object.values(mimeTypeByExtension));

const getSafePathSegment = (value: string) =>
  value.replace(/[^a-zA-Z0-9_-]/g, '-').replace(/-+/g, '-').slice(0, 80) || 'producto';

const getExtensionFromFileName = (fileName?: string | null) => {
  const extension = fileName?.split('.').pop()?.trim().toLowerCase();

  return extension && mimeTypeByExtension[extension] ? extension : undefined;
};

const getExtensionFromMimeType = (mimeType?: string | null) => {
  const normalizedMimeType = mimeType?.trim().toLowerCase();

  if (!normalizedMimeType) {
    return undefined;
  }

  return Object.entries(mimeTypeByExtension).find(([, type]) => type === normalizedMimeType)?.[0];
};

export const validateProductImageAsset = ({
  fileName,
  fileSize,
  mimeType,
}: Omit<ProductImageInput, 'productId' | 'uri'>): ProductImageValidation => {
  if (fileSize && fileSize > MAX_PRODUCT_IMAGE_BYTES) {
    throw new Error('La imagen supera 5 MB. Elige una imagen mas liviana.');
  }

  const normalizedMimeType = mimeType?.trim().toLowerCase();
  const extension = getExtensionFromFileName(fileName) ?? getExtensionFromMimeType(normalizedMimeType) ?? 'jpg';
  const contentType = normalizedMimeType && allowedMimeTypes.has(normalizedMimeType)
    ? normalizedMimeType
    : mimeTypeByExtension[extension];

  if (!contentType || !allowedMimeTypes.has(contentType)) {
    throw new Error('Formato no soportado. Usa JPG, PNG, WEBP, HEIC o HEIF.');
  }

  return {
    contentType,
    extension: extension === 'jpeg' ? 'jpg' : extension,
  };
};

export const createProductImageObjectPath = ({
  fileName,
  fileSize,
  mimeType,
  productId,
}: Omit<ProductImageInput, 'uri'>) => {
  const { extension } = validateProductImageAsset({ fileName, fileSize, mimeType });
  const safeProductId = getSafePathSegment(productId);
  const safeFileName = getSafePathSegment(fileName?.replace(/\.[^.]+$/, '') || 'imagen');

  return `${safeProductId}/${Date.now().toString(36)}-${safeFileName}.${extension}`;
};

export const encodeProductImageObjectPath = (objectPath: string) =>
  objectPath
    .split('/')
    .map((segment) => encodeURIComponent(segment))
    .join('/');

const isRemoteUri = (uri: string) => /^https?:\/\//i.test(uri);

const createProductImageUploadBody = async (uri: string) => {
  if (Platform.OS === 'web' && !isRemoteUri(uri)) {
    const response = await globalThis.fetch(uri);

    if (!response.ok) {
      throw new Error('No se pudo leer la imagen seleccionada.');
    }

    return response.blob();
  }

  return new File(uri);
};

export const getProductImagePublicUrl = (objectPath: string) =>
  `${supabaseConfig.url}/storage/v1/object/public/${PRODUCT_IMAGE_BUCKET}/${encodeProductImageObjectPath(objectPath)}`;

type ProductImageSignedUploadResponse = {
  bucket: string;
  contentType?: string;
  expiresInSeconds: number;
  objectPath: string;
  path: string;
  publicUrl?: string;
  signedUrl?: string;
  token?: string;
};

const createProductImageSignedUpload = async ({
  fileName,
  fileSize,
  mimeType,
  productId,
}: Omit<ProductImageInput, 'uri'>) => {
  const session = await loadSupabaseSession();

  if (!session?.accessToken) {
    throw new Error('Inicia sesion con Supabase para subir imagenes del catalogo.');
  }

  const clientId = await loadSupabaseClientId();
  const response = await expoFetch(`${supabaseConfig.url}/functions/v1/create-product-image-upload`, {
    body: JSON.stringify({
      fileName,
      fileSize,
      mimeType,
      productId,
    }),
    headers: {
      apikey: supabaseConfig.anonKey,
      Authorization: `Bearer ${session.accessToken}`,
      'Content-Type': 'application/json',
      'X-AppMayda-Client-Id': clientId,
    },
    method: 'POST',
  });

  if (!response.ok) {
    const detail = await response.text();
    throw new Error(detail || 'No se pudo preparar la subida de imagen.');
  }

  return response.json() as Promise<ProductImageSignedUploadResponse>;
};

export const uploadProductImage = async ({
  fileName,
  fileSize,
  mimeType,
  productId,
  uri,
}: ProductImageInput) => {
  if (!uri.trim()) {
    throw new Error('Selecciona una imagen valida.');
  }

  if (!isSupabaseConfigured() || isRemoteUri(uri)) {
    return uri;
  }

  const { contentType } = validateProductImageAsset({ fileName, fileSize, mimeType });
  const signedUpload = await createProductImageSignedUpload({
    fileName,
    fileSize,
    mimeType,
    productId,
  });

  if (!signedUpload.signedUrl) {
    throw new Error('No se pudo preparar la subida de imagen.');
  }

  const signedUrl = signedUpload.signedUrl.startsWith('/')
    ? `${supabaseConfig.url}${signedUpload.signedUrl}`
    : signedUpload.signedUrl;
  const uploadResponse = await expoFetch(signedUrl, {
    body: await createProductImageUploadBody(uri),
    headers: {
      apikey: supabaseConfig.anonKey,
      'cache-control': 'max-age=31536000',
      'Content-Type': signedUpload.contentType ?? contentType,
      'x-upsert': 'false',
    },
    method: 'PUT',
  });

  if (!uploadResponse.ok) {
    const detail = await uploadResponse.text();
    throw new Error(detail || 'No se pudo subir la imagen del producto.');
  }

  return signedUpload.publicUrl ?? getProductImagePublicUrl(signedUpload.objectPath);
};

export const cleanupOrphanProductImages = async (maxAgeHours = 24) => {
  if (!isSupabaseConfigured()) {
    return 0;
  }

  const result = await supabaseFetch<number | number[]>('rpc/cleanup_orphan_product_images', {
    body: { max_age_hours_input: Math.max(1, Math.floor(maxAgeHours)) },
    method: 'POST',
  });

  return Array.isArray(result) ? Number(result[0] ?? 0) : Number(result ?? 0);
};
