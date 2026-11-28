import Link from 'next/link';
import { Card, CardContent, CardHeader, CardTitle, Grid } from '@menu-it/ui';
import { PageContainer } from '@/components/shell';

export default function StaffManagementPage() {
  return (
    <PageContainer
      title="Staff & Invitations"
      description="Invite team members, assign roles, and manage branch memberships."
      actions={
        <Link href="/dashboard/organizations" className="primary-button">
          Manage Organization Members
        </Link>
      }
    >
      <Grid minColumnWidth="280px" gap="md">
        <Link href="/dashboard/organizations">
          <Card>
            <CardHeader>
              <CardTitle>Organization Members &amp; Invitations</CardTitle>
            </CardHeader>
            <CardContent>
              <p
                style={{ margin: 0, color: 'var(--muted-foreground)', fontSize: 'var(--text-sm)' }}
              >
                Select an organization to send invitations, review pending tokens, and update member
                roles.
              </p>
            </CardContent>
          </Card>
        </Link>
        <Link href="/settings/roles">
          <Card>
            <CardHeader>
              <CardTitle>Configurable Roles &amp; Permissions</CardTitle>
            </CardHeader>
            <CardContent>
              <p
                style={{ margin: 0, color: 'var(--muted-foreground)', fontSize: 'var(--text-sm)' }}
              >
                Create custom organization, restaurant, or branch roles and assign fine-grained
                permissions.
              </p>
            </CardContent>
          </Card>
        </Link>
      </Grid>
    </PageContainer>
  );
}
