import { fetch as expoFetch } from 'expo/fetch';
import { Directory, File, Paths } from 'expo-file-system';
import { Platform } from 'react-native';

import {
  isSupabaseConfigured,
  loadSupabaseClientId,
  loadSupabaseSession,
  supabaseConfig,
  supabaseFetch,
} from './supabaseClient';
import {
  PAYMENT_PROOF_BUCKET,
  encodePaymentProofObjectPath,
  getPaymentProofStoragePath,
  isRemotePaymentProofUrl,
} from '../utils/paymentProof';

export type PaymentProofImageInput = {
  customerPhone?: string | null;
  fileName?: string | null;
  mimeType?: string | null;
  orderId: string;
  uri: string;
};

export type QueuedPaymentProofUploadPayload = {
  customerPhone?: string | null;
  fileName?: string | null;
  localUri: string;
  mimeType?: string | null;
  orderId: string;
  submittedAt?: string;
};

export type AttachCustomerPaymentProofInput = {
  orderId: string;
  phone: string;
  remotePath: string;
  submittedAt?: string;
};

const getSafeOrderPath = (orderId: string) => orderId.replace(/[^a-zA-Z0-9_-]/g, '-').slice(0, 80);

const getFileExtension = (fileName?: string | null, mimeType?: string | null) => {
  const fileExtension = fileName?.split('.').pop()?.trim().toLowerCase();

  if (fileExtension && /^[a-z0-9]{2,5}$/.test(fileExtension)) {
    return fileExtension === 'jpeg' ? 'jpg' : fileExtension;
  }

  if (mimeType?.includes('png')) {
    return 'png';
  }

  if (mimeType?.includes('webp')) {
    return 'webp';
  }

  if (mimeType?.includes('heic')) {
    return 'heic';
  }

  if (mimeType?.includes('heif')) {
    return 'heif';
  }

  return 'jpg';
};

const getMimeType = (mimeType?: string | null) =>
  mimeType && ['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif'].includes(mimeType)
    ? mimeType
    : 'image/jpeg';

type PaymentProofSignedUploadResponse = {
  bucket: string;
  contentType?: string;
  expiresInSeconds: number;
  objectPath: string;
  path: string;
  signedUrl: string;
  token: string;
};

const createPaymentProofSignedUpload = async ({
  customerPhone,
  fileName,
  mimeType,
  orderId,
}: Omit<PaymentProofImageInput, 'uri'>) => {
  const normalizedPhone = customerPhone?.trim();

  if (!normalizedPhone) {
    throw new Error('payment_proof_customer_phone_required');
  }

  const session = await loadSupabaseSession();
  const authorizationToken = session?.accessToken ?? supabaseConfig.anonKey;
  const clientId = await loadSupabaseClientId();
  const response = await expoFetch(`${supabaseConfig.url}/functions/v1/create-payment-proof-upload`, {
    method: 'POST',
    headers: {
      apikey: supabaseConfig.anonKey,
      Authorization: `Bearer ${authorizationToken}`,
      'Content-Type': 'application/json',
      'X-AppMayda-Client-Id': clientId,
    },
    body: JSON.stringify({
      fileName,
      mimeType: getMimeType(mimeType),
      orderId,
      phone: normalizedPhone,
    }),
  });

  if (!response.ok) {
    const detail = await response.text();
    throw new Error(detail || 'No se pudo preparar la subida del comprobante.');
  }

  return response.json() as Promise<PaymentProofSignedUploadResponse>;
};

export const persistPaymentProofImageLocally = ({
  fileName,
  mimeType,
  orderId,
  uri,
}: PaymentProofImageInput): PaymentProofImageInput => {
  if (Platform.OS === 'web' || isRemotePaymentProofUrl(uri)) {
    return { fileName, mimeType, orderId, uri };
  }

  const directory = new Directory(Paths.document, 'payment-proofs');

  if (!directory.exists) {
    directory.create({ intermediates: true });
  }

  const extension = getFileExtension(fileName, mimeType);
  const destination = new File(
    directory,
    `${getSafeOrderPath(orderId)}-${Date.now().toString(36)}.${extension}`,
  );
  const source = new File(uri);

  source.copy(destination);

  return {
    fileName: destination.name,
    mimeType,
    orderId,
    uri: destination.uri,
  };
};

export const uploadPaymentProofImage = async ({
  customerPhone,
  fileName,
  mimeType,
  orderId,
  uri,
}: PaymentProofImageInput) => {
  if (!isSupabaseConfigured() || isRemotePaymentProofUrl(uri)) {
    return getPaymentProofStoragePath(uri) ?? uri;
  }

  const file = new File(uri);
  const signedUpload = await createPaymentProofSignedUpload({
    customerPhone,
    fileName,
    mimeType,
    orderId,
  });
  const signedUrl = signedUpload.signedUrl.startsWith('/')
    ? `${supabaseConfig.url}${signedUpload.signedUrl}`
    : signedUpload.signedUrl;
  const uploadResponse = await expoFetch(signedUrl, {
    method: 'PUT',
    headers: {
      apikey: supabaseConfig.anonKey,
      'cache-control': 'max-age=3600',
      'Content-Type': signedUpload.contentType ?? getMimeType(mimeType),
      'x-upsert': 'false',
    },
    body: file,
  });

  if (!uploadResponse.ok) {
    const detail = await uploadResponse.text();
    throw new Error(detail || 'No se pudo subir el comprobante.');
  }

  return signedUpload.objectPath;
};

export const createAttachCustomerPaymentProofRpcBody = ({
  orderId,
  phone,
  remotePath,
  submittedAt,
}: AttachCustomerPaymentProofInput) => ({
  order_id_input: orderId,
  payment_proof_image_url_input: remotePath,
  payment_proof_submitted_at_input: submittedAt ?? null,
  phone_input: phone,
});

export const attachCustomerPaymentProof = async (input: AttachCustomerPaymentProofInput) => {
  if (!isSupabaseConfigured()) {
    return undefined;
  }

  return supabaseFetch('rpc/attach_customer_payment_proof', {
    method: 'POST',
    body: createAttachCustomerPaymentProofRpcBody(input),
  });
};

export const createSignedPaymentProofUrl = async (
  paymentProofImageUrl?: string | null,
  expiresInSeconds = 5 * 60,
) => {
  const storedPath = getPaymentProofStoragePath(paymentProofImageUrl);
  const fallbackUrl = paymentProofImageUrl?.trim();

  if (!storedPath) {
    return fallbackUrl || undefined;
  }

  if (!isSupabaseConfigured()) {
    return undefined;
  }

  const session = await loadSupabaseSession();
  const authorizationToken = session?.accessToken ?? supabaseConfig.anonKey;
  const encodedObjectPath = encodePaymentProofObjectPath(storedPath);
  const response = await expoFetch(
    `${supabaseConfig.url}/storage/v1/object/sign/${PAYMENT_PROOF_BUCKET}/${encodedObjectPath}`,
    {
      method: 'POST',
      headers: {
        apikey: supabaseConfig.anonKey,
        Authorization: `Bearer ${authorizationToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ expiresIn: expiresInSeconds }),
    },
  );

  if (!response.ok) {
    const detail = await response.text();
    throw new Error(detail || 'No se pudo abrir el comprobante.');
  }

  const payload = (await response.json()) as {
    signedURL?: string;
    signedUrl?: string;
    signed_url?: string;
  };
  const signedUrl = payload.signedURL ?? payload.signedUrl ?? payload.signed_url;

  if (!signedUrl) {
    throw new Error('No se pudo crear la URL firmada del comprobante.');
  }

  if (isRemotePaymentProofUrl(signedUrl)) {
    return signedUrl;
  }

  if (signedUrl.startsWith('/storage/v1/')) {
    return `${supabaseConfig.url}${signedUrl}`;
  }

  return `${supabaseConfig.url}/storage/v1${signedUrl.startsWith('/') ? signedUrl : `/${signedUrl}`}`;
};
