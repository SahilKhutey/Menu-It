import { redirect } from 'next/navigation';
import { apiConfig } from '@/config/api.config';

export default async function ShortRestaurantRedirectPage(props: {
  params: Promise<{ slug: string }>;
  searchParams?: Promise<{
    branch?: string;
    table?: string;
    tableId?: string;
    session?: string;
    qr?: string;
  }>;
}) {
  const searchParams = await props.searchParams;
  const params = await props.params;
  const query = new URLSearchParams();
  if (searchParams?.qr) {
    try {
      const res = await fetch(
        `${apiConfig.baseUrl}/public/qr/${encodeURIComponent(searchParams.qr)}`,
        {
          cache: 'no-store',
        },
      );
      if (!res.ok) {
        query.set('qrError', res.status === 404 ? 'invalid' : 'unavailable');
      }
    } catch {
      query.set('qrError', 'unavailable');
    }
  }

  if (searchParams?.branch) query.set('branch', searchParams.branch);
  if (searchParams?.table) query.set('table', searchParams.table);
  if (searchParams?.tableId) query.set('tableId', searchParams.tableId);
  if (searchParams?.session) query.set('session', searchParams.session);
  const qs = query.toString();
  redirect(`/restaurants/${encodeURIComponent(params.slug)}${qs ? `?${qs}` : ''}`);
}
