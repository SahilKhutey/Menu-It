import { apiRequest } from '@/services/api-client';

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
    try {
      const res = await apiRequest<NotificationItemDTO[]>(`/notifications${query}`, {
        token: accessToken,
        headers: organizationId ? { 'X-Organization-ID': organizationId } : undefined,
      });
      return Array.isArray(res.data) ? res.data : [];
    } catch {
      return [];
    }
  },

  async markRead(accessToken: string, notificationId: string): Promise<boolean> {
    try {
      await apiRequest<unknown>(`/notifications/${notificationId}/read`, {
        method: 'PATCH',
        token: accessToken,
      });
      return true;
    } catch {
      return false;
    }
  },

  async markAllRead(accessToken: string, organizationId?: string | null): Promise<boolean> {
    try {
      await apiRequest<unknown>('/notifications/mark-all-read', {
        method: 'POST',
        token: accessToken,
        headers: organizationId ? { 'X-Organization-ID': organizationId } : undefined,
      });
      return true;
    } catch {
      return false;
    }
  },
};
