import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const PAYMENT_PROOF_BUCKET = 'payment-proofs';
const MAX_UPLOAD_URLS_PER_MINUTE = 12;
const RATE_LIMIT_WINDOW_SECONDS = 60;

const corsHeaders = {
  'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-appmayda-client-id',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Origin': '*',
};

type UploadRequest = {
  fileName?: string | null;
  mimeType?: string | null;
  orderId?: string | null;
  phone?: string | null;
};

type CustomerOrderRow = {
  customer_phone: string;
  id: string;
  payment_method: 'Efectivo' | 'Yape' | 'Plin';
  payment_proof_image_url: string | null;
  status: 'pending' | 'confirmed' | 'ready' | 'delivered' | 'cancelled';
};

const jsonResponse = (status: number, payload: Record<string, unknown>) =>
  new Response(JSON.stringify(payload), {
    status,
    headers: {
      ...corsHeaders,
      'Content-Type': 'application/json',
    },
  });

const normalizePhone = (value?: string | null) => String(value ?? '').replace(/\D/g, '');

const getSafeOrderPath = (orderId: string) => orderId.replace(/[^a-zA-Z0-9_-]/g, '-').slice(0, 80);

const getExtension = (fileName?: string | null, mimeType?: string | null) => {
  const fileExtension = fileName?.split('.').pop()?.trim().toLowerCase();

  if (fileExtension && ['jpg', 'jpeg', 'png', 'webp', 'heic', 'heif'].includes(fileExtension)) {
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

const getRateLimitSubject = (request: Request, fallbackPhone: string) =>
  request.headers.get('x-appmayda-client-id')?.trim() ||
  request.headers.get('cf-connecting-ip')?.trim() ||
  request.headers.get('x-real-ip')?.trim() ||
  request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ||
  fallbackPhone ||
  'anonymous';

Deno.serve(async (request) => {
  if (request.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  if (request.method !== 'POST') {
    return jsonResponse(405, { error: 'method_not_allowed' });
  }

  const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? '';
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';

  if (!supabaseUrl || !serviceRoleKey) {
    return jsonResponse(500, { error: 'edge_function_not_configured' });
  }

  let payload: UploadRequest;

  try {
    payload = await request.json();
  } catch {
    return jsonResponse(400, { error: 'invalid_json' });
  }

  const orderId = payload.orderId?.trim() ?? '';
  const phone = normalizePhone(payload.phone);
  const mimeType = getMimeType(payload.mimeType);

  if (!orderId || phone.length < 9) {
    return jsonResponse(400, { error: 'invalid_order_or_phone' });
  }

  const adminClient = createClient(supabaseUrl, serviceRoleKey, {
    auth: {
      persistSession: false,
    },
  });

  const subject = getRateLimitSubject(request, phone);
  const { error: rateLimitError } = await adminClient.rpc('assert_rpc_rate_limit', {
    bucket_input: 'create_payment_proof_upload',
    max_requests: MAX_UPLOAD_URLS_PER_MINUTE,
    subject_input: subject,
    window_seconds: RATE_LIMIT_WINDOW_SECONDS,
  });

  if (rateLimitError) {
    const status = rateLimitError.message.includes('rpc_rate_limit_exceeded') ? 429 : 500;
    return jsonResponse(status, { error: rateLimitError.message });
  }

  const { data: orderData, error: orderError } = await adminClient
    .from('orders')
    .select('id, customer_phone, payment_method, payment_proof_image_url, status')
    .eq('id', orderId)
    .maybeSingle();
  const order = orderData as CustomerOrderRow | null;

  if (orderError) {
    return jsonResponse(500, { error: orderError.message });
  }

  if (!order || normalizePhone(order.customer_phone) !== phone) {
    return jsonResponse(404, { error: 'order_not_found' });
  }

  if (order.status === 'cancelled') {
    return jsonResponse(409, { error: 'order_cancelled' });
  }

  if (order.payment_method === 'Efectivo') {
    return jsonResponse(409, { error: 'payment_proof_not_required' });
  }

  if (order.payment_proof_image_url) {
    return jsonResponse(409, { error: 'payment_proof_already_attached' });
  }

  const extension = getExtension(payload.fileName, mimeType);
  const objectPath = `${getSafeOrderPath(order.id)}/${Date.now().toString(36)}-${crypto.randomUUID()}.${extension}`;
  const { data: signedUpload, error: signedUploadError } = await adminClient
    .storage
    .from(PAYMENT_PROOF_BUCKET)
    .createSignedUploadUrl(objectPath, { upsert: false });

  if (signedUploadError || !signedUpload?.signedUrl || !signedUpload.token) {
    return jsonResponse(500, { error: signedUploadError?.message ?? 'signed_upload_url_failed' });
  }

  return jsonResponse(200, {
    bucket: PAYMENT_PROOF_BUCKET,
    contentType: mimeType,
    expiresInSeconds: 2 * 60 * 60,
    objectPath,
    path: signedUpload.path,
    signedUrl: signedUpload.signedUrl,
    token: signedUpload.token,
  });
});
