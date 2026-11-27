import Link from 'next/link';
import { Alert, Stack } from '@menu-it/ui';

export default function VerifyEmailPage() {
  return (
    <Stack gap="md">
      <h1 style={{ margin: 0, fontSize: 'var(--text-2xl)' }}>Verify your email</h1>
      <Alert variant="info" title="Verification pending">
        Open the verification link sent to your email address to activate your account.
      </Alert>
      <Link href="/login" className="secondary-button">
        Back to sign in
      </Link>
    </Stack>
  );
}
