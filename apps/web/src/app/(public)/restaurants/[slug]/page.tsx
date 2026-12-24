import type { Metadata } from 'next';
import Link from 'next/link';
import { Card, CardContent, CardHeader, CardTitle, Container } from '@menu-it/ui';
import { PublicLayout } from '@/components/layout';
import {
  PublicStorefrontClient,
  type PublicStorefrontData,
} from '@/components/public/PublicStorefrontClient';
import { apiConfig } from '@/config/api.config';
import { resolveMediaUrl } from '@/lib/format';

async function fetchStorefront(
  slug: string,
  branch?: string,
): Promise<PublicStorefrontData | null> {
  try {
    const query = branch ? `?branch=${encodeURIComponent(branch)}` : '';
    const res = await fetch(
      `${apiConfig.baseUrl}/public/storefront/${encodeURIComponent(slug)}${query}`,
      { cache: 'no-store' },
    );
    if (res.ok) {
      const json = await res.json();
      if (json?.data) return json.data as PublicStorefrontData;
    }
    // Fallback to separate Phase 04/05 endpoints if unified endpoint unavailable
    const [profileRes, menusRes] = await Promise.all([
      fetch(`${apiConfig.baseUrl}/public/restaurants/${encodeURIComponent(slug)}`, {
        cache: 'no-store',
      }),
      fetch(`${apiConfig.baseUrl}/public/restaurants/${encodeURIComponent(slug)}/menus`, {
        cache: 'no-store',
      }),
    ]);
    if (!profileRes.ok) return null;
    const profileJson = await profileRes.json();
    const menusJson = menusRes.ok ? await menusRes.json() : { data: [] };
    return {
      public_slug: slug,
      ...(profileJson?.data ?? {}),
      menus: menusJson?.data ?? [],
    } as PublicStorefrontData;
  } catch {
    return null;
  }
}

export async function generateMetadata(props: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const params = await props.params;
  const storefront = await fetchStorefront(params.slug);
  if (!storefront) {
    return {
      title: 'Restaurant Not Found | Menu-It',
      robots: { index: false, follow: false },
    };
  }
  const title = `${storefront.display_name || storefront.public_name || params.slug} — Digital Menu`;
  const description =
    storefront.short_description ||
    storefront.description ||
    `Explore the digital menu for ${storefront.display_name || params.slug}.`;
  const ogImage = resolveMediaUrl(
    storefront.branding?.cover_image_url || storefront.branding?.logo_url,
  );

  return {
    title,
    description,
    openGraph: {
      title,
      description,
      type: 'website',
      ...(ogImage ? { images: [{ url: ogImage, alt: title }] } : {}),
    },
    twitter: {
      card: 'summary_large_image',
      title,
      description,
      ...(ogImage ? { images: [ogImage] } : {}),
    },
  };
}

export default async function PublicRestaurantStorefrontPage(props: {
  params: Promise<{ slug: string }>;
  searchParams?: Promise<{ branch?: string; table?: string; tableId?: string; session?: string }>;
}) {
  const searchParams = await props.searchParams;
  const params = await props.params;
  const branchSlug = searchParams?.branch;
  const tableNumber = searchParams?.table;
  const tableId = searchParams?.tableId;
  const diningSessionId = searchParams?.session;
  const storefront = await fetchStorefront(params.slug, branchSlug);

  if (!storefront) {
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

  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL?.replace(/\/$/, '');
  const canonicalUrl = siteUrl
    ? `${siteUrl}/restaurants/${encodeURIComponent(params.slug)}`
    : undefined;
  const schemaImage = resolveMediaUrl(
    storefront.branding?.cover_image_url || storefront.branding?.logo_url,
  );
  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'Restaurant',
    name: storefront.display_name || storefront.public_name || params.slug,
    description: storefront.short_description || storefront.description || undefined,
    servesCuisine: storefront.cuisine_type || undefined,
    priceRange: storefront.price_range || undefined,
    url: canonicalUrl,
    hasMenu: canonicalUrl,
    image: schemaImage || undefined,
  };

  return (
    <PublicLayout>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(jsonLd).replace(/</g, '\\u003c'),
        }}
      />
      <PublicStorefrontClient
        storefront={storefront}
        tableNumber={tableNumber}
        tableId={tableId}
        diningSessionId={diningSessionId}
        initialBranchSlug={branchSlug}
      />
    </PublicLayout>
  );
}
