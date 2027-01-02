import Link from 'next/link';
import { ErrorLayout } from '@/components/layout';

export default function NotFound() {
  return (
    <ErrorLayout
      code="404"
      title="Page not found"
      description="The page you requested does not exist or has moved."
      actions={
        <>
          <Link href="/dashboard" className="primary-button">
            Go to Dashboard
          </Link>
          <Link href="/restaurants" className="secondary-button">
            Explore Restaurants
          </Link>
          <Link href="/" className="secondary-button">
            Return Home
          </Link>
        </>
      }
    />
  );
}
