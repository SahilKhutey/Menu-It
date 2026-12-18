'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  EmptyState,
  Input,
  Select,
  Stack,
} from '@menu-it/ui';

export interface PublishedRestaurantItem {
  public_slug: string;
  published_at?: string | null;
  display_name?: string | null;
  short_description?: string | null;
  cuisine_type?: string | null;
  price_range?: string | null;
  enabled_services?: string[];
}

export function PublicRestaurantsDirectoryClient({
  restaurants,
}: {
  restaurants: PublishedRestaurantItem[];
}) {
  const [query, setQuery] = useState('');
  const [cuisineFilter, setCuisineFilter] = useState('ALL');
  const [serviceFilter, setServiceFilter] = useState('ALL');

  const cuisines = useMemo(() => {
    const set = new Set<string>();
    for (const r of restaurants) {
      if (r.cuisine_type?.trim()) {
        set.add(r.cuisine_type.trim());
      }
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [restaurants]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return restaurants.filter((item) => {
      if (cuisineFilter !== 'ALL' && (item.cuisine_type ?? '').trim() !== cuisineFilter) {
        return false;
      }
      if (serviceFilter !== 'ALL') {
        const services = (item.enabled_services ?? []).map((s) => s.toUpperCase());
        if (!services.includes(serviceFilter)) {
          return false;
        }
      }
      if (!q) return true;
      const haystack = [
        item.display_name ?? '',
        item.public_slug,
        item.short_description ?? '',
        item.cuisine_type ?? '',
      ]
        .join(' ')
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [restaurants, query, cuisineFilter, serviceFilter]);

  const hasActiveFilters =
    query.trim().length > 0 || cuisineFilter !== 'ALL' || serviceFilter !== 'ALL';

  if (restaurants.length === 0) {
    return (
      <EmptyState
        title="No Published Restaurants Yet"
        description="Public restaurant storefronts and digital QR menus will appear here once a restaurant publishes its menu."
        action={
          <Link href="/" className="primary-button">
            Back to Home
          </Link>
        }
      />
    );
  }

  return (
    <Stack gap="lg">
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
          gap: 12,
          alignItems: 'end',
        }}
      >
        <Input
          label="Search restaurants"
          placeholder="Name, dish style, or cuisine..."
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        {cuisines.length > 0 && (
          <Select
            label="Cuisine"
            value={cuisineFilter}
            onChange={(e) => setCuisineFilter(e.target.value)}
            options={[
              { value: 'ALL', label: 'All cuisines' },
              ...cuisines.map((c) => ({ value: c, label: c })),
            ]}
          />
        )}
        <Select
          label="Service"
          value={serviceFilter}
          onChange={(e) => setServiceFilter(e.target.value)}
          options={[
            { value: 'ALL', label: 'All services' },
            { value: 'DINE_IN', label: 'Dine In' },
            { value: 'TAKEAWAY', label: 'Takeaway' },
            { value: 'DELIVERY', label: 'Delivery' },
          ]}
        />
        {hasActiveFilters && (
          <Button
            variant="outline"
            onClick={() => {
              setQuery('');
              setCuisineFilter('ALL');
              setServiceFilter('ALL');
            }}
          >
            Clear filters
          </Button>
        )}
      </div>

      <p style={{ margin: 0, fontSize: 13, color: 'var(--muted-foreground)' }}>
        Showing {filtered.length} of {restaurants.length} published restaurant
        {restaurants.length === 1 ? '' : 's'}
      </p>

      {filtered.length === 0 ? (
        <EmptyState
          title="No matching restaurants"
          description="Try clearing your search or selecting a different cuisine or service filter."
          action={
            <Button
              variant="outline"
              onClick={() => {
                setQuery('');
                setCuisineFilter('ALL');
                setServiceFilter('ALL');
              }}
            >
              Reset filters
            </Button>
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
          {filtered.map((item) => (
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
  );
}
