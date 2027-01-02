'use client';

import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { apiConfig } from '@/config/api.config';
import { createRequestId } from '@/services/api-client';

export interface RuntimeCapabilities {
  application: string;
  version: string;
  environment: string;
  api_prefix: string;
  defaults: {
    locale: string;
    timezone: string;
    currency: string;
  };
  payments: {
    enabled: boolean;
    gateway_mode: 'disabled' | 'sandbox' | 'live' | string;
    online_payments_enabled: boolean;
    provider: string;
  };
  notifications: {
    email_enabled: boolean;
    email_provider: string;
  };
  storage: {
    backend: string;
    max_upload_bytes: number;
  };
  rate_limit_enabled: boolean;
  modules: string[];
}

export interface AppCapabilitiesContextValue {
  capabilities: RuntimeCapabilities | null;
  loaded: boolean;
  isModuleEnabled: (moduleName: string) => boolean;
}

const AppCapabilitiesContext = createContext<AppCapabilitiesContextValue>({
  capabilities: null,
  loaded: false,
  isModuleEnabled: () => true,
});

export function AppCapabilitiesProvider({ children }: { children: ReactNode }) {
  const [capabilities, setCapabilities] = useState<RuntimeCapabilities | null>(null);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    let active = true;
    const controller = new AbortController();

    fetch(`${apiConfig.baseUrl}/system/capabilities`, {
      method: 'GET',
      headers: {
        Accept: 'application/json',
        'X-Request-ID': createRequestId(),
      },
      cache: 'no-store',
      signal: controller.signal,
    })
      .then(async (res) => {
        if (!res.ok) return null;
        return (await res.json()) as RuntimeCapabilities;
      })
      .then((data) => {
        if (!active) return;
        if (data && Array.isArray(data.modules)) {
          setCapabilities(data);
        }
        setLoaded(true);
      })
      .catch(() => {
        if (active) setLoaded(true);
      });

    return () => {
      active = false;
      controller.abort();
    };
  }, []);

  const value = useMemo<AppCapabilitiesContextValue>(
    () => ({
      capabilities,
      loaded,
      isModuleEnabled: (moduleName: string) =>
        capabilities ? capabilities.modules.includes(moduleName) : true,
    }),
    [capabilities, loaded],
  );

  return (
    <AppCapabilitiesContext.Provider value={value}>{children}</AppCapabilitiesContext.Provider>
  );
}

export function useAppCapabilities(): AppCapabilitiesContextValue {
  return useContext(AppCapabilitiesContext);
}
