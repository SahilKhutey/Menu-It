import { apiRequest } from '@/services/api-client';

export interface ActiveOrganizationSummary {
  id: string;
  name: string;
  slug: string;
  role: string;
  currency_code: string;
  timezone: string;
  status?: string;
}

export interface ScopedRestaurantSummary {
  id: string;
  name: string;
  slug: string;
  status: string;
}

export interface ScopedBranchSummary {
  id: string;
  restaurant_id: string;
  name: string;
  slug: string;
  status: string;
  timezone: string;
}

export interface BusinessContextDTO {
  active_organization: ActiveOrganizationSummary | null;
  available_restaurants: ScopedRestaurantSummary[];
  available_branches: ScopedBranchSummary[];
  permissions_version: number;
}

export interface OrganizationProfileDTO {
  id: string;
  organization_id: string;
  legal_name: string | null;
  business_type: string | null;
  registration_number: string | null;
  tax_identifier: string | null;
  contact_email: string | null;
  contact_phone: string | null;
  website: string | null;
  address_line_1: string | null;
  address_line_2: string | null;
  city: string | null;
  state_region: string | null;
  postal_code: string | null;
  country_code: string;
  verification_status: 'unverified' | 'pending_review' | 'verified' | 'rejected';
}

export interface OrganizationActivityDTO {
  id: string;
  organization_id: string;
  actor_user_id: string | null;
  event_type: string;
  entity_type: string;
  entity_id: string | null;
  created_at: string;
}

export const businessContextService = {
  listMyOrganizations(token: string) {
    return apiRequest<ActiveOrganizationSummary[]>('/me/organizations', {
      method: 'GET',
      token,
    });
  },

  switchActiveOrganization(token: string, organizationId: string) {
    return apiRequest<BusinessContextDTO>('/me/active-organization', {
      method: 'POST',
      token,
      body: JSON.stringify({ organization_id: organizationId }),
    });
  },

  getBusinessContext(token: string, organizationId?: string) {
    return apiRequest<BusinessContextDTO>('/me/business-context', {
      method: 'GET',
      token,
      headers: organizationId ? { 'X-Organization-ID': organizationId } : undefined,
    });
  },

  getOrgProfile(token: string, organizationId: string) {
    return apiRequest<OrganizationProfileDTO>(`/organizations/${organizationId}/profile`, {
      method: 'GET',
      token,
      headers: { 'X-Organization-ID': organizationId },
    });
  },

  updateOrgProfile(
    token: string,
    organizationId: string,
    payload: Partial<
      Omit<OrganizationProfileDTO, 'id' | 'organization_id' | 'verification_status'>
    >,
  ) {
    return apiRequest<OrganizationProfileDTO>(`/organizations/${organizationId}/profile`, {
      method: 'PATCH',
      token,
      headers: { 'X-Organization-ID': organizationId },
      body: JSON.stringify(payload),
    });
  },

  submitOrgVerification(token: string, organizationId: string) {
    return apiRequest<OrganizationProfileDTO>(
      `/organizations/${organizationId}/profile/submit-verification`,
      {
        method: 'POST',
        token,
        headers: { 'X-Organization-ID': organizationId },
      },
    );
  },

  listOrgActivity(token: string, organizationId: string, limit = 25) {
    return apiRequest<OrganizationActivityDTO[]>(
      `/organizations/${organizationId}/activity?limit=${limit}`,
      {
        method: 'GET',
        token,
        headers: { 'X-Organization-ID': organizationId },
      },
    );
  },
};
