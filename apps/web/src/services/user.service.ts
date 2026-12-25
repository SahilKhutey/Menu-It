import { apiRequest } from '@/services/api-client';
import type { UserStatus } from '@/types/auth.types';

export interface ExtendedUserProfile {
  user_id: string;
  email: string;
  display_name: string;
  email_verified: boolean;
  status: UserStatus;
  first_name: string | null;
  last_name: string | null;
  phone_number: string | null;
  avatar_url: string | null;
  timezone: string;
  locale: string;
  created_at: string;
  updated_at: string;
}

export interface UpdateExtendedProfilePayload {
  display_name?: string;
  first_name?: string;
  last_name?: string;
  phone_number?: string;
  avatar_url?: string;
  timezone?: string;
  locale?: string;
}

export const userService = {
  getProfile(token: string) {
    return apiRequest<ExtendedUserProfile>('/identity/me/profile', {
      method: 'GET',
      token,
    });
  },

  updateProfile(token: string, payload: UpdateExtendedProfilePayload) {
    return apiRequest<ExtendedUserProfile>('/identity/me/profile', {
      method: 'PATCH',
      token,
      body: JSON.stringify(payload),
    });
  },
};
