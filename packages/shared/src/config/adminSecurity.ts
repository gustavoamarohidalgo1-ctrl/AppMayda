type AdminSecurityEnv = {
  EXPO_PUBLIC_ADMIN_DEMO_PIN?: string;
  EXPO_PUBLIC_ENABLE_LOCAL_ADMIN?: string;
};

declare const process: {
  env?: AdminSecurityEnv;
};

const enabledValues = new Set(['1', 'true', 'yes', 'on']);

export const LOCAL_ADMIN_PIN = process.env?.EXPO_PUBLIC_ADMIN_DEMO_PIN?.trim() ?? '';

export const isLocalAdminModeEnabled = () =>
  enabledValues.has((process.env?.EXPO_PUBLIC_ENABLE_LOCAL_ADMIN ?? '').trim().toLowerCase()) &&
  LOCAL_ADMIN_PIN.length >= 4;
