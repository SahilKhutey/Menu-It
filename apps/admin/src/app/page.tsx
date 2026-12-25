import Link from 'next/link';
import { Card, CardContent, CardHeader, CardTitle, Stack } from '@menu-it/ui';
import { AdminShell } from '@/components/AdminShell';
import { BackendHealthStatus } from '@/components/BackendHealthStatus';
import { LivePlatformHealth } from '@/components/LivePlatformHealth';

export default function AdminHomePage() {
  return (
    <AdminShell containerSize="md" padding="64px 24px">
      <p className="eyebrow">PLATFORM CONSOLE</p>
      <h1>Administration workspace</h1>
      <p className="description">
        Live platform health, tenant governance, user directory, incidents, and audit controls.
      </p>

      <Stack gap="md" style={{ marginTop: '32px' }}>
        <Card>
          <CardHeader>
            <CardTitle>Live API &amp; Component Health</CardTitle>
          </CardHeader>
          <CardContent>
            <Stack gap="md">
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  flexWrap: 'wrap',
                  gap: '8px',
                }}
              >
                <span>Backend API Connectivity</span>
                <BackendHealthStatus />
              </div>
              <LivePlatformHealth />
            </Stack>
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
              <Link href="/users">Manage Users →</Link>
              <Link href="/governance">Incidents, Billing &amp; Audit →</Link>
            </div>
          </CardContent>
        </Card>
      </Stack>
    </AdminShell>
  );
}
