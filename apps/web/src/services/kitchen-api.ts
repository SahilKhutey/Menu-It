import { apiConfig } from '@/config/api.config';

export interface KitchenTicketItemDTO {
  id: string;
  product_name: string;
  modifiers: Array<{ type: string; name: string; quantity: number }>;
  special_instructions?: string | null;
  quantity: number;
  completed_quantity: number;
  status: string;
  station_id?: string | null;
  version: number;
}

export interface KitchenTicketDTO {
  id: string;
  order_id: string;
  ticket_number: string;
  fulfillment_type: 'DINE_IN' | 'TAKEAWAY' | 'DELIVERY';
  status: string;
  priority: 'low' | 'normal' | 'high' | 'urgent';
  queued_at: string;
  estimated_ready_at?: string | null;
  version: number;
  items: KitchenTicketItemDTO[];
}

export interface KitchenDashboardDTO {
  branch_id: string;
  counts: Record<string, number>;
  tickets: KitchenTicketDTO[];
}

export interface KitchenStationDTO {
  id: string;
  name: string;
  code: string;
  station_type: string;
  is_default: boolean;
}

export interface KitchenStationRouteDTO {
  id: string;
  station_id: string;
  product_id?: string | null;
  category_id?: string | null;
  default_prep_seconds: number;
}

async function requestJson<T>(
  path: string,
  accessToken: string,
  organizationId: string,
  init?: RequestInit,
): Promise<{ data: T }> {
  const res = await fetch(`${apiConfig.baseUrl}${path}`, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${accessToken}`,
      'X-Organization-Id': organizationId,
      ...(init?.headers ?? {}),
    },
  });
  const json = await res.json();
  if (!res.ok) {
    throw new Error(json?.detail || json?.error?.message || 'Kitchen request failed');
  }
  return json as { data: T };
}

export const kitchenApi = {
  getDashboard(accessToken: string, organizationId: string, branchId: string, stationId?: string) {
    const q = stationId ? `?station_id=${encodeURIComponent(stationId)}` : '';
    return requestJson<KitchenDashboardDTO>(
      `/kitchen/branches/${branchId}/dashboard${q}`,
      accessToken,
      organizationId,
    );
  },

  ticketAction(
    accessToken: string,
    organizationId: string,
    ticketId: string,
    action: 'acknowledge' | 'start' | 'hold' | 'resume' | 'block' | 'cancel',
    expectedVersion: number,
    reason?: string,
  ) {
    return requestJson<unknown>(
      `/kitchen/tickets/${ticketId}/${action}`,
      accessToken,
      organizationId,
      {
        method: 'POST',
        body: JSON.stringify({ expected_version: expectedVersion, reason: reason ?? null }),
      },
    );
  },

  setPriority(
    accessToken: string,
    organizationId: string,
    ticketId: string,
    priority: 'low' | 'normal' | 'high' | 'urgent',
  ) {
    return requestJson<unknown>(
      `/kitchen/tickets/${ticketId}/priority`,
      accessToken,
      organizationId,
      {
        method: 'POST',
        body: JSON.stringify({ priority }),
      },
    );
  },

  itemAction(
    accessToken: string,
    organizationId: string,
    itemId: string,
    action: 'start' | 'ready',
    expectedVersion: number,
  ) {
    return requestJson<unknown>(`/kitchen/items/${itemId}/${action}`, accessToken, organizationId, {
      method: 'POST',
      body: JSON.stringify({ expected_version: expectedVersion }),
    });
  },

  handoffOrder(
    accessToken: string,
    organizationId: string,
    orderId: string,
    channel: 'serve' | 'pickup' | 'dispatch',
  ) {
    return requestJson<unknown>(
      `/kitchen/orders/${orderId}/${channel}`,
      accessToken,
      organizationId,
      {
        method: 'POST',
        body: JSON.stringify({}),
      },
    );
  },

  listStations(accessToken: string, organizationId: string, branchId: string) {
    return requestJson<KitchenStationDTO[]>(
      `/kitchen/branches/${branchId}/stations`,
      accessToken,
      organizationId,
    );
  },

  createStation(
    accessToken: string,
    organizationId: string,
    branchId: string,
    payload: { name: string; code: string; station_type: string; is_default?: boolean },
  ) {
    return requestJson<KitchenStationDTO>(
      `/kitchen/branches/${branchId}/stations`,
      accessToken,
      organizationId,
      {
        method: 'POST',
        body: JSON.stringify(payload),
      },
    );
  },

  updateStation(
    accessToken: string,
    organizationId: string,
    stationId: string,
    payload: { name?: string; station_type?: string; is_default?: boolean },
  ) {
    return requestJson<KitchenStationDTO>(
      `/kitchen/stations/${stationId}`,
      accessToken,
      organizationId,
      {
        method: 'PATCH',
        body: JSON.stringify(payload),
      },
    );
  },

  deleteStation(accessToken: string, organizationId: string, stationId: string) {
    return requestJson<{ deleted: boolean; id: string }>(
      `/kitchen/stations/${stationId}`,
      accessToken,
      organizationId,
      { method: 'DELETE' },
    );
  },

  listStationRoutes(accessToken: string, organizationId: string, stationId: string) {
    return requestJson<KitchenStationRouteDTO[]>(
      `/kitchen/stations/${stationId}/routes`,
      accessToken,
      organizationId,
    );
  },

  addStationRoute(
    accessToken: string,
    organizationId: string,
    stationId: string,
    payload: { product_id?: string; category_id?: string; default_prep_seconds?: number },
  ) {
    return requestJson<{ id: string; station_id: string }>(
      `/kitchen/stations/${stationId}/routes`,
      accessToken,
      organizationId,
      { method: 'POST', body: JSON.stringify(payload) },
    );
  },

  deleteStationRoute(
    accessToken: string,
    organizationId: string,
    stationId: string,
    routeId: string,
  ) {
    return requestJson<{ deleted: boolean; id: string }>(
      `/kitchen/stations/${stationId}/routes/${routeId}`,
      accessToken,
      organizationId,
      { method: 'DELETE' },
    );
  },
};
