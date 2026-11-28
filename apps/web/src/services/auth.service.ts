import { apiRequest } from '@/services/api-client';
import type {
  AuthenticationData,
  LoginPayload,
  RegisterPayload,
  TokenData,
  UserIdentity,
} from '@/types/auth.types';

export const authService = {
  register(payload: RegisterPayload) {
    return apiRequest<UserIdentity>('/auth/register', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  login(payload: LoginPayload) {
    return apiRequest<AuthenticationData>('/auth/login', {
      method: 'POST',
      credentials: 'include',
      body: JSON.stringify(payload),
    });
  },

  refresh() {
    return apiRequest<TokenData>('/auth/refresh', {
      method: 'POST',
      credentials: 'include',
    });
  },

  logout(token: string) {
    return apiRequest<{ message: string }>('/auth/logout', {
      method: 'POST',
      credentials: 'include',
      token,
    });
  },

  logoutAll(token: string) {
    return apiRequest<{ revoked_sessions: number }>('/auth/logout-all', {
      method: 'POST',
      credentials: 'include',
      token,
    });
  },

  me(token: string) {
    return apiRequest<UserIdentity>('/identity/me', {
      method: 'GET',
      token,
    });
  },

  verifyEmail(token: string) {
    return apiRequest<UserIdentity>('/auth/email/verify', {
      method: 'POST',
      body: JSON.stringify({ token }),
    });
  },

  resendVerification(email: string) {
    return apiRequest<{ message: string }>('/auth/email/resend', {
      method: 'POST',
      body: JSON.stringify({ email }),
    });
  },

  forgotPassword(email: string) {
    return apiRequest<{ message: string }>('/auth/password/forgot', {
      method: 'POST',
      body: JSON.stringify({ email }),
    });
  },

  resetPassword(token: string, newPassword: string) {
    return apiRequest<{ message: string }>('/auth/password/reset', {
      method: 'POST',
      body: JSON.stringify({ token, new_password: newPassword }),
    });
  },

  changePassword(token: string, currentPassword: string, newPassword: string) {
    return apiRequest<{ message: string }>('/auth/password/change', {
      method: 'POST',
      token,
      body: JSON.stringify({
        current_password: currentPassword,
        new_password: newPassword,
      }),
    });
  },
};
