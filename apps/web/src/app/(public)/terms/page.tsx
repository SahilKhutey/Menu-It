import type { Metadata } from 'next';
import Link from 'next/link';
import { Card, CardContent, CardHeader, CardTitle, Container, Stack } from '@menu-it/ui';
import { PublicLayout } from '@/components/layout';

export const metadata: Metadata = {
  title: 'Terms of Service | Menu-It',
  description:
    'Baseline service terms for Menu-It digital menu, QR ordering, and hospitality deployments.',
};

export default function TermsPage() {
  return (
    <PublicLayout>
      <Container size="md" style={{ padding: '48px 24px' }}>
        <Stack gap="lg">
          <div>
            <h1 style={{ margin: '0 0 8px', fontSize: '2rem' }}>Terms of Service</h1>
            <p style={{ margin: 0, color: 'var(--muted-foreground)', lineHeight: 1.65 }}>
              Template notice for pilot deployments — review and finalize with legal counsel before
              accepting paying subscribers or processing live online payments.
            </p>
          </div>

          <Card>
            <CardHeader>
              <CardTitle>Restaurant Responsibilities</CardTitle>
            </CardHeader>
            <CardContent>
              <ul style={{ margin: 0, paddingLeft: 20, lineHeight: 1.8 }}>
                <li>
                  Restaurants are responsible for accurate dish descriptions, prices, tax rates,
                  allergen disclosures, and FSSAI / dietary classifications displayed to diners.
                </li>
                <li>
                  Operators must safeguard login credentials, assign appropriate staff roles, and
                  promptly revoke access for departing team members.
                </li>
                <li>
                  Uploaded images and menu text must not infringe third-party intellectual property
                  or contain unlawful content.
                </li>
              </ul>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Acceptable Use &amp; Availability</CardTitle>
            </CardHeader>
            <CardContent>
              <p style={{ margin: 0, color: 'var(--muted-foreground)', lineHeight: 1.65 }}>
                Attempts to bypass tenant isolation, probe unauthorized endpoints, or disrupt
                service availability are prohibited. Published menu snapshots are designed for fast
                read access, but pilot deployments should retain a printed backup menu during
                initial onboarding.
              </p>
            </CardContent>
          </Card>

          <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
            <Link href="/privacy" className="secondary-button">
              Privacy Policy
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
