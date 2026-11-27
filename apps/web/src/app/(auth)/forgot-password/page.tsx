import Link from 'next/link';
import { Button, Input, Stack } from '@menu-it/ui';

export default function ForgotPasswordPage() {
  return (
    <Stack gap="md">
      <div>
        <h1 style={{ margin: '0 0 6px', fontSize: 'var(--text-2xl)' }}>Reset password</h1>
        <p style={{ margin: 0, color: 'var(--muted-foreground)', fontSize: 'var(--text-sm)' }}>
          Enter your email to receive recovery instructions.
        </p>
      </div>
      <Input label="Email" type="email" name="email" autoComplete="email" required />
      <Button type="submit">Send recovery link</Button>
      <p style={{ margin: 0, fontSize: 'var(--text-sm)', color: 'var(--muted-foreground)' }}>
        Remembered your password? <Link href="/login">Back to sign in</Link>
      </p>
    </Stack>
  );
}
