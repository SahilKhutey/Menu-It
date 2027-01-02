'use client';

import type { ReactNode } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Button, EmptyState, Spinner } from '@menu-it/ui';
import { useAuth } from '@/hooks/useAuth';
import { usePermissions } from '@/hooks/usePermissions';

export interface AuthGuardProps {
  children: ReactNode;
  title?: string;
  description?: string;
}

export function AuthGuard({
  children,
  title = 'Authentication required',
  description = 'Sign in with your Menu-It account to access this workspace.',
}: AuthGuardProps) {
  const { status, accessToken } = useAuth();
  const pathname = usePathname();

  if (status === 'loading') {
    return (
      <div style={{ display: 'flex', justifyContent: 'center', padding: '48px 0' }}>
        <Spinner size="lg" label="Checking session" />
      </div>
    );
  }

  if (status !== 'authenticated' || !accessToken) {
    const nextHref = pathname ? `/login?next=${encodeURIComponent(pathname)}` : '/login';
    return (
      <EmptyState
        title={title}
        description={description}
        action={
          <Link href={nextHref}>
            <Button>Sign In</Button>
          </Link>
        }
      />
    );
  }

  return <>{children}</>;
}

export interface PermissionGuardProps {
  permission: string;
  children: ReactNode;
  fallback?: ReactNode;
}

export function PermissionGuard({ permission, children, fallback }: PermissionGuardProps) {
  const { hasPermission } = usePermissions();

  if (!hasPermission(permission)) {
    return (
      <>
        {fallback ?? (
          <EmptyState
            title="Insufficient permissions"
            description={`Your current role does not include "${permission}". Contact an organization administrator for access.`}
            action={
              <Link href="/dashboard">
                <Button variant="outline">Back to Dashboard</Button>
              </Link>
            }
          />
        )}
      </>
    );
  }

  return <>{children}</>;
}
