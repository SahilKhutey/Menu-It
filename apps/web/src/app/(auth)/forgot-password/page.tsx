'use client';

import { useState, type FormEvent } from 'react';
import Link from 'next/link';
import { Alert, Button, Input, Stack } from '@menu-it/ui';
import { authService } from '@/services/auth.service';

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setError(null);
    setMessage(null);
    if (!email.trim() || !email.includes('@')) {
      setError('Please enter a valid email address.');
      return;
    }
    setSubmitting(true);

    try {
      const res = await authService.forgotPassword(email.trim());
      setMessage(
        res.data?.message ??
          'If the account is eligible, a password recovery link has been dispatched.',
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to submit recovery request.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} noValidate>
      <Stack gap="md">
        <div>
          <h1 style={{ margin: '0 0 6px', fontSize: 'var(--text-2xl)' }}>Reset password</h1>
          <p style={{ margin: 0, color: 'var(--muted-foreground)', fontSize: 'var(--text-sm)' }}>
            Enter your email to receive recovery instructions.
          </p>
        </div>

        {error && <Alert variant="destructive">{error}</Alert>}
        {message && <Alert variant="success">{message}</Alert>}

        <Input
          label="Email"
          type="email"
          name="email"
          autoComplete="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          required
        />
        <Button type="submit" loading={submitting}>
          Send recovery link
        </Button>
        <p style={{ margin: 0, fontSize: 'var(--text-sm)', color: 'var(--muted-foreground)' }}>
          Already have a reset token? <Link href="/reset-password">Enter token</Link>
        </p>
        <p style={{ margin: 0, fontSize: 'var(--text-sm)', color: 'var(--muted-foreground)' }}>
          Remembered your password? <Link href="/login">Back to sign in</Link>
        </p>
      </Stack>
    </form>
  );
}
