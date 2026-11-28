'use client';

import { useOrganizationContext } from '@/providers/OrganizationContextProvider';

export function useActiveOrganization() {
  return useOrganizationContext();
}
