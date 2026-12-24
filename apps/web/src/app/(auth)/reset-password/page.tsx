'use client';

import { Suspense, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { Alert, Button, Input, Stack } from '@menu-it/ui';
import { authService } from '@/services/auth.service';

function ResetPasswordForm() {
  const searchParams = useSearchParams();
  const [token, setToken] = useState(searchParams.get('token') ?? '');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (submitting || success) return;
    setError(null);

    if (!token.trim()) {
      setError('Please enter your recovery token.');
      return;
    }
    if (newPassword.length < 12) {
      setError('New password must be at least 12 characters.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await authService.resetPassword(token.trim(), newPassword);
      setSuccess(res.data?.message ?? 'Password reset successfully.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to reset password.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} noValidate>
      <Stack gap="md">
        <div>
          <h1 style={{ margin: '0 0 6px', fontSize: 'var(--text-2xl)' }}>Set new password</h1>
          <p style={{ margin: 0, color: 'var(--muted-foreground)', fontSize: 'var(--text-sm)' }}>
            Choose a strong password for your Menu-It account.
          </p>
        </div>

        {error && <Alert variant="destructive">{error}</Alert>}
        {success && <Alert variant="success">{success}</Alert>}

        <Input
          label="Recovery token"
          type="text"
          name="token"
          value={token}
          onChange={(e) => setToken(e.target.value)}
          required
        />
        <Input
          label="New password"
          type="password"
          name="new_password"
          autoComplete="new-password"
          hint="Minimum 12 characters"
          value={newPassword}
          onChange={(e) => setNewPassword(e.target.value)}
          required
        />
        <Input
          label="Confirm new password"
          type="password"
          name="confirm_password"
          autoComplete="new-password"
          value={confirmPassword}
          onChange={(e) => setConfirmPassword(e.target.value)}
          required
        />
        <Button type="submit" loading={submitting} disabled={Boolean(success)}>
          Reset password
        </Button>
        <Link href="/login" style={{ fontSize: 'var(--text-sm)' }}>
          Back to sign in
        </Link>
      </Stack>
    </form>
  );
}

export default function ResetPasswordPage() {
  return (
    <Suspense fallback={<p>Loading reset form...</p>}>
      <ResetPasswordForm />
    </Suspense>
  );
}
