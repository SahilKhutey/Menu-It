'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Alert } from '@menu-it/ui';
import { useOptionalAuth } from '@/hooks/useAuth';

export function UnauthNotice() {
  const auth = useOptionalAuth();
  const pathname = usePathname();

  if (!auth || auth.status !== 'unauthenticated') {
    return null;
  }

  const nextParam = pathname ? `?next=${encodeURIComponent(pathname)}` : '';

  return (
    <div style={{ padding: '12px 24px 0' }}>
      <Alert variant="warning">
        You are not signed in. <Link href={`/login${nextParam}`}>Sign in</Link> to load and save
        your workspace data.
      </Alert>
    </div>
  );
}
