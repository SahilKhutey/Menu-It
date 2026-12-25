import { apiConfig } from '@/config/api.config';

export interface NotificationItemDTO {
  id: string;
  type: string;
  title: string;
  body: string;
  read_at: string | null;
  created_at: string;
}

export const notificationsApi = {
  async list(
    accessToken: string,
    organizationId?: string | null,
    unreadOnly = false,
  ): Promise<NotificationItemDTO[]> {
    const query = unreadOnly ? '?unread_only=true' : '';
    const res = await fetch(`${apiConfig.baseUrl}/notifications${query}`, {
      headers: {
        Authorization: `Bearer ${accessToken}`,
        ...(organizationId ? { 'X-Organization-ID': organizationId } : {}),
      },
    });
    if (!res.ok) return [];
    const json = (await res.json()) as { data?: NotificationItemDTO[] };
    return Array.isArray(json.data) ? json.data : [];
  },

  async markRead(accessToken: string, notificationId: string): Promise<boolean> {
    const res = await fetch(`${apiConfig.baseUrl}/notifications/${notificationId}/read`, {
      method: 'PATCH',
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
    });
    return res.ok;
  },

  async markAllRead(accessToken: string, organizationId?: string | null): Promise<boolean> {
    const res = await fetch(`${apiConfig.baseUrl}/notifications/mark-all-read`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        ...(organizationId ? { 'X-Organization-ID': organizationId } : {}),
      },
    });
    return res.ok;
  },
};
