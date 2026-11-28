'use client';

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { authService } from '@/services/auth.service';
import type { LoginPayload, RegisterPayload, UserIdentity } from '@/types/auth.types';

export type AuthStatus = 'loading' | 'authenticated' | 'unauthenticated';

export interface AuthContextValue {
  status: AuthStatus;
  user: UserIdentity | null;
  accessToken: string | null;
  login: (payload: LoginPayload) => Promise<UserIdentity>;
  register: (payload: RegisterPayload) => Promise<UserIdentity>;
  logout: () => Promise<void>;
  refreshSession: () => Promise<string | null>;
  setUser: (user: UserIdentity | null) => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<AuthStatus>('loading');
  const [user, setUser] = useState<UserIdentity | null>(null);
  const [accessToken, setAccessToken] = useState<string | null>(null);
  const refreshInFlightRef = useRef<Promise<string | null> | null>(null);

  const refreshSession = useCallback(async (): Promise<string | null> => {
    if (refreshInFlightRef.current) {
      return refreshInFlightRef.current;
    }

    const promise = (async () => {
      try {
        const res = await authService.refresh();
        const nextToken = res.data?.access_token ?? null;
        if (!nextToken) {
          setAccessToken(null);
          setUser(null);
          setStatus('unauthenticated');
          return null;
        }
        setAccessToken(nextToken);
        const meRes = await authService.me(nextToken);
        setUser(meRes.data ?? null);
        setStatus(meRes.data ? 'authenticated' : 'unauthenticated');
        return nextToken;
      } catch {
        setAccessToken(null);
        setUser(null);
        setStatus('unauthenticated');
        return null;
      } finally {
        refreshInFlightRef.current = null;
      }
    })();

    refreshInFlightRef.current = promise;
    return promise;
  }, []);

  useEffect(() => {
    void refreshSession();
  }, [refreshSession]);

  const login = useCallback(async (payload: LoginPayload) => {
    const res = await authService.login(payload);
    if (!res.data) {
      throw new Error('Authentication response missing user data.');
    }
    setAccessToken(res.data.access_token);
    setUser(res.data.user);
    setStatus('authenticated');
    return res.data.user;
  }, []);

  const register = useCallback(async (payload: RegisterPayload) => {
    const res = await authService.register(payload);
    if (!res.data) {
      throw new Error('Registration response missing user data.');
    }
    return res.data;
  }, []);

  const logout = useCallback(async () => {
    try {
      if (accessToken) {
        await authService.logout(accessToken);
      }
    } finally {
      setAccessToken(null);
      setUser(null);
      setStatus('unauthenticated');
    }
  }, [accessToken]);

  const value = useMemo<AuthContextValue>(
    () => ({
      status,
      user,
      accessToken,
      login,
      register,
      logout,
      refreshSession,
      setUser,
    }),
    [status, user, accessToken, login, register, logout, refreshSession],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuthContext(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuthContext must be used within an AuthProvider.');
  }
  return ctx;
}
