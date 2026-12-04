'use client';
import { use } from 'react';
import { Card, CardContent, CardHeader, CardTitle, Stack } from '@menu-it/ui';
import { PageContainer } from '@/components/shell';

export default function RestaurantBranchOverridesPage(props: {
  params: Promise<{ restaurantId: string }>;
}) {
  const params = use(props.params);
  return (
    <PageContainer
      title="Branch Configuration Overrides"
      description="Review how branch locations inherit or override restaurant-wide settings."
      breadcrumbs={[
        { label: 'Settings', href: `/dashboard/restaurants/${params.restaurantId}/settings` },
        { label: 'Branch Overrides' },
      ]}
    >
      <Card>
        <CardHeader>
          <CardTitle>Inheritance &amp; Override Behavior</CardTitle>
        </CardHeader>
        <CardContent>
          <Stack gap="sm">
            <p style={{ margin: 0, fontSize: 'var(--text-sm)', color: 'var(--muted-foreground)' }}>
              Restaurant <code>{params.restaurantId}</code> branches inherit restaurant-wide hours,
              service modes, and operational preferences unless explicit overrides are configured
              via <code>/api/v1/branches/:branchId/configuration</code>.
            </p>
            <p style={{ margin: 0, fontSize: 'var(--text-sm)', color: 'var(--muted-foreground)' }}>
              Explicitly disabling a service (for example setting <code>DELIVERY: false</code>)
              prevents inheritance from the parent restaurant configuration.
            </p>
          </Stack>
        </CardContent>
      </Card>
    </PageContainer>
  );
}
