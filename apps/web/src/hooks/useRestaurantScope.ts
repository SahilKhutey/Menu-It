'use client';

import { useEffect, useMemo } from 'react';
import { useActiveOrganization } from '@/hooks/useActiveOrganization';
import { useAuth } from '@/hooks/useAuth';

export function useRestaurantScope() {
  const { accessToken, status: authStatus } = useAuth();
  const {
    organizations,
    activeOrganization,
    availableRestaurants,
    availableBranches,
    selectedRestaurantId,
    selectedBranchId,
    setSelectedRestaurantId,
    setSelectedBranchId,
    loading: contextLoading,
    error: contextError,
    refreshContext,
  } = useActiveOrganization();

  const resolvedRestaurantId = useMemo(() => {
    if (availableRestaurants.length === 0) return '';
    if (selectedRestaurantId && availableRestaurants.some((r) => r.id === selectedRestaurantId)) {
      return selectedRestaurantId;
    }
    return availableRestaurants[0].id;
  }, [availableRestaurants, selectedRestaurantId]);

  useEffect(() => {
    if (resolvedRestaurantId && resolvedRestaurantId !== selectedRestaurantId) {
      setSelectedRestaurantId(resolvedRestaurantId);
    }
  }, [resolvedRestaurantId, selectedRestaurantId, setSelectedRestaurantId]);

  const activeRestaurant = useMemo(
    () => availableRestaurants.find((r) => r.id === resolvedRestaurantId) ?? null,
    [availableRestaurants, resolvedRestaurantId],
  );

  return {
    accessToken,
    authStatus,
    organizations,
    activeOrganization,
    availableRestaurants,
    availableBranches,
    activeRestaurant,
    restaurantId: resolvedRestaurantId,
    setRestaurantId: (id: string) => setSelectedRestaurantId(id || null),
    selectedBranchId,
    setSelectedBranchId,
    contextLoading,
    contextError,
    refreshContext,
  };
}
