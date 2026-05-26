export const PAYMENT_PROOF_BUCKET = 'payment-proofs';

const remoteUrlPattern = /^https?:\/\//i;

export const isRemotePaymentProofUrl = (uri?: string | null) => Boolean(uri?.trim().match(remoteUrlPattern));

export const isLocalPaymentProofUri = (uri?: string | null) => {
  const value = uri?.trim() ?? '';

  return value.startsWith('file:') || value.startsWith('data:') || value.startsWith('blob:');
};

export const isPaymentProofStoragePath = (value?: string | null) => {
  const path = value?.trim() ?? '';

  return Boolean(
    path &&
      !isRemotePaymentProofUrl(path) &&
      !isLocalPaymentProofUri(path) &&
      !path.includes('://') &&
      !path.startsWith('/') &&
      path.includes('/') &&
      /^[a-zA-Z0-9._~!$&'()*+,;=:@/-]+$/.test(path),
  );
};

export const encodePaymentProofObjectPath = (objectPath: string) =>
  objectPath
    .split('/')
    .filter(Boolean)
    .map((segment) => encodeURIComponent(segment))
    .join('/');

export const getPaymentProofStoragePath = (value?: string | null) => {
  const source = value?.trim() ?? '';

  if (!source) {
    return null;
  }

  if (isPaymentProofStoragePath(source)) {
    return source;
  }

  if (!isRemotePaymentProofUrl(source)) {
    return null;
  }

  try {
    const url = new URL(source);
    const decodedPath = decodeURIComponent(url.pathname);
    const storageMarkers = [
      `/storage/v1/object/public/${PAYMENT_PROOF_BUCKET}/`,
      `/storage/v1/object/sign/${PAYMENT_PROOF_BUCKET}/`,
    ];
    const matchedMarker = storageMarkers.find((marker) => decodedPath.includes(marker));

    if (!matchedMarker) {
      return null;
    }

    const objectPath = decodedPath.slice(decodedPath.indexOf(matchedMarker) + matchedMarker.length);

    return isPaymentProofStoragePath(objectPath) ? objectPath : null;
  } catch {
    return null;
  }
};
