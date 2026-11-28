import { apiRequest } from '@/services/api-client';

export interface SecurityEventDTO {
  id: string;
  event_id: string;
  occurred_at: string;
  event_type: string;
  outcome: string;
  resource_type: string;
  action: string;
  source_ip: string | null;
  user_agent: string | null;
}

export const securityService = {
  listEvents(token: string, limit = 25) {
    return apiRequest<SecurityEventDTO[]>(`/security/events?limit=${limit}`, {
      method: 'GET',
      token,
    });
  },

  listLoginHistory(token: string, limit = 25) {
    return apiRequest<SecurityEventDTO[]>(`/security/login-history?limit=${limit}`, {
      method: 'GET',
      token,
    });
  },

  deactivateAccount(token: string) {
    return apiRequest<{ message: string }>('/security/account/deactivation', {
      method: 'POST',
      token,
    });
  },
};
