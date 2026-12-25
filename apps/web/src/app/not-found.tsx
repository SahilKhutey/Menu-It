import Link from 'next/link';
import { ErrorLayout } from '@/components/layout';

export default function NotFound() {
  return (
    <ErrorLayout
      code="404"
      title="Page not found"
      description="The page you requested does not exist or has moved."
      actions={
        <Link href="/" className="primary-button">
          Return to home
        </Link>
      }
    />
  );
}
