import Link from 'next/link';
import { Container, EmptyState } from '@menu-it/ui';
import { PublicLayout } from '@/components/layout';

export default function PublicRestaurantsPage() {
  return (
    <PublicLayout>
      <Container size="lg" style={{ padding: '48px 24px' }}>
        <EmptyState
          title="Restaurant Directory"
          description="Public restaurant storefronts and digital QR menus will appear here as restaurants publish their profiles."
          action={
            <Link href="/dashboard/organizations" className="primary-button">
              Open Workspace
            </Link>
          }
        />
      </Container>
    </PublicLayout>
  );
}
