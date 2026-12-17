'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Button } from '@menu-it/ui';
import { useOptionalAuth } from '@/hooks/useAuth';

export function UserMenu() {
  const router = useRouter();
  const auth = useOptionalAuth();

  if (!auth || auth.status === 'loading') {
    return null;
  }

  if (auth.status !== 'authenticated' || !auth.user) {
    return (
      <Link href="/login" className="app-header__theme-button">
        Sign in
      </Link>
    );
  }

  const handleSignOut = async () => {
    await auth.logout();
    router.push('/login');
  };

  return (
    <div style={{ display: 'inline-flex', alignItems: 'center', gap: '10px' }}>
      <Link
        href="/account"
        style={{
          fontSize: 'var(--text-sm)',
          color: 'var(--muted-foreground)',
          textDecoration: 'none',
        }}
      >
        Account
      </Link>
      <Link
        href="/settings/profile"
        style={{
          fontSize: 'var(--text-sm)',
          fontWeight: 500,
          color: 'var(--foreground)',
          textDecoration: 'none',
        }}
        aria-label={`Signed in as ${auth.user.display_name || auth.user.email}`}
      >
        {auth.user.display_name || auth.user.email}
      </Link>
      <Button
        size="sm"
        variant="outline"
        onClick={() => void handleSignOut()}
        aria-label="Sign out"
      >
        Sign out
      </Button>
    </div>
  );
}
