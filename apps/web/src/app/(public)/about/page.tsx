import Link from 'next/link';
import { Card, CardContent, CardHeader, CardTitle, Container } from '@menu-it/ui';
import { PublicLayout } from '@/components/layout';

export default function AboutPage() {
  return (
    <PublicLayout>
      <Container size="md" style={{ padding: '48px 24px' }}>
        <Card>
          <CardHeader>
            <CardTitle>About Menu-It</CardTitle>
          </CardHeader>
          <CardContent>
            <p style={{ color: 'var(--muted-foreground)', lineHeight: 1.6 }}>
              Menu-It is a multi-tenant hospitality operations and digital menu platform designed
              for restaurants, multi-branch groups, and modern dining experiences.
            </p>
            <div style={{ marginTop: '20px' }}>
              <Link href="/dashboard/organizations" className="primary-button">
                Go to Dashboard
              </Link>
            </div>
          </CardContent>
        </Card>
      </Container>
    </PublicLayout>
  );
}
