'use client';

import { Suspense, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Alert, Button, Input, Stack } from '@menu-it/ui';
import { useAuth } from '@/hooks/useAuth';
import { useToast } from '@/providers/ToastProvider';

function resolveSafeNextPath(rawNext: string | null): string {
  if (
    !rawNext ||
    !rawNext.startsWith('/') ||
    rawNext.startsWith('//') ||
    rawNext.startsWith('/\\') ||
    /[\r\n\t\\]/.test(rawNext)
  ) {
    return '/dashboard/organizations';
  }
  return rawNext;
}

function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { login } = useAuth();
  const { notify } = useToast();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setError(null);
    if (!email.trim() || !password) {
      setError('Please enter your email and password.');
      return;
    }
    setSubmitting(true);

    try {
      await login({ email: email.trim(), password });
      notify({ title: 'Welcome back', variant: 'success' });
      router.push(resolveSafeNextPath(searchParams.get('next')));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to sign in.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} noValidate>
      <Stack gap="md">
        <div>
          <h1 style={{ margin: '0 0 6px', fontSize: 'var(--text-2xl)' }}>Sign in</h1>
          <p style={{ margin: 0, color: 'var(--muted-foreground)', fontSize: 'var(--text-sm)' }}>
            Access your Menu-It workspace.
          </p>
        </div>

        {error && <Alert variant="destructive">{error}</Alert>}

        <Input
          label="Email"
          type="email"
          name="email"
          autoComplete="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          required
        />
        <Input
          label="Password"
          type="password"
          name="password"
          autoComplete="current-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          required
        />
        <Button type="submit" loading={submitting}>
          Sign in
        </Button>
        <div
          style={{ display: 'flex', justifyContent: 'space-between', fontSize: 'var(--text-sm)' }}
        >
          <Link href="/forgot-password">Forgot password?</Link>
          <Link
            href={
              searchParams.get('next')
                ? `/register?next=${encodeURIComponent(resolveSafeNextPath(searchParams.get('next')))}`
                : '/register'
            }
          >
            Create account
          </Link>
        </div>
      </Stack>
    </form>
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={<p>Loading sign in...</p>}>
      <LoginForm />
    </Suspense>
  );
}
