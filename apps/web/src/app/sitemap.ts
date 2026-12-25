import type { MetadataRoute } from 'next';
import { apiConfig } from '@/config/api.config';

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const siteUrl = (process.env.NEXT_PUBLIC_SITE_URL || 'http://localhost:3000').replace(/\/+$/, '');
  const baseEntries: MetadataRoute.Sitemap = [
    { url: `${siteUrl}/`, lastModified: new Date(), changeFrequency: 'weekly', priority: 1 },
    {
      url: `${siteUrl}/about`,
      lastModified: new Date(),
      changeFrequency: 'monthly',
      priority: 0.6,
    },
    {
      url: `${siteUrl}/privacy`,
      lastModified: new Date(),
      changeFrequency: 'yearly',
      priority: 0.3,
    },
    {
      url: `${siteUrl}/terms`,
      lastModified: new Date(),
      changeFrequency: 'yearly',
      priority: 0.3,
    },
    {
      url: `${siteUrl}/restaurants`,
      lastModified: new Date(),
      changeFrequency: 'daily',
      priority: 0.8,
    },
  ];

  try {
    const res = await fetch(`${apiConfig.baseUrl}/public/sitemap/restaurants`, {
      next: { revalidate: 300 },
    });
    if (!res.ok) return baseEntries;
    const json = await res.json();
    const items =
      (json?.data as Array<{ public_slug: string; published_at?: string | null }>) ?? [];
    for (const item of items) {
      baseEntries.push({
        url: `${siteUrl}/restaurants/${encodeURIComponent(item.public_slug)}`,
        lastModified: item.published_at ? new Date(item.published_at) : new Date(),
        changeFrequency: 'daily',
        priority: 0.9,
      });
    }
  } catch {
    // Return static entries if API is unreachable during build
  }

  return baseEntries;
}
