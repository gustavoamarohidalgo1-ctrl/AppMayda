import { appConfig } from './appConfig';

export const LOCAL_ADMIN_PIN = appConfig.admin.demoPin;

export const isLocalAdminModeEnabled = () =>
  appConfig.admin.localAdminEnabled;
