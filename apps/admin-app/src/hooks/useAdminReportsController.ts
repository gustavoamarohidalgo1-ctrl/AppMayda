import AsyncStorage from '@react-native-async-storage/async-storage';
import { useCallback, useEffect, useMemo, useState } from 'react';

import {
  buildAdminReportSnapshot,
  createPrivacySafeAdminReportSnapshot,
  type AdminOrder,
  type AdminReportSnapshot,
  type OperatingExpense,
  type Product,
  type PurchaseEntry,
} from '@appmayda/shared/admin';

import { adminQueryClient, getAdminQueryDomainStaleMs } from '../services/adminQueryClient';

export type UseAdminReportsControllerParams = {
  defaultProfitMargin: number;
  marginStorageKey: string;
  now: Date;
  operatingExpenses: OperatingExpense[];
  orders: AdminOrder[];
  products: Product[];
  purchases: PurchaseEntry[];
};

export function useAdminReportsController({
  defaultProfitMargin,
  marginStorageKey,
  now,
  operatingExpenses,
  orders,
  products,
  purchases,
}: UseAdminReportsControllerParams) {
  const [reportStartDate, setReportStartDate] = useState('');
  const [reportEndDate, setReportEndDate] = useState('');
  const [profitMargin, setProfitMargin] = useState(String(defaultProfitMargin));
  const [reportSnapshot, setReportSnapshot] = useState<AdminReportSnapshot | null>(null);
  const [reportGeneratedAt, setReportGeneratedAt] = useState('');
  const [isGeneratingReport, setIsGeneratingReport] = useState(false);
  const [reportSnapshotSource, setReportSnapshotSource] = useState<'cache' | 'generated' | null>(null);

  useEffect(() => {
    setReportSnapshot(null);
    setReportGeneratedAt('');
    setReportSnapshotSource(null);
  }, [profitMargin, reportEndDate, reportStartDate, operatingExpenses, orders, products, purchases]);

  const reportMarginValue = useMemo(() => {
    const parsedMargin = Number(profitMargin);
    return Number.isNaN(parsedMargin) || parsedMargin < 0 ? defaultProfitMargin : parsedMargin;
  }, [defaultProfitMargin, profitMargin]);

  const reportCacheKey = useMemo(
    () => [
      'admin-report-snapshot',
      reportStartDate,
      reportEndDate,
      reportMarginValue,
      orders.length,
      products.length,
      purchases.length,
      operatingExpenses.length,
      orders[0]?.id ?? '',
      products[0]?.updatedAt ?? products[0]?.id ?? '',
      purchases[0]?.id ?? '',
      operatingExpenses[0]?.id ?? '',
    ] as const,
    [operatingExpenses, orders, products, purchases, reportEndDate, reportMarginValue, reportStartDate],
  );

  const buildSafeReportSnapshot = useCallback(() => {
    const nextSnapshot = buildAdminReportSnapshot({
      endDate: reportEndDate,
      expenses: operatingExpenses,
      fallbackMargin: reportMarginValue,
      now,
      orders,
      products,
      purchases,
      startDate: reportStartDate,
    });

    return createPrivacySafeAdminReportSnapshot(nextSnapshot);
  }, [now, operatingExpenses, orders, products, purchases, reportEndDate, reportMarginValue, reportStartDate]);

  const generateReportSnapshot = useCallback(() => {
    const safeSnapshot = buildSafeReportSnapshot();

    adminQueryClient.setQueryData({
      data: safeSnapshot,
      domain: 'reports',
      key: reportCacheKey,
      staleMs: getAdminQueryDomainStaleMs('reports'),
    });
    setReportSnapshot(safeSnapshot);
    setReportGeneratedAt(new Date().toISOString());
    setReportSnapshotSource('generated');
    return safeSnapshot;
  }, [buildSafeReportSnapshot, reportCacheKey]);

  const generateReportSnapshotAsync = useCallback(async () => {
    if (isGeneratingReport) {
      return reportSnapshot;
    }

    const willUseCache = adminQueryClient.isFresh(reportCacheKey);

    setIsGeneratingReport(true);

    try {
      const snapshot = await adminQueryClient.fetchQuery({
        domain: 'reports',
        key: reportCacheKey,
        queryFn: async () => {
          await new Promise((resolve) => setTimeout(resolve, 0));
          return buildSafeReportSnapshot();
        },
        staleMs: getAdminQueryDomainStaleMs('reports'),
      });

      setReportSnapshot(snapshot);
      setReportGeneratedAt(new Date().toISOString());
      setReportSnapshotSource(willUseCache ? 'cache' : 'generated');
      return snapshot;
    } finally {
      setIsGeneratingReport(false);
    }
  }, [buildSafeReportSnapshot, isGeneratingReport, reportCacheKey, reportSnapshot]);

  const updateProfitMargin = useCallback(
    async (value: string) => {
      setProfitMargin(value);
      await AsyncStorage.setItem(marginStorageKey, value);
    },
    [marginStorageKey],
  );

  return {
    generateReportSnapshot,
    generateReportSnapshotAsync,
    isGeneratingReport,
    profitMargin,
    reportEndDate,
    reportGeneratedAt,
    reportMarginValue,
    reportSnapshot,
    reportSnapshotSource,
    reportStartDate,
    setProfitMargin,
    setReportEndDate,
    setReportStartDate,
    updateProfitMargin,
  };
}
