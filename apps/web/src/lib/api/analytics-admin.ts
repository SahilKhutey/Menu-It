import { apiBlobRequest, apiRequest } from '@/services/api-client';

const apiClient = {
  async get<T>(path: string): Promise<T> {
    const res = await apiRequest<T>(path, { method: 'GET' });
    return res.data as T;
  },
  async post<T>(path: string, body: unknown): Promise<T> {
    const res = await apiRequest<T>(path, { method: 'POST', body: JSON.stringify(body) });
    return res.data as T;
  },
  async del<T>(path: string): Promise<T> {
    const res = await apiRequest<T>(path, { method: 'DELETE' });
    return res.data as T;
  },
};

export interface AnalyticsOverviewDTO {
  total_orders: number;
  unique_customers: number;
  returning_customers: number;
  currencies: Record<
    string,
    {
      order_count: number;
      completed_orders: number;
      cancelled_orders: number;
      gross_order_value_minor: number;
      discount_minor: number;
      tax_minor: number;
      refunded_minor: number;
      net_sales_minor: number;
      aov_minor: number;
    }
  >;
  freshness_timestamp: string;
}

export interface ProductPerformanceDTO {
  product_id: string;
  product_name: string;
  units_sold: number;
  gross_minor: number;
  order_count: number;
}

export interface BranchComparisonDTO {
  branch_id: string;
  branch_name: string;
  order_count: number;
  completed_orders: number;
  gross_order_value_minor: number;
}

export interface WebhookEndpointDTO {
  id: string;
  name: string;
  target_url: string;
  status: string;
  signing_secret?: string;
}

export interface ExportJobDTO {
  id: string;
  report_type: string;
  format: string;
  status: string;
  row_count: number;
  expires_at?: string;
}

export const analyticsAdminApi = {
  getOverview: () => apiClient.get<AnalyticsOverviewDTO>('/restaurant/analytics/overview'),
  getProducts: () => apiClient.get<ProductPerformanceDTO[]>('/restaurant/analytics/products'),
  compareBranches: () =>
    apiClient.get<BranchComparisonDTO[]>('/restaurant/analytics/branches/compare'),
  listWebhooks: () => apiClient.get<WebhookEndpointDTO[]>('/restaurant/webhooks'),
  createWebhook: (payload: { name: string; target_url: string; events: string[] }) =>
    apiClient.post<WebhookEndpointDTO>('/restaurant/webhooks', payload),
  deleteWebhook: (endpointId: string) =>
    apiClient.del<{ deleted: boolean }>(`/restaurant/webhooks/${endpointId}`),
  testWebhook: (endpointId: string) =>
    apiClient.post<{
      id: string;
      status: string;
      response_status_code?: number | null;
      last_error?: string | null;
    }>(`/restaurant/webhooks/${endpointId}/test`, {}),
  listExports: () => apiClient.get<ExportJobDTO[]>('/restaurant/reports/exports'),
  createExport: (report_type = 'DAILY_SALES', format = 'CSV') =>
    apiClient.post<ExportJobDTO>('/restaurant/reports/exports', { report_type, format }),
  downloadExportBlob: (exportId: string) =>
    apiBlobRequest(`/restaurant/reports/exports/${exportId}/download`),

  // Platform Admin
  getPlatformOverview: () => apiClient.get<Record<string, number>>('/platform-admin/overview'),
  listPlatformTenants: () =>
    apiClient.get<Array<Record<string, unknown>>>('/platform-admin/tenants'),
  suspendTenant: (tenantId: string, reason: string) =>
    apiClient.post(`/platform-admin/tenants/${tenantId}/suspend`, { reason }),
  reactivateTenant: (tenantId: string, reason: string) =>
    apiClient.post(`/platform-admin/tenants/${tenantId}/reactivate`, { reason }),
  getPlatformSubscriptions: () =>
    apiClient.get<Record<string, unknown>>('/platform-admin/subscriptions'),
  listIncidents: () => apiClient.get<Array<Record<string, unknown>>>('/platform-admin/incidents'),
  listPlatformAudit: () =>
    apiClient.get<Array<Record<string, unknown>>>('/platform-admin/audit/events'),
};
