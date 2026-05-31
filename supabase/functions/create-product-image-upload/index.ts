import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const PRODUCT_IMAGE_BUCKET = 'product-images';
const MAX_UPLOAD_URLS_PER_MINUTE = 20;
const RATE_LIMIT_WINDOW_SECONDS = 60;

const corsHeaders = {
  'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-appmayda-client-id',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Origin': '*',
};

type UploadRequest = {
  fileName?: string | null;
  fileSize?: number | null;
  mimeType?: string | null;
  productId?: string | null;
};

type AdminUserRow = {
  role: 'accountant' | 'cashier' | 'courier' | 'owner' | 'seller' | null;
};

const jsonResponse = (status: number, payload: Record<string, unknown>) =>
  new Response(JSON.stringify(payload), {
    status,
    headers: {
      ...corsHeaders,
      'Content-Type': 'application/json',
    },
  });

const getSafePathSegment = (value?: string | null) =>
  String(value ?? '')
    .replace(/[^a-zA-Z0-9_-]/g, '-')
    .replace(/-+/g, '-')
    .slice(0, 80) || 'producto';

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

const getRateLimitSubject = (request: Request, fallbackEmail: string) =>
  request.headers.get('x-appmayda-client-id')?.trim() ||
  request.headers.get('cf-connecting-ip')?.trim() ||
  request.headers.get('x-real-ip')?.trim() ||
  request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ||
  fallbackEmail ||
  'anonymous';

const getBearerToken = (request: Request) => {
  const authorization = request.headers.get('authorization') ?? '';

  return authorization.replace(/^Bearer\s+/i, '').trim();
};

const createObjectPath = ({
  extension,
  fileName,
  productId,
}: {
  extension: string;
  fileName?: string | null;
  productId: string;
}) => {
  const safeFileName = getSafePathSegment(fileName?.replace(/\.[^.]+$/, '') || 'imagen');

  return `${getSafePathSegment(productId)}/${Date.now().toString(36)}-${crypto.randomUUID()}-${safeFileName}.${extension}`;
};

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

  const productId = payload.productId?.trim() ?? '';
  const fileSize = Number(payload.fileSize ?? 0);
  const mimeType = getMimeType(payload.mimeType);

  if (!productId) {
    return jsonResponse(400, { error: 'product_id_required' });
  }

  if (fileSize > 5 * 1024 * 1024) {
    return jsonResponse(413, { error: 'product_image_too_large' });
  }

  const token = getBearerToken(request);

  if (!token) {
    return jsonResponse(401, { error: 'admin_session_required' });
  }

  const adminClient = createClient(supabaseUrl, serviceRoleKey, {
    auth: {
      persistSession: false,
    },
  });
  const { data: userData, error: userError } = await adminClient.auth.getUser(token);
  const email = userData.user?.email?.trim().toLowerCase() ?? '';

  if (userError || !email) {
    return jsonResponse(401, { error: userError?.message ?? 'invalid_admin_session' });
  }

  const { data: adminData, error: adminError } = await adminClient
    .from('admin_users')
    .select('role')
    .eq('email', email)
    .maybeSingle();
  const adminUser = adminData as AdminUserRow | null;

  if (adminError) {
    return jsonResponse(500, { error: adminError.message });
  }

  if (!adminUser || !['owner', 'seller'].includes(adminUser.role ?? '')) {
    return jsonResponse(403, { error: 'insufficient_admin_permission' });
  }

  const subject = getRateLimitSubject(request, email);
  const { error: rateLimitError } = await adminClient.rpc('assert_rpc_rate_limit', {
    bucket_input: 'create_product_image_upload',
    max_requests: MAX_UPLOAD_URLS_PER_MINUTE,
    subject_input: subject,
    window_seconds: RATE_LIMIT_WINDOW_SECONDS,
  });

  if (rateLimitError) {
    const status = rateLimitError.message.includes('rpc_rate_limit_exceeded') ? 429 : 500;
    return jsonResponse(status, { error: rateLimitError.message });
  }

  const extension = getExtension(payload.fileName, mimeType);
  const objectPath = createObjectPath({
    extension,
    fileName: payload.fileName,
    productId,
  });
  const { data: signedUpload, error: signedUploadError } = await adminClient
    .storage
    .from(PRODUCT_IMAGE_BUCKET)
    .createSignedUploadUrl(objectPath, { upsert: false });

  if (signedUploadError || !signedUpload?.signedUrl || !signedUpload.token) {
    return jsonResponse(500, { error: signedUploadError?.message ?? 'signed_upload_url_failed' });
  }

  return jsonResponse(200, {
    bucket: PRODUCT_IMAGE_BUCKET,
    contentType: mimeType,
    expiresInSeconds: 2 * 60 * 60,
    objectPath,
    path: signedUpload.path,
    publicUrl: `${supabaseUrl}/storage/v1/object/public/${PRODUCT_IMAGE_BUCKET}/${objectPath}`,
    signedUrl: signedUpload.signedUrl,
    token: signedUpload.token,
  });
});
