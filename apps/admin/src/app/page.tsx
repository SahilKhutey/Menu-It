import Link from 'next/link';
import { Badge, Card, CardContent, CardHeader, CardTitle, Stack } from '@menu-it/ui';
import { AdminShell } from '@/components/AdminShell';

export default function AdminHomePage() {
  return (
    <AdminShell containerSize="md" padding="80px 24px">
      <p className="eyebrow">PLATFORM CONSOLE</p>
      <h1>Administration workspace</h1>
      <p className="description">
        The Menu-It platform administration application is initialized with full design system
        support.
      </p>

      <Stack gap="md" style={{ marginTop: '32px' }}>
        <Card>
          <CardHeader>
            <CardTitle>Application Status</CardTitle>
          </CardHeader>
          <CardContent>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <span>Runtime Shell &amp; Design System</span>
              <Badge variant="success">Operational</Badge>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Multi-Tenant Engine</CardTitle>
          </CardHeader>
          <CardContent>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <span>Tenant &amp; Organization Scoping</span>
              <Badge variant="primary">Active</Badge>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Governance Directories</CardTitle>
          </CardHeader>
          <CardContent>
            <div style={{ display: 'flex', gap: '16px', flexWrap: 'wrap' }}>
              <Link href="/organizations">Manage Organizations →</Link>
              <Link href="/restaurants">Manage Restaurants →</Link>
              <Link href="/branches">Manage Branches →</Link>
            </div>
          </CardContent>
        </Card>
      </Stack>
    </AdminShell>
  );
}
