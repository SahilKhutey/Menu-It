'use client';

import { Suspense, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { Alert, Button, Input, Stack } from '@menu-it/ui';
import { useAuth } from '@/hooks/useAuth';
import { acceptInvitation } from '@/services/org-api';

function AcceptInvitationForm() {
  const searchParams = useSearchParams();
  const { accessToken, status } = useAuth();
  const [token, setToken] = useState(searchParams.get('token') ?? '');
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const returnPath = token.trim()
    ? `/accept-invitation?token=${encodeURIComponent(token.trim())}`
    : '/accept-invitation';
  const loginHref = `/login?next=${encodeURIComponent(returnPath)}`;
  const registerHref = `/register?next=${encodeURIComponent(returnPath)}`;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!accessToken || submitting) return;
    setError(null);
    setMessage(null);
    if (!token.trim()) {
      setError('Please enter your invitation token.');
      return;
    }
    setSubmitting(true);
    try {
      await acceptInvitation(token.trim(), accessToken);
      setMessage('Invitation accepted! You now have access to the organization.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to accept invitation.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} noValidate>
      <Stack gap="md">
        <div>
          <h1 style={{ margin: '0 0 6px', fontSize: 'var(--text-2xl)' }}>Accept invitation</h1>
          <p style={{ margin: 0, color: 'var(--muted-foreground)', fontSize: 'var(--text-sm)' }}>
            Join an organization on Menu-It.
          </p>
        </div>

        {status !== 'loading' && !accessToken && (
          <Alert variant="info">
            Please <Link href={loginHref}>sign in</Link> or{' '}
            <Link href={registerHref}>create an account</Link> first to accept this organization
            invitation.
          </Alert>
        )}
        {error && <Alert variant="destructive">{error}</Alert>}
        {message && <Alert variant="success">{message}</Alert>}

        <Input
          label="Invitation token"
          value={token}
          onChange={(e) => setToken(e.target.value)}
          required
        />
        <Button type="submit" loading={submitting} disabled={!accessToken}>
          Accept invitation
        </Button>
        <Link href="/dashboard/organizations" style={{ fontSize: 'var(--text-sm)' }}>
          Go to organizations
        </Link>
      </Stack>
    </form>
  );
}

export default function AcceptInvitationPage() {
  return (
    <Suspense fallback={<p>Loading invitation...</p>}>
      <AcceptInvitationForm />
    </Suspense>
  );
}
