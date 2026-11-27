import Link from 'next/link';
import { Button, Input, Stack } from '@menu-it/ui';

export default function RegisterPage() {
  return (
    <Stack gap="md">
      <div>
        <h1 style={{ margin: '0 0 6px', fontSize: 'var(--text-2xl)' }}>Create account</h1>
        <p style={{ margin: 0, color: 'var(--muted-foreground)', fontSize: 'var(--text-sm)' }}>
          Register your Menu-It identity.
        </p>
      </div>
      <Input label="Full name" type="text" name="display_name" autoComplete="name" required />
      <Input label="Email" type="email" name="email" autoComplete="email" required />
      <Input
        label="Password"
        type="password"
        name="password"
        autoComplete="new-password"
        required
      />
      <Button type="submit">Create account</Button>
      <p style={{ margin: 0, fontSize: 'var(--text-sm)', color: 'var(--muted-foreground)' }}>
        Already have an account? <Link href="/login">Sign in</Link>
      </p>
    </Stack>
  );
}
