import Link from 'next/link';
import {
  Badge,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  Container,
  EmptyState,
  Stack,
} from '@menu-it/ui';
import { PublicLayout } from '@/components/layout';
import { apiConfig } from '@/config/api.config';

interface PublishedRestaurantItem {
  public_slug: string;
  published_at?: string | null;
  display_name?: string | null;
  short_description?: string | null;
  cuisine_type?: string | null;
  price_range?: string | null;
  enabled_services?: string[];
}

async function fetchPublishedRestaurants(): Promise<PublishedRestaurantItem[]> {
  try {
    const res = await fetch(`${apiConfig.baseUrl}/public/sitemap/restaurants`, {
      cache: 'no-store',
    });
    if (!res.ok) return [];
    const json = await res.json();
    return Array.isArray(json?.data) ? (json.data as PublishedRestaurantItem[]) : [];
  } catch {
    return [];
  }
}

export default async function PublicRestaurantsPage() {
  const restaurants = await fetchPublishedRestaurants();

  return (
    <PublicLayout>
      <Container size="lg" style={{ padding: '48px 24px' }}>
        <Stack gap="lg">
          <div>
            <h1 style={{ margin: '0 0 8px', fontSize: '2rem' }}>Restaurant Directory</h1>
            <p style={{ margin: 0, color: 'var(--muted-foreground)' }}>
              Browse published digital menus and order directly from participating restaurants.
            </p>
          </div>

          {restaurants.length === 0 ? (
            <EmptyState
              title="No Published Restaurants Yet"
              description="Public restaurant storefronts and digital QR menus will appear here once a restaurant publishes its menu."
              action={
                <Link href="/dashboard/organizations" className="primary-button">
                  Open Workspace
                </Link>
              }
            />
          ) : (
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))',
                gap: '20px',
              }}
            >
              {restaurants.map((item) => (
                <Card key={item.public_slug}>
                  <CardHeader>
                    <div
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        gap: 8,
                        flexWrap: 'wrap',
                      }}
                    >
                      <CardTitle>{item.display_name || item.public_slug}</CardTitle>
                      <Badge variant="success">Published</Badge>
                    </div>
                    {(item.cuisine_type || item.price_range) && (
                      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 6 }}>
                        {item.cuisine_type && <Badge variant="outline">{item.cuisine_type}</Badge>}
                        {item.price_range && <Badge variant="outline">{item.price_range}</Badge>}
                      </div>
                    )}
                  </CardHeader>
                  <CardContent>
                    <Stack gap="md">
                      {item.short_description && (
                        <p style={{ margin: 0, fontSize: 14, color: 'var(--muted-foreground)' }}>
                          {item.short_description}
                        </p>
                      )}
                      {(item.enabled_services ?? []).length > 0 && (
                        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                          {(item.enabled_services ?? []).map((svc) => (
                            <Badge key={svc} variant="outline" size="sm">
                              {svc.replace(/_/g, ' ')}
                            </Badge>
                          ))}
                        </div>
                      )}
                      {item.published_at && (
                        <p style={{ margin: 0, fontSize: 13, color: 'var(--muted-foreground)' }}>
                          Updated {new Date(item.published_at).toLocaleDateString()}
                        </p>
                      )}
                      <Link
                        href={`/restaurants/${encodeURIComponent(item.public_slug)}`}
                        className="primary-button"
                      >
                        View Menu
                      </Link>
                    </Stack>
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </Stack>
      </Container>
    </PublicLayout>
  );
}
