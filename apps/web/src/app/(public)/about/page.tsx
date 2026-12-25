import Link from 'next/link';
import { Badge, Card, CardContent, CardHeader, CardTitle, Container, Stack } from '@menu-it/ui';
import { PublicLayout } from '@/components/layout';

export default function AboutPage() {
  return (
    <PublicLayout>
      <Container size="md" style={{ padding: '48px 24px' }}>
        <Stack gap="lg">
          <div>
            <Badge variant="primary" style={{ marginBottom: 12 }}>
              MENU-IT PLATFORM
            </Badge>
            <h1 style={{ margin: '0 0 8px', fontSize: '2rem' }}>About Menu-It</h1>
            <p style={{ margin: 0, color: 'var(--muted-foreground)', lineHeight: 1.65 }}>
              Menu-It is a multi-tenant digital menu, QR ordering, and hospitality operations
              platform built for independent restaurants, multi-branch groups, and self-hosted
              deployments.
            </p>
          </div>

          <Card>
            <CardHeader>
              <CardTitle>What You Can Run Today</CardTitle>
            </CardHeader>
            <CardContent>
              <ul style={{ margin: 0, paddingLeft: 20, lineHeight: 1.8 }}>
                <li>
                  Branded mobile-first QR menus with live availability, variants, and add-ons.
                </li>
                <li>
                  Contactless dine-in, takeaway, and delivery ordering with live receipt tracking.
                </li>
                <li>
                  Automatic Kitchen Display (KDS) tickets, station routing, timers, and sound
                  alerts.
                </li>
                <li>
                  Floor plans, table QR links, reservations, no-show tracking, and dining sessions.
                </li>
                <li>
                  In-app order notifications, custom RBAC roles, analytics, and CSV/XLSX/PDF
                  exports.
                </li>
                <li>
                  Finance dashboard with shift closeout CSV export, print summary, and refund
                  approvals.
                </li>
              </ul>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Self-Hosted Deployment</CardTitle>
            </CardHeader>
            <CardContent>
              <Stack gap="md">
                <p style={{ margin: 0, color: 'var(--muted-foreground)', lineHeight: 1.65 }}>
                  Run the identical application stack on your own server using Docker Compose with
                  PostgreSQL Row-Level Security, Redis, an isolated outbox/webhook worker,
                  S3-compatible object storage (or local volumes for single-host pilots), and SMTP
                  email delivery.
                </p>
                <div
                  style={{
                    padding: 14,
                    borderRadius: 8,
                    border: '1px solid var(--border)',
                    fontFamily: 'monospace',
                    fontSize: 13,
                    overflowX: 'auto',
                  }}
                >
                  <div>cp deployment/.env.example .env</div>
                  <div>docker compose -f deployment/docker-compose.yml up -d --build</div>
                  <div>
                    docker compose -f deployment/docker-compose.yml exec -T api alembic upgrade head
                  </div>
                </div>
                <p style={{ margin: 0, fontSize: 13, color: 'var(--muted-foreground)' }}>
                  Operational scripts for automated installation, database/media backups, recovery,
                  and health inspection live in <code>deployment/scripts/</code>.
                </p>
              </Stack>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Security &amp; Reliability</CardTitle>
            </CardHeader>
            <CardContent>
              <ul style={{ margin: 0, paddingLeft: 20, lineHeight: 1.8 }}>
                <li>
                  PostgreSQL Row-Level Security enforces tenant isolation at the database layer.
                </li>
                <li>Immutable published menu snapshots keep printed QR codes fast and stable.</li>
                <li>
                  Encrypted integration secrets, HMAC-signed outbound webhooks, and audit events.
                </li>
                <li>
                  Rate limiting and explicit production startup checks for secrets and adapters.
                </li>
              </ul>
            </CardContent>
          </Card>

          <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
            <Link href="/register" className="primary-button">
              Create Pilot Account
            </Link>
            <Link href="/restaurants/pilot-bistro" className="secondary-button">
              Try Live Demo Menu
            </Link>
            <Link href="/restaurants" className="secondary-button">
              Explore Restaurants
            </Link>
          </div>
        </Stack>
      </Container>
    </PublicLayout>
  );
}
