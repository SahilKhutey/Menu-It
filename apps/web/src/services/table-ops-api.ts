import { apiConfig } from '@/config/api.config';

export type TableOperationalStatus =
  'AVAILABLE' | 'OCCUPIED' | 'RESERVED' | 'HELD' | 'CLEANING' | 'OUT_OF_SERVICE';

export interface FloorDTO {
  id: string;
  branch_id: string;
  name: string;
  description?: string | null;
  floor_number: number;
  layout_width: number;
  layout_height: number;
  is_active?: boolean;
  version: number;
}

export interface SectionDTO {
  id: string;
  floor_id: string;
  name: string;
  color?: string | null;
  sort_order: number;
}

export interface DiningTableDTO {
  id: string;
  branch_id?: string;
  floor_id: string;
  section_id: string | null;
  table_code: string;
  display_name: string;
  capacity_min: number;
  capacity_max: number;
  shape: string;
  position_x: number;
  position_y: number;
  width: number;
  height: number;
  rotation: number;
  operational_status: TableOperationalStatus;
  is_active: boolean;
  version: number;
  qr_public_url?: string | null;
}

export interface ReservationDTO {
  id: string;
  branch_id: string;
  reservation_reference: string;
  guest_name: string;
  party_size: number;
  reservation_at: string;
  estimated_duration_minutes: number;
  status: string;
  source: string;
  guest_notes?: string | null;
}

export interface DiningSessionDTO {
  id: string;
  branch_id?: string;
  session_reference: string;
  reservation_id?: string | null;
  party_size: number;
  guest_name?: string | null;
  session_status: string;
  opened_at: string;
}

export interface LiveOperationsSnapshotDTO {
  branch_id: string;
  generated_at: string;
  status_counts: Record<string, number>;
  floors: FloorDTO[];
  tables: DiningTableDTO[];
  active_sessions: DiningSessionDTO[];
  upcoming_reservations_count: number;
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
    throw new Error(json?.detail || json?.error?.message || 'Table operations request failed');
  }
  return json as { data: T };
}

export const tableOpsApi = {
  getLiveSnapshot(accessToken: string, organizationId: string, branchId: string) {
    return requestJson<LiveOperationsSnapshotDTO>(
      `/table-operations/branches/${branchId}/live`,
      accessToken,
      organizationId,
    );
  },

  listFloors(accessToken: string, organizationId: string, branchId: string) {
    return requestJson<FloorDTO[]>(
      `/table-operations/branches/${branchId}/floors`,
      accessToken,
      organizationId,
    );
  },

  createFloor(
    accessToken: string,
    organizationId: string,
    branchId: string,
    payload: { name: string; floor_number: number; layout_width?: number; layout_height?: number },
  ) {
    return requestJson<FloorDTO>(
      `/table-operations/branches/${branchId}/floors`,
      accessToken,
      organizationId,
      { method: 'POST', body: JSON.stringify(payload) },
    );
  },

  updateFloor(
    accessToken: string,
    organizationId: string,
    floorId: string,
    payload: {
      name?: string;
      description?: string | null;
      layout_width?: number;
      layout_height?: number;
      is_active?: boolean;
      expected_version?: number;
    },
  ) {
    return requestJson<FloorDTO>(
      `/table-operations/floors/${floorId}`,
      accessToken,
      organizationId,
      { method: 'PATCH', body: JSON.stringify(payload) },
    );
  },

  listSections(accessToken: string, organizationId: string, floorId: string) {
    return requestJson<SectionDTO[]>(
      `/table-operations/floors/${floorId}/sections`,
      accessToken,
      organizationId,
    );
  },

  createSection(
    accessToken: string,
    organizationId: string,
    floorId: string,
    payload: { name: string; color?: string },
  ) {
    return requestJson<SectionDTO>(
      `/table-operations/floors/${floorId}/sections`,
      accessToken,
      organizationId,
      { method: 'POST', body: JSON.stringify(payload) },
    );
  },

  createTable(
    accessToken: string,
    organizationId: string,
    branchId: string,
    payload: {
      floor_id: string;
      section_id?: string | null;
      table_code: string;
      display_name: string;
      capacity_min: number;
      capacity_max: number;
      shape?: string;
      position_x?: number;
      position_y?: number;
    },
  ) {
    return requestJson<DiningTableDTO>(
      `/table-operations/branches/${branchId}/tables`,
      accessToken,
      organizationId,
      { method: 'POST', body: JSON.stringify(payload) },
    );
  },

  updateTable(
    accessToken: string,
    organizationId: string,
    tableId: string,
    payload: Partial<DiningTableDTO> & { expected_version?: number },
  ) {
    return requestJson<DiningTableDTO>(
      `/table-operations/tables/${tableId}`,
      accessToken,
      organizationId,
      { method: 'PATCH', body: JSON.stringify(payload) },
    );
  },

  changeTableStatus(
    accessToken: string,
    organizationId: string,
    tableId: string,
    newStatus: TableOperationalStatus,
    expectedVersion: number,
    reason?: string,
  ) {
    return requestJson<DiningTableDTO>(
      `/table-operations/tables/${tableId}/status`,
      accessToken,
      organizationId,
      {
        method: 'POST',
        body: JSON.stringify({
          new_status: newStatus,
          expected_version: expectedVersion,
          reason: reason ?? null,
        }),
      },
    );
  },

  assignTableQr(accessToken: string, organizationId: string, tableId: string) {
    return requestJson<{ public_url: string; public_table_token: string }>(
      `/table-operations/tables/${tableId}/qr`,
      accessToken,
      organizationId,
      { method: 'POST' },
    );
  },

  openWalkInSession(
    accessToken: string,
    organizationId: string,
    branchId: string,
    payload: { table_ids: string[]; party_size: number; guest_name?: string },
  ) {
    return requestJson<DiningSessionDTO>(
      `/table-operations/branches/${branchId}/sessions`,
      accessToken,
      organizationId,
      { method: 'POST', body: JSON.stringify(payload) },
    );
  },

  completeSession(accessToken: string, organizationId: string, sessionId: string) {
    return requestJson<DiningSessionDTO>(
      `/table-operations/sessions/${sessionId}/complete`,
      accessToken,
      organizationId,
      { method: 'POST' },
    );
  },

  transferSession(
    accessToken: string,
    organizationId: string,
    sessionId: string,
    destinationTableIds: string[],
    reason?: string,
  ) {
    return requestJson<unknown>(
      `/table-operations/sessions/${sessionId}/transfer`,
      accessToken,
      organizationId,
      {
        method: 'POST',
        body: JSON.stringify({
          destination_table_ids: destinationTableIds,
          reason: reason ?? null,
        }),
      },
    );
  },

  listReservations(accessToken: string, organizationId: string, branchId: string) {
    return requestJson<ReservationDTO[]>(
      `/table-operations/branches/${branchId}/reservations`,
      accessToken,
      organizationId,
    );
  },

  createReservation(
    accessToken: string,
    organizationId: string,
    branchId: string,
    payload: {
      guest_name: string;
      party_size: number;
      reservation_at: string;
      estimated_duration_minutes?: number;
      guest_phone?: string;
    },
  ) {
    return requestJson<ReservationDTO>(
      `/table-operations/branches/${branchId}/reservations`,
      accessToken,
      organizationId,
      { method: 'POST', body: JSON.stringify(payload) },
    );
  },

  confirmReservation(accessToken: string, organizationId: string, reservationId: string) {
    return requestJson<ReservationDTO>(
      `/table-operations/reservations/${reservationId}/confirm`,
      accessToken,
      organizationId,
      { method: 'POST' },
    );
  },

  checkInReservation(accessToken: string, organizationId: string, reservationId: string) {
    return requestJson<ReservationDTO>(
      `/table-operations/reservations/${reservationId}/check-in`,
      accessToken,
      organizationId,
      { method: 'POST' },
    );
  },

  seatReservation(
    accessToken: string,
    organizationId: string,
    reservationId: string,
    tableIds: string[],
  ) {
    return requestJson<DiningSessionDTO>(
      `/table-operations/reservations/${reservationId}/seat`,
      accessToken,
      organizationId,
      { method: 'POST', body: JSON.stringify({ table_ids: tableIds }) },
    );
  },

  cancelReservation(accessToken: string, organizationId: string, reservationId: string) {
    return requestJson<ReservationDTO>(
      `/table-operations/reservations/${reservationId}/cancel`,
      accessToken,
      organizationId,
      { method: 'POST' },
    );
  },

  markReservationNoShow(accessToken: string, organizationId: string, reservationId: string) {
    return requestJson<ReservationDTO>(
      `/table-operations/reservations/${reservationId}/no-show`,
      accessToken,
      organizationId,
      { method: 'POST' },
    );
  },
};
