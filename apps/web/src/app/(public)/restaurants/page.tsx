import { Container, Stack } from '@menu-it/ui';
import { PublicLayout } from '@/components/layout';
import {
  PublicRestaurantsDirectoryClient,
  type PublishedRestaurantItem,
} from '@/components/public/PublicRestaurantsDirectoryClient';
import { apiConfig } from '@/config/api.config';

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
          <PublicRestaurantsDirectoryClient restaurants={restaurants} />
        </Stack>
      </Container>
    </PublicLayout>
  );
}
