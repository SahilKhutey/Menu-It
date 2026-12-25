import { apiConfig } from '@/config/api.config';

export interface FinanceSummaryDTO {
  total_collected_minor: number;
  cash_collected_minor: number;
  online_collected_minor: number;
  refunded_minor: number;
  net_collected_minor: number;
  currency_code: string;
}

export interface PaymentIntentDTO {
  id: string;
  order_id: string;
  provider: string;
  method_category: string;
  amount_minor: number;
  captured_amount_minor: number;
  currency_code: string;
  status: string;
  created_at: string;
}

export interface RefundDTO {
  id: string;
  payment_intent_id: string;
  amount_minor: number;
  currency_code: string;
  reason: string;
  status: string;
  created_at: string;
}

export interface InvoiceDTO {
  id: string;
  invoice_number: string;
  order_id: string;
  customer_name_snapshot: string;
  grand_total_minor: number;
  currency_code: string;
  status: string;
  issued_at: string;
}

export interface SubscriptionPlanDTO {
  id: string;
  plan_code: string;
  name: string;
  description: string | null;
  billing_interval: string;
  price_minor: number;
  currency_code: string;
  trial_days: number;
  entitlements: Record<string, number>;
}

export interface SubscriptionDTO {
  id: string;
  plan_id: string;
  status: string;
  current_period_start: string;
  current_period_end: string;
  cancel_at_period_end: boolean;
}

export interface SubscriptionInvoiceDTO {
  id: string;
  invoice_number: string;
  amount_minor: number;
  currency_code: string;
  status: string;
  issued_at: string;
}

async function requestJson<T>(
  path: string,
  accessToken?: string,
  organizationId?: string,
  init?: RequestInit,
): Promise<{ data: T }> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  if (accessToken) headers.Authorization = `Bearer ${accessToken}`;
  if (organizationId) headers['X-Organization-Id'] = organizationId;

  const res = await fetch(`${apiConfig.baseUrl}${path}`, {
    ...init,
    headers: { ...headers, ...(init?.headers ?? {}) },
  });
  const json = await res.json();
  if (!res.ok) {
    throw new Error(json?.detail || json?.error?.message || 'Finance request failed');
  }
  return json as { data: T };
}

export const paymentsApi = {
  getFinanceSummary(accessToken: string, organizationId: string) {
    return requestJson<FinanceSummaryDTO>(
      '/restaurant/finance/summary',
      accessToken,
      organizationId,
    );
  },

  listPayments(accessToken: string, organizationId: string) {
    return requestJson<PaymentIntentDTO[]>(
      '/restaurant/finance/payments',
      accessToken,
      organizationId,
    );
  },

  listRefunds(accessToken: string, organizationId: string) {
    return requestJson<RefundDTO[]>('/restaurant/refunds', accessToken, organizationId);
  },

  requestRefund(
    accessToken: string,
    organizationId: string,
    paymentId: string,
    amountMinor: number,
    reason: string,
  ) {
    return requestJson<unknown>(
      `/restaurant/payments/${paymentId}/refunds`,
      accessToken,
      organizationId,
      {
        method: 'POST',
        body: JSON.stringify({ amount_minor: amountMinor, reason }),
      },
    );
  },

  approveRefund(accessToken: string, organizationId: string, refundId: string) {
    return requestJson<unknown>(
      `/restaurant/refunds/${refundId}/approve`,
      accessToken,
      organizationId,
      { method: 'POST' },
    );
  },

  listInvoices(accessToken: string, organizationId: string) {
    return requestJson<InvoiceDTO[]>('/restaurant/invoices', accessToken, organizationId);
  },

  listPlans() {
    return requestJson<SubscriptionPlanDTO[]>('/billing/plans');
  },

  getSubscription(accessToken: string, organizationId: string) {
    return requestJson<SubscriptionDTO | null>(
      '/billing/subscription',
      accessToken,
      organizationId,
    );
  },

  subscribe(accessToken: string, organizationId: string, planCode: string) {
    return requestJson<SubscriptionDTO>('/billing/subscription', accessToken, organizationId, {
      method: 'POST',
      body: JSON.stringify({ plan_code: planCode }),
    });
  },

  cancelSubscription(accessToken: string, organizationId: string) {
    return requestJson<SubscriptionDTO>(
      '/billing/subscription/cancel',
      accessToken,
      organizationId,
      { method: 'POST' },
    );
  },

  listSubscriptionInvoices(accessToken: string, organizationId: string) {
    return requestJson<SubscriptionInvoiceDTO[]>('/billing/invoices', accessToken, organizationId);
  },

  confirmSubscriptionInvoicePayment(
    accessToken: string,
    organizationId: string,
    invoiceId: string,
  ) {
    return requestJson<{ id: string; invoice_number: string; status: string }>(
      `/billing/invoices/${invoiceId}/confirm-payment`,
      accessToken,
      organizationId,
      { method: 'POST' },
    );
  },
};
