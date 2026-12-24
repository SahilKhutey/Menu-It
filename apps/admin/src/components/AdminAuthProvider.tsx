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
import { APIClientError, registerUnauthorizedRefreshHandler } from '@/services/api-client';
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
  const refreshInFlightRef = useRef<Promise<string | null> | null>(null);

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

  useEffect(() => {
    registerUnauthorizedRefreshHandler(async () => {
      if (refreshInFlightRef.current) return refreshInFlightRef.current;
      const promise = platformAdminApi
        .refresh()
        .then((res) => {
          const tok = res.data?.access_token ?? null;
          setAccessToken(tok);
          setStatus(tok ? 'authenticated' : 'unauthenticated');
          return tok;
        })
        .catch(() => {
          setAccessToken(null);
          setStatus('unauthenticated');
          return null;
        })
        .finally(() => {
          refreshInFlightRef.current = null;
        });
      refreshInFlightRef.current = promise;
      return promise;
    });
    return () => {
      registerUnauthorizedRefreshHandler(null);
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
    } catch (err) {
      await platformAdminApi.logout(tok).catch(() => {});
      setAccessToken(null);
      setStatus('unauthenticated');
      if (err instanceof APIClientError && err.status === 403) {
        throw new Error('Platform administrator privileges are required to access this console.');
      }
      throw err instanceof Error ? err : new Error('Unable to verify administrator session.');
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
