import type { MetadataRoute } from 'next';

export default function robots(): MetadataRoute.Robots {
  const siteUrl = (process.env.NEXT_PUBLIC_SITE_URL || 'http://localhost:3000').replace(/\/+$/, '');
  return {
    rules: [
      {
        userAgent: '*',
        allow: ['/', '/about', '/privacy', '/terms', '/restaurants/', '/r/'],
        disallow: [
          '/dashboard/',
          '/settings/',
          '/publishing/',
          '/menus/',
          '/products/',
          '/staff/',
          '/tables/',
          '/operations/',
          '/orders/',
          '/kitchen/',
          '/finance/',
          '/billing/',
          '/analytics/',
          '/customers/',
          '/account/',
          '/platform-admin/',
          '/accept-invitation',
          '/reset-password',
          '/verify-email',
          '/api/',
        ],
      },
    ],
    sitemap: `${siteUrl}/sitemap.xml`,
  };
}
