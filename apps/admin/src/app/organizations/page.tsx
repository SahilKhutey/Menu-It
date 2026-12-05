import Link from 'next/link';
import { Card, CardContent, CardHeader, CardTitle, EmptyState } from '@menu-it/ui';
import { AdminShell } from '@/components/AdminShell';

export default function AdminOrganizationsDirectoryPage() {
  return (
    <AdminShell>
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: '12px',
          flexWrap: 'wrap',
          marginBottom: '24px',
        }}
      >
        <h1 style={{ margin: 0 }}>Organization Directory</h1>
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
    </AdminShell>
  );
}
