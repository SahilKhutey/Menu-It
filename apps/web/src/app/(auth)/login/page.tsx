import Link from 'next/link';
import { Button, Input, Stack } from '@menu-it/ui';

export default function LoginPage() {
  return (
    <Stack gap="md">
      <div>
        <h1 style={{ margin: '0 0 6px', fontSize: 'var(--text-2xl)' }}>Sign in</h1>
        <p style={{ margin: 0, color: 'var(--muted-foreground)', fontSize: 'var(--text-sm)' }}>
          Access your Menu-It workspace.
        </p>
      </div>
      <Input label="Email" type="email" name="email" autoComplete="email" required />
      <Input
        label="Password"
        type="password"
        name="password"
        autoComplete="current-password"
        required
      />
      <Button type="submit">Sign in</Button>
      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 'var(--text-sm)' }}>
        <Link href="/forgot-password">Forgot password?</Link>
        <Link href="/register">Create account</Link>
      </div>
    </Stack>
  );
}
