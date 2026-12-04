import Link from 'next/link';
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  Container,
  EmptyState,
  SkipLink,
} from '@menu-it/ui';

export default function AdminOrganizationsDirectoryPage() {
  return (
    <div className="admin-shell">
      <SkipLink />
      <main id="main-content" tabIndex={-1}>
        <Container size="lg" style={{ padding: '40px 24px' }}>
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              marginBottom: '24px',
            }}
          >
            <h1>Organization Directory</h1>
            <Link href="/">← Admin Home</Link>
          </div>
          <Card>
            <CardHeader>
              <CardTitle>Platform Tenant Governance</CardTitle>
            </CardHeader>
            <CardContent>
              <EmptyState
                title="Platform Admin Authentication Required"
                description="Sign in with a Platform Administrator account to inspect organization lifecycles and support access."
              />
            </CardContent>
          </Card>
        </Container>
      </main>
    </div>
  );
}
