import Link from 'next/link';
import { Badge, Card, CardContent, CardHeader, CardTitle, Container } from '@menu-it/ui';
import { PublicLayout } from '@/components/layout';
import { apiConfig } from '@/config/api.config';

interface PublicRestaurantSnapshot {
  public_name?: string;
  description?: string | null;
  public_slug?: string;
  branding?: {
    primary_color?: string;
    background_color?: string;
    text_color?: string;
    font_family?: string;
  };
}

async function fetchPublicRestaurant(slug: string): Promise<PublicRestaurantSnapshot | null> {
  try {
    const res = await fetch(`${apiConfig.baseUrl}/public/restaurants/${encodeURIComponent(slug)}`, {
      cache: 'no-store',
    });
    if (!res.ok) return null;
    const json = await res.json();
    return (json?.data as PublicRestaurantSnapshot) ?? null;
  } catch {
    return null;
  }
}

export default async function PublicRestaurantStorefrontPage({
  params,
}: {
  params: { slug: string };
}) {
  const snapshot = await fetchPublicRestaurant(params.slug);

  if (!snapshot) {
    return (
      <PublicLayout>
        <Container size="md" style={{ padding: '48px 24px' }}>
          <Card>
            <CardHeader>
              <CardTitle>Restaurant Not Published</CardTitle>
            </CardHeader>
            <CardContent>
              <p style={{ color: 'var(--muted-foreground)' }}>
                No published public menu was found for <strong>{params.slug}</strong>.
              </p>
              <Link href="/restaurants" className="primary-button">
                Browse restaurants
              </Link>
            </CardContent>
          </Card>
        </Container>
      </PublicLayout>
    );
  }

  return (
    <PublicLayout>
      <div
        className="restaurant-theme"
        style={{
          backgroundColor: snapshot.branding?.background_color ?? 'var(--background)',
          color: snapshot.branding?.text_color ?? 'var(--foreground)',
          fontFamily: snapshot.branding?.font_family ?? 'var(--font-sans)',
          padding: '48px 24px',
        }}
      >
        <Container size="lg">
          <Badge variant="primary">Published Menu</Badge>
          <h1 style={{ margin: '12px 0 8px' }}>{snapshot.public_name ?? params.slug}</h1>
          {snapshot.description && (
            <p style={{ maxWidth: '640px', opacity: 0.85 }}>{snapshot.description}</p>
          )}
        </Container>
      </div>
    </PublicLayout>
  );
}
