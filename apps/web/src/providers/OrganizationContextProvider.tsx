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
import { useAuth } from '@/hooks/useAuth';
import { registerApiAuthContext } from '@/services/api-client';
import {
  businessContextService,
  type ActiveOrganizationSummary,
  type ScopedBranchSummary,
  type ScopedRestaurantSummary,
} from '@/services/business-context.service';

export interface OrganizationContextValue {
  organizations: ActiveOrganizationSummary[];
  activeOrganization: ActiveOrganizationSummary | null;
  availableRestaurants: ScopedRestaurantSummary[];
  availableBranches: ScopedBranchSummary[];
  selectedRestaurantId: string | null;
  selectedBranchId: string | null;
  loading: boolean;
  error: string | null;
  switchOrganization: (organizationId: string) => Promise<void>;
  refreshContext: (preferredOrganizationId?: string) => Promise<void>;
  setSelectedRestaurantId: (restaurantId: string | null) => void;
  setSelectedBranchId: (branchId: string | null) => void;
}

const OrganizationContext = createContext<OrganizationContextValue | null>(null);

export function OrganizationContextProvider({ children }: { children: ReactNode }) {
  const { status, accessToken } = useAuth();
  const [organizations, setOrganizations] = useState<ActiveOrganizationSummary[]>([]);
  const [activeOrganization, setActiveOrganization] = useState<ActiveOrganizationSummary | null>(
    null,
  );
  const [availableRestaurants, setAvailableRestaurants] = useState<ScopedRestaurantSummary[]>([]);
  const [availableBranches, setAvailableBranches] = useState<ScopedBranchSummary[]>([]);
  const [selectedRestaurantId, setSelectedRestaurantId] = useState<string | null>(null);
  const [selectedBranchId, setSelectedBranchId] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const requestSeqRef = useRef(0);
  const activeOrganizationIdRef = useRef<string | null>(null);

  const updateActiveOrganization = useCallback((org: ActiveOrganizationSummary | null) => {
    activeOrganizationIdRef.current = org?.id ?? null;
    setActiveOrganization(org);
  }, []);

  useEffect(() => {
    registerApiAuthContext({
      getOrganizationId: () => activeOrganizationIdRef.current,
    });
    return () => {
      registerApiAuthContext({ getOrganizationId: undefined });
    };
  }, []);

  const refreshContext = useCallback(
    async (preferredOrganizationId?: string) => {
      if (status !== 'authenticated' || !accessToken) {
        setOrganizations([]);
        updateActiveOrganization(null);
        setAvailableRestaurants([]);
        setAvailableBranches([]);
        setSelectedRestaurantId(null);
        setSelectedBranchId(null);
        return;
      }

      const seq = ++requestSeqRef.current;
      setLoading(true);
      setError(null);
      const targetOrgId = preferredOrganizationId ?? activeOrganizationIdRef.current ?? undefined;

      try {
        const [orgsRes, ctxRes] = await Promise.all([
          businessContextService.listMyOrganizations(accessToken),
          businessContextService.getBusinessContext(accessToken, targetOrgId),
        ]);
        if (seq !== requestSeqRef.current) return;
        setOrganizations(orgsRes.data ?? []);
        updateActiveOrganization(ctxRes.data?.active_organization ?? null);
        setAvailableRestaurants(ctxRes.data?.available_restaurants ?? []);
        setAvailableBranches(ctxRes.data?.available_branches ?? []);
      } catch (err) {
        if (seq !== requestSeqRef.current) return;
        setError(err instanceof Error ? err.message : 'Unable to load business context.');
      } finally {
        if (seq === requestSeqRef.current) setLoading(false);
      }
    },
    [status, accessToken, updateActiveOrganization],
  );

  useEffect(() => {
    void refreshContext();
  }, [refreshContext]);

  const switchOrganization = useCallback(
    async (organizationId: string) => {
      if (!accessToken) return;
      const seq = ++requestSeqRef.current;
      setLoading(true);
      setError(null);

      // Clear subordinate tenant selections immediately to prevent stale cross-tenant UI state
      setSelectedRestaurantId(null);
      setSelectedBranchId(null);
      setAvailableRestaurants([]);
      setAvailableBranches([]);

      try {
        const res = await businessContextService.switchActiveOrganization(
          accessToken,
          organizationId,
        );
        if (seq !== requestSeqRef.current) return;
        updateActiveOrganization(res.data?.active_organization ?? null);
        setAvailableRestaurants(res.data?.available_restaurants ?? []);
        setAvailableBranches(res.data?.available_branches ?? []);
      } catch (err) {
        if (seq !== requestSeqRef.current) return;
        setError(err instanceof Error ? err.message : 'Unable to switch organization.');
        throw err;
      } finally {
        if (seq === requestSeqRef.current) setLoading(false);
      }
    },
    [accessToken, updateActiveOrganization],
  );

  const value = useMemo<OrganizationContextValue>(
    () => ({
      organizations,
      activeOrganization,
      availableRestaurants,
      availableBranches,
      selectedRestaurantId,
      selectedBranchId,
      loading,
      error,
      switchOrganization,
      refreshContext,
      setSelectedRestaurantId,
      setSelectedBranchId,
    }),
    [
      organizations,
      activeOrganization,
      availableRestaurants,
      availableBranches,
      selectedRestaurantId,
      selectedBranchId,
      loading,
      error,
      switchOrganization,
      refreshContext,
    ],
  );

  return <OrganizationContext.Provider value={value}>{children}</OrganizationContext.Provider>;
}

export function useOrganizationContext(): OrganizationContextValue {
  const ctx = useContext(OrganizationContext);
  if (!ctx) {
    throw new Error('useOrganizationContext must be used within an OrganizationContextProvider.');
  }
  return ctx;
}

export function useOptionalOrganizationContext(): OrganizationContextValue | null {
  return useContext(OrganizationContext);
}
