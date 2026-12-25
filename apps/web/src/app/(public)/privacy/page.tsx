import type { Metadata } from 'next';
import Link from 'next/link';
import { Card, CardContent, CardHeader, CardTitle, Container, Stack } from '@menu-it/ui';
import { PublicLayout } from '@/components/layout';

export const metadata: Metadata = {
  title: 'Privacy Policy | Menu-It',
  description:
    'How Menu-It handles restaurant operator and diner data across digital menus and QR ordering.',
};

export default function PrivacyPage() {
  return (
    <PublicLayout>
      <Container size="md" style={{ padding: '48px 24px' }}>
        <Stack gap="lg">
          <div>
            <h1 style={{ margin: '0 0 8px', fontSize: '2rem' }}>Privacy Policy</h1>
            <p style={{ margin: 0, color: 'var(--muted-foreground)', lineHeight: 1.65 }}>
              Template notice for pilot deployments — replace bracketed operator details and
              complete legal review (including India DPDP Act / applicable privacy laws) prior to
              commercial launch.
            </p>
          </div>

          <Card>
            <CardHeader>
              <CardTitle>Data We Process</CardTitle>
            </CardHeader>
            <CardContent>
              <ul style={{ margin: 0, paddingLeft: 20, lineHeight: 1.8 }}>
                <li>
                  <strong>Restaurant Operators:</strong> Account name, email, authentication session
                  records, organization/restaurant configuration, menu content, and uploaded media.
                </li>
                <li>
                  <strong>Diners:</strong> Viewing published QR menus requires no login. When
                  ordering, reservations, reviews, or loyalty features are enabled, contact details
                  and order records are processed solely to fulfill the restaurant&apos;s service.
                </li>
                <li>
                  <strong>Analytics &amp; Security:</strong> Aggregated menu view/QR scan counters
                  and security audit logs (rate limiting, request correlation, and abuse
                  prevention).
                </li>
              </ul>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Multi-Tenant Isolation &amp; Retention</CardTitle>
            </CardHeader>
            <CardContent>
              <p style={{ margin: 0, color: 'var(--muted-foreground)', lineHeight: 1.65 }}>
                Tenant data is isolated via application authorization checks and PostgreSQL
                Row-Level Security. Export and deletion requests can be submitted through the
                authenticated account/compliance controls or via the restaurant&apos;s designated
                privacy contact.
              </p>
            </CardContent>
          </Card>

          <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
            <Link href="/terms" className="secondary-button">
              Terms of Service
            </Link>
            <Link href="/about" className="secondary-button">
              About Menu-It
            </Link>
          </div>
        </Stack>
      </Container>
    </PublicLayout>
  );
}
