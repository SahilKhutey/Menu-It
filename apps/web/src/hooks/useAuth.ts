'use client';

import { useAuthContext, useOptionalAuthContext } from '@/providers/AuthProvider';

export function useAuth() {
  return useAuthContext();
}

export function useOptionalAuth() {
  return useOptionalAuthContext();
}
