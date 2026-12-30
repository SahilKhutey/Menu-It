import { apiBlobRequest, apiRequest, apiTextRequest } from './api-client';

export interface ReadinessCheckDTO {
  key: string;
  label: string;
  passed: boolean;
}

export interface PublishingOverviewDTO {
  restaurant_id: string;
  public_slug: string;
  public_url: string;
  short_url: string;
  publication_status: string;
  published_revision: number | null;
  published_at: string | null;
  total_menus: number;
  published_menus: number;
  active_qr_codes: number;
  active_custom_domains: number;
  readiness_checks: ReadinessCheckDTO[];
}

export interface QRCodeDTO {
  id: string;
  restaurant_id: string;
  branch_id: string | null;
  code: string;
  label: string;
  target_type: string;
  table_number: string | null;
  target_url: string;
  scan_count: number;
  is_active: boolean;
  created_at: string;
}

export interface CustomDomainDTO {
  id: string;
  restaurant_id: string;
  domain: string;
  verification_token: string;
  status: string;
  verified_at: string | null;
  last_checked_at: string | null;
  failure_reason: string | null;
  is_primary: boolean;
}

export interface AnalyticsSummaryDTO {
  days: number;
  totals: Record<string, number>;
  daily: Array<Record<string, number | string>>;
}

async function requestJson<T>(
  path: string,
  accessToken: string,
  organizationId: string,
  init?: RequestInit,
): Promise<{ data: T }> {
  const res = await apiRequest<T>(path, {
    ...init,
    token: accessToken,
    headers: {
      'X-Organization-ID': organizationId,
      ...(init?.headers as Record<string, string> | undefined),
    },
  });
  return { data: res.data as T };
}

export const publishingApi = {
  getOverview(accessToken: string, organizationId: string, restaurantId: string) {
    return requestJson<PublishingOverviewDTO>(
      `/restaurants/${restaurantId}/publishing/overview`,
      accessToken,
      organizationId,
    );
  },

  publishRestaurant(
    accessToken: string,
    organizationId: string,
    restaurantId: string,
    publicSlug?: string,
  ) {
    return requestJson<unknown>(
      `/restaurants/${restaurantId}/publish`,
      accessToken,
      organizationId,
      {
        method: 'POST',
        body: JSON.stringify({ public_slug: publicSlug || null }),
      },
    );
  },

  unpublishRestaurant(accessToken: string, organizationId: string, restaurantId: string) {
    return requestJson<unknown>(
      `/restaurants/${restaurantId}/unpublish`,
      accessToken,
      organizationId,
      { method: 'POST' },
    );
  },

  listQrCodes(accessToken: string, organizationId: string, restaurantId: string) {
    return requestJson<QRCodeDTO[]>(
      `/restaurants/${restaurantId}/qr-codes`,
      accessToken,
      organizationId,
    );
  },

  createQrCode(
    accessToken: string,
    organizationId: string,
    restaurantId: string,
    payload: {
      label: string;
      target_type: string;
      branch_id?: string | null;
      table_number?: string | null;
    },
  ) {
    return requestJson<QRCodeDTO>(
      `/restaurants/${restaurantId}/qr-codes`,
      accessToken,
      organizationId,
      {
        method: 'POST',
        body: JSON.stringify(payload),
      },
    );
  },

  bulkCreateQrCodes(
    accessToken: string,
    organizationId: string,
    restaurantId: string,
    payload: {
      mode: 'range' | 'floor_tables';
      branch_id?: string | null;
      prefix?: string;
      start_number?: number;
      end_number?: number;
      pad_width?: number;
    },
  ) {
    return requestJson<{ created: QRCodeDTO[]; skipped: string[] }>(
      `/restaurants/${restaurantId}/qr-codes/bulk`,
      accessToken,
      organizationId,
      {
        method: 'POST',
        body: JSON.stringify(payload),
      },
    );
  },

  toggleQrCode(
    accessToken: string,
    organizationId: string,
    restaurantId: string,
    qrId: string,
    isActive: boolean,
  ) {
    return requestJson<QRCodeDTO>(
      `/restaurants/${restaurantId}/qr-codes/${qrId}`,
      accessToken,
      organizationId,
      {
        method: 'PATCH',
        body: JSON.stringify({ is_active: isActive }),
      },
    );
  },

  deleteQrCode(accessToken: string, organizationId: string, restaurantId: string, qrId: string) {
    return requestJson<{ deleted: boolean }>(
      `/restaurants/${restaurantId}/qr-codes/${qrId}`,
      accessToken,
      organizationId,
      { method: 'DELETE' },
    );
  },

  fetchQrSvg(accessToken: string, organizationId: string, restaurantId: string, qrId: string) {
    return apiTextRequest(`/restaurants/${restaurantId}/qr-codes/${qrId}/svg`, {
      token: accessToken,
      headers: { 'X-Organization-ID': organizationId },
    });
  },

  fetchQrPng(accessToken: string, organizationId: string, restaurantId: string, qrId: string) {
    return apiBlobRequest(`/restaurants/${restaurantId}/qr-codes/${qrId}/png`, {
      token: accessToken,
      headers: { 'X-Organization-ID': organizationId },
    });
  },

  listCustomDomains(accessToken: string, organizationId: string, restaurantId: string) {
    return requestJson<CustomDomainDTO[]>(
      `/restaurants/${restaurantId}/custom-domains`,
      accessToken,
      organizationId,
    );
  },

  registerCustomDomain(
    accessToken: string,
    organizationId: string,
    restaurantId: string,
    domain: string,
  ) {
    return requestJson<CustomDomainDTO>(
      `/restaurants/${restaurantId}/custom-domains`,
      accessToken,
      organizationId,
      {
        method: 'POST',
        body: JSON.stringify({ domain, is_primary: true }),
      },
    );
  },

  verifyCustomDomain(
    accessToken: string,
    organizationId: string,
    restaurantId: string,
    domainId: string,
  ) {
    return requestJson<CustomDomainDTO>(
      `/restaurants/${restaurantId}/custom-domains/${domainId}/verify`,
      accessToken,
      organizationId,
      {
        method: 'POST',
      },
    );
  },

  deleteCustomDomain(
    accessToken: string,
    organizationId: string,
    restaurantId: string,
    domainId: string,
  ) {
    return requestJson<{ deleted: boolean }>(
      `/restaurants/${restaurantId}/custom-domains/${domainId}`,
      accessToken,
      organizationId,
      { method: 'DELETE' },
    );
  },

  getAnalyticsSummary(
    accessToken: string,
    organizationId: string,
    restaurantId: string,
    days = 30,
  ) {
    return requestJson<AnalyticsSummaryDTO>(
      `/restaurants/${restaurantId}/analytics/summary?days=${days}`,
      accessToken,
      organizationId,
    );
  },
};
