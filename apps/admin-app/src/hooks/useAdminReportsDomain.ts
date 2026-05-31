import {
  useAdminReportsController,
  type UseAdminReportsControllerParams,
} from './useAdminReportsController';

export function useAdminReportsDomain(params: UseAdminReportsControllerParams) {
  return useAdminReportsController(params);
}
