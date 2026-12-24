import { Alert, Container, Stack } from '@menu-it/ui';
import { PublicLayout } from '@/components/layout';
import {
  PublicRestaurantsDirectoryClient,
  type PublishedRestaurantItem,
} from '@/components/public/PublicRestaurantsDirectoryClient';
import { apiConfig } from '@/config/api.config';

async function fetchPublishedRestaurants(): Promise<{
  restaurants: PublishedRestaurantItem[];
  error: string | null;
}> {
  try {
    const res = await fetch(`${apiConfig.baseUrl}/public/sitemap/restaurants`, {
      cache: 'no-store',
    });
    if (!res.ok) {
      return {
        restaurants: [],
        error: `Unable to load restaurants right now (HTTP ${res.status}). Please try again shortly.`,
      };
    }
    const json = await res.json();
    return {
      restaurants: Array.isArray(json?.data) ? (json.data as PublishedRestaurantItem[]) : [],
      error: null,
    };
  } catch {
    return {
      restaurants: [],
      error: 'Unable to reach the restaurant directory service. Please refresh to try again.',
    };
  }
}

export default async function PublicRestaurantsPage() {
  const { restaurants, error } = await fetchPublishedRestaurants();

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
          {error ? (
            <Alert variant="destructive" title="Directory unavailable">
              {error}
            </Alert>
          ) : (
            <PublicRestaurantsDirectoryClient restaurants={restaurants} />
          )}
        </Stack>
      </Container>
    </PublicLayout>
  );
}
