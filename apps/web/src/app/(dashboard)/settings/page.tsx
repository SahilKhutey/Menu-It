import Link from 'next/link';
import { Card, CardContent, CardHeader, CardTitle, Grid } from '@menu-it/ui';
import { PageContainer } from '@/components/shell';

export default function SettingsModulePage() {
  return (
    <PageContainer title="Settings" description="Platform preferences, organizations, and themes.">
      <Grid minColumnWidth="280px" gap="md">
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
