'use client';

import { useEffect, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { Alert, Button, Input, Progress, Stack } from '@menu-it/ui';
import { useAuth } from '@/hooks/useAuth';

function evaluatePasswordStrength(password: string): { score: number; label: string } {
  let score = 0;
  if (password.length >= 12) score += 25;
  if (/[A-Z]/.test(password)) score += 25;
  if (/[a-z]/.test(password) && /[0-9]/.test(password)) score += 25;
  if (/[^A-Za-z0-9]/.test(password)) score += 25;
  const label = score >= 75 ? 'Strong' : score >= 50 ? 'Fair' : 'Weak';
  return { score, label };
}

export default function RegisterPage() {
  const { register } = useAuth();
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [nextPath, setNextPath] = useState<string | null>(null);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const next = params.get('next');
    if (
      next &&
      next.startsWith('/') &&
      !next.startsWith('//') &&
      !next.startsWith('/\\') &&
      !/[\r\n\t\\]/.test(next)
    ) {
      setNextPath(next);
    }
  }, []);

  const strength = evaluatePasswordStrength(password);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setError(null);

    if (displayName.trim().length < 2) {
      setError('Full name must be at least 2 characters.');
      return;
    }
    if (!email.trim() || !email.includes('@')) {
      setError('Please enter a valid email address.');
      return;
    }
    if (password.length < 12) {
      setError('Password must be at least 12 characters.');
      return;
    }
    if (password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }

    setSubmitting(true);
    try {
      await register({
        display_name: displayName.trim(),
        email: email.trim(),
        password,
      });
      setSuccess(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to create account.');
    } finally {
      setSubmitting(false);
    }
  };

  if (success) {
    return (
      <Stack gap="md">
        <h1 style={{ margin: 0, fontSize: 'var(--text-2xl)' }}>Account created</h1>
        <Alert variant="success" title="Welcome to Menu-It">
          Your account for <strong>{email}</strong> has been created. You can sign in right away to
          set up your organization and restaurant, or verify your email if you have a verification
          token.
        </Alert>
        <div style={{ display: 'flex', gap: '12px', flexWrap: 'wrap' }}>
          <Link
            href={nextPath ? `/login?next=${encodeURIComponent(nextPath)}` : '/login'}
            className="primary-button"
          >
            Sign in to workspace
          </Link>
          <Link
            href={nextPath ? `/verify-email?next=${encodeURIComponent(nextPath)}` : '/verify-email'}
            className="secondary-button"
          >
            Verify email
          </Link>
        </div>
      </Stack>
    );
  }

  return (
    <form onSubmit={handleSubmit} noValidate>
      <Stack gap="md">
        <div>
          <h1 style={{ margin: '0 0 6px', fontSize: 'var(--text-2xl)' }}>Create account</h1>
          <p style={{ margin: 0, color: 'var(--muted-foreground)', fontSize: 'var(--text-sm)' }}>
            Register your Menu-It identity.
          </p>
        </div>

        {error && <Alert variant="destructive">{error}</Alert>}

        <Input
          label="Full name"
          type="text"
          name="display_name"
          autoComplete="name"
          value={displayName}
          onChange={(e) => setDisplayName(e.target.value)}
          required
        />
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
          autoComplete="new-password"
          hint="Minimum 12 characters"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          required
        />
        {password.length > 0 && (
          <div>
            <Progress value={strength.score} max={100} label="Password strength" />
            <p
              style={{
                margin: '4px 0 0',
                fontSize: 'var(--text-xs)',
                color: 'var(--muted-foreground)',
              }}
            >
              Strength: {strength.label}
            </p>
          </div>
        )}
        <Input
          label="Confirm password"
          type="password"
          name="confirm_password"
          autoComplete="new-password"
          value={confirmPassword}
          onChange={(e) => setConfirmPassword(e.target.value)}
          required
        />
        <Button type="submit" loading={submitting}>
          Create account
        </Button>
        <p style={{ margin: 0, fontSize: 'var(--text-sm)', color: 'var(--muted-foreground)' }}>
          Already have an account?{' '}
          <Link href={nextPath ? `/login?next=${encodeURIComponent(nextPath)}` : '/login'}>
            Sign in
          </Link>
        </p>
      </Stack>
    </form>
  );
}
