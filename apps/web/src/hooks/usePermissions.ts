'use client';

import { useCallback, useMemo } from 'react';

/**
 * Client-side permission helper for UI gating only.
 * Backend API endpoints must always enforce authoritative permissions.
 */
export function usePermissions(grantedPermissions: readonly string[] = []) {
  const permissionSet = useMemo(() => new Set(grantedPermissions), [grantedPermissions]);

  const hasPermission = useCallback(
    (permission: string) => permissionSet.has(permission),
    [permissionSet],
  );

  const hasAnyPermission = useCallback(
    (permissions: readonly string[]) => permissions.some((p) => permissionSet.has(p)),
    [permissionSet],
  );

  return { hasPermission, hasAnyPermission, permissions: permissionSet };
}
