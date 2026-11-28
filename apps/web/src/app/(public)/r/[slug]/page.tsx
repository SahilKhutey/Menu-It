import { redirect } from 'next/navigation';
import { apiConfig } from '@/config/api.config';

export default async function ShortRestaurantRedirectPage({
  params,
  searchParams,
}: {
  params: { slug: string };
  searchParams?: { branch?: string; table?: string; qr?: string };
}) {
  if (searchParams?.qr) {
    try {
      await fetch(`${apiConfig.baseUrl}/public/qr/${encodeURIComponent(searchParams.qr)}`, {
        cache: 'no-store',
      });
    } catch {
      // Proceed even if analytics ping fails
    }
  }

  const query = new URLSearchParams();
  if (searchParams?.branch) query.set('branch', searchParams.branch);
  if (searchParams?.table) query.set('table', searchParams.table);
  const qs = query.toString();
  redirect(`/restaurants/${encodeURIComponent(params.slug)}${qs ? `?${qs}` : ''}`);
}
