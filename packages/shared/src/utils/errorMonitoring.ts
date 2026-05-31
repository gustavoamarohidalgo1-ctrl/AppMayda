export const APPMAYDA_APP_VERSION = '1.0.0';

export type AppErrorSurface = 'admin' | 'customer';
export type AppErrorSeverity = 'error' | 'fatal' | 'warning';
export type AppErrorMetadataValue =
  | AppErrorMetadataValue[]
  | boolean
  | null
  | number
  | string
  | { [key: string]: AppErrorMetadataValue };

export type AppErrorEvent = {
  action: string;
  actorEmail?: string;
  appSurface: AppErrorSurface;
  appVersion: string;
  createdAt: string;
  deviceId?: string;
  entityId?: string;
  entityType?: string;
  id: string;
  message: string;
  metadata?: Record<string, AppErrorMetadataValue>;
  screen: string;
  sessionId?: string;
  severity: AppErrorSeverity;
  stack?: string;
};

const truncateErrorMetadata = (value: string | undefined, maxLength: number) => {
  const normalizedValue = value?.trim() ?? '';

  return normalizedValue.length > maxLength ? normalizedValue.slice(0, maxLength) : normalizedValue;
};

export const createErrorBoundaryMetadata = ({
  componentStack,
  errorId,
  retryCount,
}: {
  componentStack?: string;
  errorId: string;
  retryCount: number;
}): Record<string, AppErrorMetadataValue> => ({
  boundaryErrorId: truncateErrorMetadata(errorId, 120),
  componentStack: truncateErrorMetadata(componentStack, 1600),
  retryCount,
});

export const summarizeAppErrorEvents = (events: AppErrorEvent[]) => {
  const unresolved = events.filter((event) => event.severity !== 'warning').length;
  const lastEvent = events[0];
  const bySurface = events.reduce<Record<AppErrorSurface, number>>(
    (summary, event) => ({
      ...summary,
      [event.appSurface]: summary[event.appSurface] + 1,
    }),
    { admin: 0, customer: 0 },
  );

  return {
    bySurface,
    lastEventAt: lastEvent?.createdAt,
    total: events.length,
    unresolved,
  };
};
