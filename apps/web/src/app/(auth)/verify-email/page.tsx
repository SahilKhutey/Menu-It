'use client';

import { Suspense, useEffect, useRef, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { Alert, Button, Input, Stack } from '@menu-it/ui';
import { authService } from '@/services/auth.service';

function VerifyEmailContent() {
  const searchParams = useSearchParams();
  const initialToken = searchParams.get('token') ?? '';

  const [token, setToken] = useState(initialToken);
  const [resendEmail, setResendEmail] = useState('');
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [verifying, setVerifying] = useState(false);
  const [resending, setResending] = useState(false);
  const autoVerifiedTokenRef = useRef<string | null>(null);

  useEffect(() => {
    if (!initialToken || autoVerifiedTokenRef.current === initialToken) return;
    autoVerifiedTokenRef.current = initialToken;
    setError(null);
    setStatusMessage(null);
    setVerifying(true);
    authService
      .verifyEmail(initialToken)
      .then(() => setStatusMessage('Email verified successfully. You can now sign in.'))
      .catch((err) =>
        setError(err instanceof Error ? err.message : 'Verification token is invalid or expired.'),
      )
      .finally(() => setVerifying(false));
  }, [initialToken]);

  const handleVerify = async (e: FormEvent) => {
    e.preventDefault();
    if (verifying) return;
    setError(null);
    setStatusMessage(null);
    if (!token.trim()) {
      setError('Please enter your verification token.');
      return;
    }
    setVerifying(true);
    try {
      await authService.verifyEmail(token.trim());
      setStatusMessage('Email verified successfully. You can now sign in.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to verify email.');
    } finally {
      setVerifying(false);
    }
  };

  const handleResend = async (e: FormEvent) => {
    e.preventDefault();
    if (resending) return;
    setError(null);
    setStatusMessage(null);
    if (!resendEmail.trim()) {
      setError('Please enter your email address.');
      return;
    }
    setResending(true);
    try {
      const res = await authService.resendVerification(resendEmail.trim());
      setStatusMessage(res.data?.message ?? 'Verification email sent if account is eligible.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to resend verification email.');
    } finally {
      setResending(false);
    }
  };

  return (
    <Stack gap="md">
      <h1 style={{ margin: 0, fontSize: 'var(--text-2xl)' }}>Verify your email</h1>

      {error && <Alert variant="destructive">{error}</Alert>}
      {statusMessage && <Alert variant="success">{statusMessage}</Alert>}

      <form onSubmit={handleVerify} noValidate>
        <Stack gap="sm">
          <Input
            label="Verification token"
            value={token}
            onChange={(e) => setToken(e.target.value)}
            placeholder="Paste verification token"
          />
          <Button type="submit" loading={verifying}>
            Verify email
          </Button>
        </Stack>
      </form>

      <form onSubmit={handleResend} noValidate>
        <Stack gap="sm">
          <Input
            label="Need a new verification link?"
            type="email"
            value={resendEmail}
            onChange={(e) => setResendEmail(e.target.value)}
            placeholder="you@example.com"
          />
          <Button type="submit" variant="outline" loading={resending}>
            Resend verification email
          </Button>
        </Stack>
      </form>

      <Link href="/login" className="secondary-button">
        Back to sign in
      </Link>
    </Stack>
  );
}

export default function VerifyEmailPage() {
  return (
    <Suspense fallback={<p>Verifying...</p>}>
      <VerifyEmailContent />
    </Suspense>
  );
}
