import Link from 'next/link';
import { Card, CardContent, CardHeader, CardTitle, Grid } from '@menu-it/ui';
import { PageContainer } from '@/components/shell';

export default function SettingsModulePage() {
  return (
    <PageContainer
      title="Settings"
      description="Account profile, security, roles, organizations, and platform preferences."
    >
      <Grid minColumnWidth="280px" gap="md">
        <Link href="/settings/profile">
          <Card>
            <CardHeader>
              <CardTitle>Profile &amp; Preferences</CardTitle>
            </CardHeader>
            <CardContent>
              <p
                style={{ margin: 0, color: 'var(--muted-foreground)', fontSize: 'var(--text-sm)' }}
              >
                Update your display name, contact preferences, and account identity details.
              </p>
            </CardContent>
          </Card>
        </Link>
        <Link href="/settings/profile/security">
          <Card>
            <CardHeader>
              <CardTitle>Account Security &amp; Sessions</CardTitle>
            </CardHeader>
            <CardContent>
              <p
                style={{ margin: 0, color: 'var(--muted-foreground)', fontSize: 'var(--text-sm)' }}
              >
                Change password, review active sessions, and manage security controls.
              </p>
            </CardContent>
          </Card>
        </Link>
        <Link href="/settings/roles">
          <Card>
            <CardHeader>
              <CardTitle>Roles &amp; Permissions</CardTitle>
            </CardHeader>
            <CardContent>
              <p
                style={{ margin: 0, color: 'var(--muted-foreground)', fontSize: 'var(--text-sm)' }}
              >
                Configure organization, restaurant, and branch role permissions.
              </p>
            </CardContent>
          </Card>
        </Link>
        <Link href="/dashboard/organizations">
          <Card>
            <CardHeader>
              <CardTitle>Organizations &amp; Restaurants</CardTitle>
            </CardHeader>
            <CardContent>
              <p
                style={{ margin: 0, color: 'var(--muted-foreground)', fontSize: 'var(--text-sm)' }}
              >
                Manage organization memberships, restaurants, and branch configurations.
              </p>
            </CardContent>
          </Card>
        </Link>
        <Link href="/onboarding/organization">
          <Card>
            <CardHeader>
              <CardTitle>Provision Organization</CardTitle>
            </CardHeader>
            <CardContent>
              <p
                style={{ margin: 0, color: 'var(--muted-foreground)', fontSize: 'var(--text-sm)' }}
              >
                Onboard a new hospitality organization into Menu-It.
              </p>
            </CardContent>
          </Card>
        </Link>
      </Grid>
    </PageContainer>
  );
}
