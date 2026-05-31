import type { CustomerLoyaltyAction, CustomerLoyaltyActionReport, CustomerLoyaltyActionType } from './customerLoyaltyEngine';
import type { CustomerProfitabilityReport } from './customerProfitability';

export type WhatsappCampaignAssistantLine = {
  actionType: CustomerLoyaltyActionType;
  couponCode?: string;
  customerName: string;
  marginProtected: boolean;
  phone: string;
  priority: number;
  reason: string;
  suggestedProducts: string[];
  title: string;
};

export type WhatsappCampaignAssistantReport = {
  generatedAt: string;
  lines: WhatsappCampaignAssistantLine[];
  summary: {
    birthdayCount: number;
    highValueCount: number;
    inactiveCount: number;
    marginProtectedCount: number;
    reorderCount: number;
    totalCount: number;
  };
};

const isMarginProtected = (
  action: CustomerLoyaltyAction,
  customerProfitabilityReport: CustomerProfitabilityReport,
) => {
  const customer = customerProfitabilityReport.customers.find((line) => line.phone === action.phone);

  if (!customer) {
    return true;
  }

  return customer.risk !== 'red' && customer.realMarginRate >= 0.18;
};

export const buildWhatsappCampaignAssistantReport = ({
  customerLoyaltyActionReport,
  customerProfitabilityReport,
  now = new Date(),
}: {
  customerLoyaltyActionReport: CustomerLoyaltyActionReport;
  customerProfitabilityReport: CustomerProfitabilityReport;
  now?: Date;
}): WhatsappCampaignAssistantReport => {
  const campaignActionTypes = new Set<CustomerLoyaltyActionType>(['birthday', 'coupon', 'recovery', 'reorder', 'vip']);
  const lines = customerLoyaltyActionReport.actions
    .filter((action) => campaignActionTypes.has(action.actionType))
    .map<WhatsappCampaignAssistantLine>((action) => ({
      actionType: action.actionType,
      couponCode: action.couponCode,
      customerName: action.name,
      marginProtected: isMarginProtected(action, customerProfitabilityReport),
      phone: action.phone,
      priority: action.priority + (action.couponCode ? 5 : 0),
      reason: action.detail,
      suggestedProducts: action.suggestedProducts,
      title: action.title,
    }))
    .sort((first, second) => {
      if (first.marginProtected !== second.marginProtected) {
        return first.marginProtected ? -1 : 1;
      }

      return second.priority - first.priority || first.customerName.localeCompare(second.customerName);
    });

  return {
    generatedAt: now.toISOString(),
    lines,
    summary: {
      birthdayCount: lines.filter((line) => line.actionType === 'birthday').length,
      highValueCount: lines.filter((line) => line.actionType === 'vip').length,
      inactiveCount: lines.filter((line) => line.actionType === 'recovery').length,
      marginProtectedCount: lines.filter((line) => line.marginProtected).length,
      reorderCount: lines.filter((line) => line.actionType === 'reorder').length,
      totalCount: lines.length,
    },
  };
};
