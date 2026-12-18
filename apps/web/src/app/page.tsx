import Link from 'next/link';
import { Badge, Card, CardContent, CardHeader, CardTitle, Container, Stack } from '@menu-it/ui';
import { PublicLayout } from '@/components/layout';

const LAUNCH_STEPS = [
  {
    step: '01',
    title: 'Build your menu',
    description:
      'Add categories, dishes, dietary tags, variants, add-ons, or bulk-import via CSV in minutes.',
  },
  {
    step: '02',
    title: 'Match your brand',
    description:
      'Pick a curated theme preset, set colors, fonts, logo, and cover photography with WCAG contrast checks.',
  },
  {
    step: '03',
    title: 'Print table QR codes',
    description:
      'Publish an immutable menu version, download crisp SVG or PNG QR cards, and update prices without reprinting.',
  },
  {
    step: '04',
    title: 'Accept orders & cook',
    description:
      'Diners order with zero app install or login. Accepted orders flow straight into the live Kitchen Display.',
  },
];

const CAPABILITIES = [
  {
    title: 'Instant Mobile QR Menus',
    description:
      'Fast, mobile-first menus with category navigation, search, allergens, FSSAI dietary labels, and real-time availability.',
  },
  {
    title: 'Live Order Board & Auto-KDS',
    description:
      'Handle dine-in, takeaway, and delivery queues in one view. Accepting an order routes tickets directly to kitchen stations.',
  },
  {
    title: 'Multi-Branch Governance',
    description:
      'Run multiple outlets under one organization with branch-specific menus, hours, phone overrides, and custom RBAC roles.',
  },
  {
    title: 'Floor Plan & Reservations',
    description:
      'Track table availability, seat walk-ins, assign opaque table QR links, and confirm or check in reservations live.',
  },
  {
    title: 'Analytics & Real Exports',
    description:
      'Monitor scans, sales, and order volume with real CSV, Excel (XLSX), and PDF report exports plus HMAC-signed webhooks.',
  },
  {
    title: 'Tenant-Isolated Architecture',
    description:
      'PostgreSQL Row-Level Security, encrypted integration secrets, audit logs, and standalone outbox worker reliability.',
  },
];

const FAQS = [
  {
    q: 'Do customers need to download an app or create an account?',
    a: 'No. Guests scan your table or storefront QR code and immediately browse your menu, place orders, and track preparation status in any mobile browser.',
  },
  {
    q: 'Do I have to reprint QR codes when prices or dishes change?',
    a: 'Never. Printed QR codes stay permanently linked to your restaurant and table while you publish updated versions or mark items out of stock in real time.',
  },
  {
    q: 'Can we run Menu-It on our own servers?',
    a: 'Yes. The identical codebase supports managed cloud pilot hosting and a self-hosted Docker Compose deployment with PostgreSQL, Redis, and S3-compatible media storage.',
  },
  {
    q: 'How does kitchen routing work?',
    a: 'Accepting an order (or enabling auto-accept) automatically creates a kitchen ticket and routes each item by product or category to the right prep station.',
  },
];

export default function HomePage() {
  return (
    <PublicLayout
      headerSlot={
        <>
          <nav className="desktop-navigation" aria-label="Main navigation">
            <Link href="/">Home</Link>
            <Link href="/restaurants">Restaurants</Link>
            <Link href="/restaurants/pilot-bistro">Live Demo</Link>
            <Link href="/about">About</Link>
          </nav>
          <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
            <Link href="/login" style={{ fontSize: 14, fontWeight: 600 }}>
              Sign in
            </Link>
            <Link href="/register" className="header-action">
              Get started
            </Link>
          </div>
        </>
      }
    >
      <section className="hero" style={{ paddingTop: 72, paddingBottom: 64 }}>
        <div className="hero-content">
          <Badge variant="primary" style={{ marginBottom: 16 }}>
            DIGITAL MENU · QR ORDERING · KITCHEN DISPLAY
          </Badge>
          <h1>
            Your restaurant menu, <br /> live on every table.
          </h1>
          <p>
            Turn paper menus into branded QR storefronts with live availability, table ordering,
            automatic kitchen tickets, and multi-branch control—without forcing guests to download
            an app.
          </p>
          <div className="hero-actions">
            <Link href="/register" className="primary-button">
              Get started
            </Link>
            <Link href="/restaurants/pilot-bistro" className="secondary-button">
              Try live demo menu
            </Link>
            <Link href="/restaurants" className="secondary-button">
              Explore restaurants
            </Link>
          </div>
          <p style={{ marginTop: 18, fontSize: 13 }}>
            No credit card needed for pilot setup · Works on iOS &amp; Android browsers · Instant
            rollback
          </p>
        </div>
      </section>

      <Container size="lg" style={{ padding: '40px 24px 64px' }}>
        <Stack gap="xl">
          <section aria-labelledby="how-it-works-heading">
            <div style={{ marginBottom: 24 }}>
              <span className="eyebrow">HOW IT WORKS</span>
              <h2
                id="how-it-works-heading"
                style={{ margin: '8px 0 8px', fontSize: 'clamp(1.6rem, 3vw, 2.2rem)' }}
              >
                From paper menu to live orders in four steps
              </h2>
              <p style={{ margin: 0, color: 'var(--muted-foreground)', maxWidth: 640 }}>
                Designed for independent cafes, bistros, and multi-branch hospitality teams—zero
                developer intervention required for daily menu updates.
              </p>
            </div>
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
                gap: 16,
              }}
            >
              {LAUNCH_STEPS.map((item) => (
                <Card key={item.step}>
                  <CardHeader>
                    <Badge variant="outline" style={{ width: 'fit-content', marginBottom: 8 }}>
                      STEP {item.step}
                    </Badge>
                    <CardTitle>{item.title}</CardTitle>
                  </CardHeader>
                  <CardContent style={{ color: 'var(--muted-foreground)', lineHeight: 1.6 }}>
                    {item.description}
                  </CardContent>
                </Card>
              ))}
            </div>
          </section>

          <section aria-labelledby="platform-capabilities-heading">
            <div style={{ marginBottom: 24 }}>
              <span className="eyebrow">PLATFORM CAPABILITIES</span>
              <h2
                id="platform-capabilities-heading"
                style={{ margin: '8px 0 8px', fontSize: 'clamp(1.6rem, 3vw, 2.2rem)' }}
              >
                Built for real front-of-house and kitchen workflows
              </h2>
            </div>
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))',
                gap: 20,
              }}
            >
              {CAPABILITIES.map((cap) => (
                <Card key={cap.title}>
                  <CardHeader>
                    <CardTitle>{cap.title}</CardTitle>
                  </CardHeader>
                  <CardContent style={{ color: 'var(--muted-foreground)', lineHeight: 1.6 }}>
                    {cap.description}
                  </CardContent>
                </Card>
              ))}
            </div>
          </section>

          <section aria-labelledby="deployment-options-heading">
            <div style={{ marginBottom: 24 }}>
              <span className="eyebrow">DEPLOYMENT OPTIONS</span>
              <h2
                id="deployment-options-heading"
                style={{ margin: '8px 0 8px', fontSize: 'clamp(1.6rem, 3vw, 2.2rem)' }}
              >
                Launch your pilot the way you operate
              </h2>
            </div>
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))',
                gap: 20,
              }}
            >
              <Card>
                <CardHeader>
                  <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
                    <CardTitle>Managed Cloud Pilot</CardTitle>
                    <Badge variant="success">Recommended</Badge>
                  </div>
                </CardHeader>
                <CardContent>
                  <Stack gap="sm">
                    <p style={{ margin: 0, color: 'var(--muted-foreground)', lineHeight: 1.6 }}>
                      Ideal for single venues and early pilot groups that want instant onboarding
                      with zero server maintenance.
                    </p>
                    <ul
                      style={{
                        margin: '4px 0 12px',
                        paddingLeft: 18,
                        color: 'var(--muted-foreground)',
                        lineHeight: 1.8,
                        fontSize: 14,
                      }}
                    >
                      <li>Unlimited menu updates and instant version rollback</li>
                      <li>Printable SVG/PNG table QR cards</li>
                      <li>Live order board, kitchen display, and floor sessions</li>
                    </ul>
                    <Link href="/register" className="primary-button">
                      Create pilot account
                    </Link>
                  </Stack>
                </CardContent>
              </Card>
              <Card>
                <CardHeader>
                  <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
                    <CardTitle>Self-Hosted Appliance</CardTitle>
                    <Badge variant="outline">Docker</Badge>
                  </div>
                </CardHeader>
                <CardContent>
                  <Stack gap="sm">
                    <p style={{ margin: 0, color: 'var(--muted-foreground)', lineHeight: 1.6 }}>
                      Run the exact same application stack on your own infrastructure with full
                      control over database backups and media storage.
                    </p>
                    <ul
                      style={{
                        margin: '4px 0 12px',
                        paddingLeft: 18,
                        color: 'var(--muted-foreground)',
                        lineHeight: 1.8,
                        fontSize: 14,
                      }}
                    >
                      <li>PostgreSQL, Redis, API, outbox worker, web &amp; admin containers</li>
                      <li>S3-compatible object storage and SMTP email adapters</li>
                      <li>Automated backup, restore, and smoke-test scripts</li>
                    </ul>
                    <Link href="/about" className="secondary-button">
                      Learn about self-hosting
                    </Link>
                  </Stack>
                </CardContent>
              </Card>
            </div>
          </section>

          <section aria-labelledby="faq-heading">
            <div style={{ marginBottom: 20 }}>
              <span className="eyebrow">FAQ</span>
              <h2
                id="faq-heading"
                style={{ margin: '8px 0 0', fontSize: 'clamp(1.5rem, 2.8vw, 2rem)' }}
              >
                Common questions from operators
              </h2>
            </div>
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))',
                gap: 16,
              }}
            >
              {FAQS.map((faq) => (
                <Card key={faq.q}>
                  <CardHeader>
                    <CardTitle style={{ fontSize: '1rem' }}>{faq.q}</CardTitle>
                  </CardHeader>
                  <CardContent style={{ color: 'var(--muted-foreground)', lineHeight: 1.6 }}>
                    {faq.a}
                  </CardContent>
                </Card>
              ))}
            </div>
          </section>

          <Card>
            <CardContent
              style={{
                padding: '32px 24px',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                gap: 20,
                flexWrap: 'wrap',
              }}
            >
              <div>
                <h2 style={{ margin: '0 0 6px', fontSize: '1.5rem' }}>
                  Ready to publish your digital menu?
                </h2>
                <p style={{ margin: 0, color: 'var(--muted-foreground)' }}>
                  Launch your storefront and print your first table QR card today.
                </p>
              </div>
              <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
                <Link href="/register" className="primary-button">
                  Start now
                </Link>
                <Link href="/restaurants/pilot-bistro" className="secondary-button">
                  View sample menu
                </Link>
              </div>
            </CardContent>
          </Card>
        </Stack>
      </Container>
    </PublicLayout>
  );
}
