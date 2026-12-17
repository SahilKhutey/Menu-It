'use client';

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { platformAdminApi } from '@/services/platform-admin-api';

export type AdminAuthStatus = 'loading' | 'authenticated' | 'unauthenticated';

export interface AdminAuthContextValue {
  status: AdminAuthStatus;
  accessToken: string | null;
  login: (email: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
}

const AdminAuthContext = createContext<AdminAuthContextValue | null>(null);

export function AdminAuthProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<AdminAuthStatus>('loading');
  const [accessToken, setAccessToken] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    platformAdminApi
      .refresh()
      .then((res) => {
        if (!active) return;
        const tok = res.data?.access_token ?? null;
        setAccessToken(tok);
        setStatus(tok ? 'authenticated' : 'unauthenticated');
      })
      .catch(() => {
        if (!active) return;
        setAccessToken(null);
        setStatus('unauthenticated');
      });
    return () => {
      active = false;
    };
  }, []);

  const login = useCallback(async (email: string, password: string) => {
    const res = await platformAdminApi.login(email, password);
    const tok = res.data?.access_token ?? null;
    if (!tok) {
      throw new Error('Authentication did not return an access token.');
    }
    try {
      await platformAdminApi.getOverview(tok);
    } catch {
      await platformAdminApi.logout(tok).catch(() => {});
      setAccessToken(null);
      setStatus('unauthenticated');
      throw new Error('Platform administrator privileges are required to access this console.');
    }
    setAccessToken(tok);
    setStatus('authenticated');
  }, []);

  const logout = useCallback(async () => {
    try {
      if (accessToken) {
        await platformAdminApi.logout(accessToken);
      }
    } finally {
      setAccessToken(null);
      setStatus('unauthenticated');
    }
  }, [accessToken]);

  const value = useMemo<AdminAuthContextValue>(
    () => ({ status, accessToken, login, logout }),
    [status, accessToken, login, logout],
  );

  return <AdminAuthContext.Provider value={value}>{children}</AdminAuthContext.Provider>;
}

export function useOptionalAdminAuth(): AdminAuthContextValue | null {
  return useContext(AdminAuthContext);
}
