import { useMemo } from 'react';

import {
  buildCustomerCrmInsights,
  buildCustomerCrmStats,
  buildCustomerLoyaltyActionReport,
  buildCustomerMarketingSummaries,
  buildCustomerProfitabilityReport,
  buildPostSaleExperienceReport,
  buildWeeklyMarketingCalendar,
  buildWhatsappCampaignAssistantReport,
  normalizeCustomerCrmText,
  type AdminOrder,
  type CustomerLoyaltyActionReport,
  type CustomerProfitabilityReport,
  type CustomerProfile,
  type PaymentReconciliationReport,
  type Product,
  type OrderClaim,
  type OrderPreparationRecord,
  type PostSaleExperienceReport,
  type ReturnsRefundsReport,
  type WhatsappCampaignAssistantReport,
} from '@appmayda/shared/admin';
import type { PromotionSettings } from '@appmayda/shared/catalog';

import type { CustomerInsight, CustomerSegmentFilter } from '../types/admin';

type UseAdminCustomersDomainParams = {
  claims: OrderClaim[];
  customerSearchTerm: string;
  customerSegmentFilter: CustomerSegmentFilter;
  fallbackMargin: number;
  now: Date;
  orders: AdminOrder[];
  paymentReconciliationReport: PaymentReconciliationReport;
  preparations: OrderPreparationRecord[];
  products: Product[];
  profiles: Record<string, CustomerProfile>;
  promotions: PromotionSettings | null;
  returnsRefundsReport: ReturnsRefundsReport;
};

export function useAdminCustomersDomain({
  claims,
  customerSearchTerm,
  customerSegmentFilter,
  fallbackMargin,
  now,
  orders,
  paymentReconciliationReport,
  preparations,
  products,
  profiles,
  promotions,
  returnsRefundsReport,
}: UseAdminCustomersDomainParams) {
  const customerInsights = useMemo<CustomerInsight[]>(() => {
    return buildCustomerCrmInsights({
      now,
      orders,
      profiles,
    });
  }, [now, orders, profiles]);
  const customerLoyaltyActionReport = useMemo<CustomerLoyaltyActionReport>(
    () => buildCustomerLoyaltyActionReport(customerInsights),
    [customerInsights],
  );
  const customerProfitabilityReport = useMemo<CustomerProfitabilityReport>(
    () =>
      buildCustomerProfitabilityReport({
        claims,
        customers: customerInsights,
        fallbackMargin,
        products,
      }),
    [claims, customerInsights, fallbackMargin, products],
  );
  const whatsappCampaignAssistantReport = useMemo<WhatsappCampaignAssistantReport>(
    () =>
      buildWhatsappCampaignAssistantReport({
        customerLoyaltyActionReport,
        customerProfitabilityReport,
        now,
      }),
    [customerLoyaltyActionReport, customerProfitabilityReport, now],
  );
  const postSaleExperienceReport = useMemo<PostSaleExperienceReport>(
    () =>
      buildPostSaleExperienceReport({
        claims,
        customerInsights,
        now,
        orders,
        paymentReconciliationReport,
        preparations,
        returnsRefundsReport,
      }),
    [
      claims,
      customerInsights,
      now,
      orders,
      paymentReconciliationReport,
      preparations,
      returnsRefundsReport,
    ],
  );
  const customerCrmStats = useMemo(() => buildCustomerCrmStats(customerInsights), [customerInsights]);
  const customerMarketingSummaries = useMemo(
    () => buildCustomerMarketingSummaries({ customers: customerInsights, settings: promotions ?? undefined }),
    [customerInsights, promotions],
  );
  const weeklyMarketingCalendar = useMemo(
    () => buildWeeklyMarketingCalendar({ customers: customerInsights, settings: promotions ?? undefined }),
    [customerInsights, promotions],
  );
  const campaignCustomers = useMemo(
    () =>
      customerInsights
        .filter((customer) => customer.campaignEligible)
        .sort((first, second) => {
          if (first.daysSinceLastOrder !== second.daysSinceLastOrder) {
            return second.daysSinceLastOrder - first.daysSinceLastOrder;
          }

          return second.totalSpent - first.totalSpent;
        }),
    [customerInsights],
  );
  const filteredCustomers = useMemo(() => {
    const query = normalizeCustomerCrmText(customerSearchTerm);

    return customerInsights.filter((customer) => {
      const matchesSegment = customerSegmentFilter === 'all'
        ? true
        : customerSegmentFilter === 'recordatorio'
          ? customer.daysSinceLastOrder >= 21
          : customer.tags.includes(customerSegmentFilter);
      const searchText = normalizeCustomerCrmText([
        customer.address,
        customer.campaignReason,
        customer.favoriteProducts.map((product) => product.name).join(' '),
        customer.frequencyLabel,
        customer.loyalty.automaticCoupon?.code ?? '',
        customer.loyalty.benefits.join(' '),
        customer.loyalty.birthdayPromotion?.code ?? '',
        customer.loyalty.level,
        customer.loyalty.referralCode,
        customer.name,
        customer.note ?? '',
        customer.phone,
        customer.reminderLabel,
        customer.tags.join(' '),
      ].join(' '));

      return matchesSegment && (!query || searchText.includes(query));
    });
  }, [customerInsights, customerSearchTerm, customerSegmentFilter]);

  return {
    campaignCustomers,
    customerCrmStats,
    customerInsights,
    customerLoyaltyActionReport,
    customerMarketingSummaries,
    customerProfitabilityReport,
    filteredCustomers,
    postSaleExperienceReport,
    weeklyMarketingCalendar,
    whatsappCampaignAssistantReport,
  };
}
