import Link from 'next/link';
import { Card, CardContent, CardHeader, CardTitle, Container, Stack } from '@menu-it/ui';
import { PublicLayout } from '@/components/layout';

export default function AboutPage() {
  return (
    <PublicLayout>
      <Container size="md" style={{ padding: '48px 24px' }}>
        <Stack gap="lg">
          <div>
            <h1 style={{ margin: '0 0 8px', fontSize: '2rem' }}>About Menu-It</h1>
            <p style={{ margin: 0, color: 'var(--muted-foreground)', lineHeight: 1.6 }}>
              Menu-It is a multi-tenant hospitality operations and digital menu platform designed
              for restaurants, multi-branch groups, and modern dining experiences.
            </p>
          </div>

          <Card>
            <CardHeader>
              <CardTitle>Platform Capabilities</CardTitle>
            </CardHeader>
            <CardContent>
              <Stack gap="md">
                <ul style={{ margin: 0, paddingLeft: '20px', lineHeight: 1.7 }}>
                  <li>Digital QR menus with live availability, variants, and add-ons.</li>
                  <li>
                    Contactless cart, takeaway/dine-in ordering, and real-time order tracking.
                  </li>
                  <li>Kitchen Display (KDS), branch management, and multi-tenant isolation.</li>
                </ul>
                <div style={{ display: 'flex', gap: '12px', flexWrap: 'wrap' }}>
                  <Link href="/restaurants" className="primary-button">
                    Explore Restaurants
                  </Link>
                  <Link href="/dashboard/organizations" className="secondary-button">
                    Open Workspace
                  </Link>
                </div>
              </Stack>
            </CardContent>
          </Card>
        </Stack>
      </Container>
    </PublicLayout>
  );
}
