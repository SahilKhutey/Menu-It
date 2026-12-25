'use client';

import { useEffect } from 'react';
import Link from 'next/link';
import { Button } from '@menu-it/ui';
import { ErrorLayout } from '@/components/layout';

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error('Application rendering failed.', {
      digest: error.digest,
    });
  }, [error.digest]);

  return (
    <ErrorLayout
      code="500"
      title="Something went wrong"
      description="We could not complete this request. Please try again."
      actions={
        <>
          <Button onClick={reset}>Try again</Button>
          <Link href="/" className="secondary-button">
            Return to home
          </Link>
        </>
      }
    />
  );
}
