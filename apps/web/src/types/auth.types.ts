export type UserStatus = 'pending_verification' | 'active' | 'locked' | 'suspended' | 'deactivated';

export interface UserIdentity {
  id: string;
  email: string;
  display_name: string;
  email_verified: boolean;
  status: UserStatus;
  created_at: string;
  updated_at: string;
}

export interface AuthenticationData {
  access_token: string;
  token_type: string;
  expires_in: number;
  user: UserIdentity;
}

export interface TokenData {
  access_token: string;
  token_type: string;
  expires_in: number;
}

export interface RegisterPayload {
  email: string;
  display_name: string;
  password: string;
}

export interface LoginPayload {
  email: string;
  password: string;
}
