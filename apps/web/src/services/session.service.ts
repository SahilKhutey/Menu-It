import { apiRequest } from '@/services/api-client';

export interface UserSessionDTO {
  id: string;
  ip_address: string | null;
  user_agent: string | null;
  last_activity_at: string;
  expires_at: string;
}

export const sessionService = {
  listSessions(token: string) {
    return apiRequest<UserSessionDTO[]>('/sessions', {
      method: 'GET',
      token,
    });
  },

  getCurrentSession(token: string) {
    return apiRequest<UserSessionDTO>('/sessions/current', {
      method: 'GET',
      token,
    });
  },

  revokeSession(token: string, sessionId: string) {
    return apiRequest<{ message: string }>(`/sessions/${sessionId}`, {
      method: 'DELETE',
      token,
    });
  },

  revokeOtherSessions(token: string) {
    return apiRequest<{ revoked_sessions: number }>('/sessions/revoke-all', {
      method: 'POST',
      token,
    });
  },
};
