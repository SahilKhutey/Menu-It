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
    return apiRequest<{ revoked: boolean }>('/auth/logout', {
      method: 'POST',
      token,
    });
  },

  async listTenants(token: string): Promise<PlatformTenantSummary[]> {
    const res = await apiRequest<PlatformTenantSummary[]>('/platform-admin/tenants', { token });
    return res.data ?? [];
  },

  async listRestaurants(token: string): Promise<PlatformRestaurantSummary[]> {
    const res = await apiRequest<PlatformRestaurantSummary[]>('/platform-admin/restaurants', {
      token,
    });
    return res.data ?? [];
  },

  async listBranches(token: string): Promise<PlatformBranchSummary[]> {
    const res = await apiRequest<PlatformBranchSummary[]>('/platform-admin/branches', { token });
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
};
