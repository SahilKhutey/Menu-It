'use client';

import {
  useOptionalOrganizationContext,
  useOrganizationContext,
} from '@/providers/OrganizationContextProvider';

export function useActiveOrganization() {
  return useOrganizationContext();
}

export function useOptionalActiveOrganization() {
  return useOptionalOrganizationContext();
}
