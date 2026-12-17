import { apiRequest } from './api-client';

export interface AdminUserIdentity {
  id: string;
  email: string;
  display_name: string;
}

export interface PlatformTenantSummary {
  id: string;
  name: string;
  slug: string;
  status: string;
  created_at: string;
}

export interface PlatformRestaurantSummary {
  id: string;
  organization_id: string;
  name: string;
  slug: string;
  cuisine_type?: string | null;
  timezone: string;
  status: string;
  created_at: string;
}

export interface PlatformBranchSummary {
  id: string;
  organization_id: string;
  restaurant_id: string;
  name: string;
  slug: string;
  city?: string | null;
  country_code: string;
  timezone: string;
  status: string;
  created_at: string;
}

export interface PlatformHealthReport {
  status: string;
  application: string;
  version: string;
  components: {
    database: string;
    storage: string;
    notifications: string;
    redis: string;
    jobs: string;
  };
}

export interface PlatformUserSummary {
  id: string;
  email: string;
  display_name: string;
  status: string;
  email_verified: boolean;
  created_at: string;
}

export interface PlatformIncidentSummary {
  id: string;
  title: string;
  severity: string;
  status: string;
  summary?: string | null;
  created_at: string;
}

export interface PlatformInvoiceSummary {
  id: string;
  organization_id: string;
  invoice_number: string;
  amount_minor: number;
  currency_code: string;
  status: string;
  issued_at: string;
}

export interface ComplianceRequestSummary {
  id: string;
  organization_id?: string | null;
  subject_user_id?: string | null;
  request_type: string;
  status: string;
  reason?: string | null;
  created_at: string;
}

export interface PlatformAuditEventSummary {
  id: string;
  event_type: string;
  outcome: string;
  resource_type: string;
  action: string;
  occurred_at: string;
}

export const platformAdminApi = {
  async login(email: string, password: string) {
    return apiRequest<{ access_token: string; user: AdminUserIdentity }>('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    });
  },

  async refresh() {
    return apiRequest<{ access_token: string }>('/auth/refresh', {
      method: 'POST',
    });
  },

  async logout(token: string) {
    return apiRequest<{ message: string }>('/auth/logout', {
      method: 'POST',
      token,
    });
  },

  async getPlatformHealth(): Promise<PlatformHealthReport> {
    const base =
      process.env.NEXT_PUBLIC_API_BASE_URL ??
      (typeof window !== 'undefined' && window.location.hostname === '127.0.0.1'
        ? 'http://127.0.0.1:8000/api/v1'
        : 'http://localhost:8000/api/v1');
    const resp = await fetch(`${base}/health/platform`, { cache: 'no-store' });
    if (!resp.ok) throw new Error(`Health check failed (HTTP ${resp.status})`);
    return (await resp.json()) as PlatformHealthReport;
  },

  async getOverview(token: string): Promise<Record<string, number>> {
    const res = await apiRequest<Record<string, number>>('/platform-admin/overview', { token });
    return res.data ?? {};
  },

  async listTenants(token: string, q?: string): Promise<PlatformTenantSummary[]> {
    const qs = q ? `?q=${encodeURIComponent(q)}` : '';
    const res = await apiRequest<PlatformTenantSummary[]>(`/platform-admin/tenants${qs}`, {
      token,
    });
    return res.data ?? [];
  },

  async listRestaurants(token: string, q?: string): Promise<PlatformRestaurantSummary[]> {
    const qs = q ? `?q=${encodeURIComponent(q)}` : '';
    const res = await apiRequest<PlatformRestaurantSummary[]>(`/platform-admin/restaurants${qs}`, {
      token,
    });
    return res.data ?? [];
  },

  async listBranches(token: string, q?: string): Promise<PlatformBranchSummary[]> {
    const qs = q ? `?q=${encodeURIComponent(q)}` : '';
    const res = await apiRequest<PlatformBranchSummary[]>(`/platform-admin/branches${qs}`, {
      token,
    });
    return res.data ?? [];
  },

  async suspendTenant(token: string, tenantId: string, reason: string) {
    return apiRequest<{ id: string; status: string }>(
      `/platform-admin/tenants/${tenantId}/suspend`,
      {
        method: 'POST',
        token,
        body: JSON.stringify({ reason }),
      },
    );
  },

  async reactivateTenant(token: string, tenantId: string, reason: string) {
    return apiRequest<{ id: string; status: string }>(
      `/platform-admin/tenants/${tenantId}/reactivate`,
      {
        method: 'POST',
        token,
        body: JSON.stringify({ reason }),
      },
    );
  },

  async verifyOrganization(token: string, orgId: string, status: 'VERIFIED' | 'REJECTED') {
    return apiRequest<{ organization_id: string; verification_status: string }>(
      `/platform-admin/organizations/${orgId}/verify`,
      {
        method: 'POST',
        token,
        body: JSON.stringify({ status }),
      },
    );
  },

  async listUsers(token: string, q?: string): Promise<PlatformUserSummary[]> {
    const qs = q ? `?q=${encodeURIComponent(q)}` : '';
    const res = await apiRequest<PlatformUserSummary[]>(`/platform-admin/users${qs}`, { token });
    return res.data ?? [];
  },

  async suspendUser(token: string, userId: string) {
    return apiRequest<{ id: string; status: string }>(`/platform-admin/users/${userId}/suspend`, {
      method: 'POST',
      token,
    });
  },

  async reactivateUser(token: string, userId: string) {
    return apiRequest<{ id: string; status: string }>(
      `/platform-admin/users/${userId}/reactivate`,
      { method: 'POST', token },
    );
  },

  async listIncidents(token: string): Promise<PlatformIncidentSummary[]> {
    const res = await apiRequest<PlatformIncidentSummary[]>('/platform-admin/incidents', { token });
    return res.data ?? [];
  },

  async createIncident(
    token: string,
    payload: { title: string; severity: string; summary?: string },
  ) {
    return apiRequest<{ id: string; title: string; status: string }>('/platform-admin/incidents', {
      method: 'POST',
      token,
      body: JSON.stringify(payload),
    });
  },

  async updateIncident(token: string, incidentId: string, status: string) {
    return apiRequest<{ id: string; title: string; status: string }>(
      `/platform-admin/incidents/${incidentId}`,
      {
        method: 'PATCH',
        token,
        body: JSON.stringify({ status }),
      },
    );
  },

  async listInvoices(token: string): Promise<PlatformInvoiceSummary[]> {
    const res = await apiRequest<PlatformInvoiceSummary[]>('/platform-admin/invoices', { token });
    return res.data ?? [];
  },

  async markInvoicePaid(token: string, invoiceId: string) {
    return apiRequest<{ id: string; status: string }>(
      `/platform-admin/invoices/${invoiceId}/mark-paid`,
      { method: 'POST', token },
    );
  },

  async listComplianceRequests(token: string): Promise<ComplianceRequestSummary[]> {
    const res = await apiRequest<ComplianceRequestSummary[]>(
      '/platform-admin/compliance/data-requests',
      { token },
    );
    return res.data ?? [];
  },

  async processComplianceRequest(token: string, requestId: string) {
    return apiRequest<{ id: string; status: string }>(
      `/platform-admin/compliance/data-requests/${requestId}/process`,
      { method: 'POST', token },
    );
  },

  async listAuditEvents(token: string): Promise<PlatformAuditEventSummary[]> {
    const res = await apiRequest<PlatformAuditEventSummary[]>('/platform-admin/audit/events', {
      token,
    });
    return res.data ?? [];
  },
};
