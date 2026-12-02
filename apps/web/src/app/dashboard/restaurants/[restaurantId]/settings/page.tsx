'use client';
import { use } from 'react';

import Link from 'next/link';
import { Card, CardContent, CardHeader, CardTitle, Grid } from '@menu-it/ui';
import { PageContainer } from '@/components/shell';

const SECTIONS = [
  {
    href: 'profile',
    title: 'Profile & Identity',
    desc: 'Display name, cuisine, description, and public contacts',
  },
  {
    href: 'branding',
    title: 'Branding & Theme',
    desc: 'Logo, cover image, colors, typography, and theme preview',
  },
  {
    href: 'menu-appearance',
    title: 'Menu Appearance',
    desc: 'Layout templates, menu cards, images, and live preview',
  },
  {
    href: 'localization',
    title: 'Localization',
    desc: 'Language, locale, currency, timezone, and text direction',
  },
  {
    href: 'hours',
    title: 'Business Hours',
    desc: 'Weekly shifts, overnight hours, and holiday exceptions',
  },
  {
    href: 'services',
    title: 'Service Modes',
    desc: 'Dine-in, takeaway, pickup, delivery, and curbside',
  },
  {
    href: 'operations',
    title: 'Operational Preferences',
    desc: 'Preparation buffers, advance windows, and capacity',
  },
  {
    href: 'branches',
    title: 'Branch Overrides',
    desc: 'Local branch overrides and effective configuration',
  },
  {
    href: 'public-profile',
    title: 'Public Profile & Publishing',
    desc: 'Preview, publish, unpublish, and revision restore',
  },
];

export default function RestaurantSettingsOverviewPage(props: {
  params: Promise<{ restaurantId: string }>;
}) {
  const params = use(props.params);
  return (
    <PageContainer
      title="Restaurant Configuration"
      description={`Centralized identity, branding, hours, service modes, and public profile settings for ${params.restaurantId}.`}
      breadcrumbs={[
        { label: 'Organizations', href: '/dashboard/organizations' },
        { label: 'Restaurant Settings' },
      ]}
    >
      <Grid minColumnWidth="260px" gap="md">
        {SECTIONS.map((s) => (
          <Link
            key={s.href}
            href={`/dashboard/restaurants/${params.restaurantId}/settings/${s.href}`}
          >
            <Card>
              <CardHeader>
                <CardTitle>{s.title}</CardTitle>
              </CardHeader>
              <CardContent>
                <p
                  style={{
                    margin: 0,
                    color: 'var(--muted-foreground)',
                    fontSize: 'var(--text-sm)',
                  }}
                >
                  {s.desc}
                </p>
              </CardContent>
            </Card>
          </Link>
        ))}
      </Grid>
    </PageContainer>
  );
}
