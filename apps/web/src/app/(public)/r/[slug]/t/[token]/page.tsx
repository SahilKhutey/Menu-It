import { redirect } from 'next/navigation';
import { apiConfig } from '@/config/api.config';

export default async function PublicTableQRRedirectPage(props: {
  params: Promise<{ slug: string; token: string }>;
}) {
  const params = await props.params;
  let branchSlug = '';
  let tableCode = '';

  try {
    const res = await fetch(
      `${apiConfig.baseUrl}/public/r/${encodeURIComponent(params.slug)}/t/${encodeURIComponent(params.token)}`,
      { cache: 'no-store' },
    );
    if (res.ok) {
      const json = await res.json();
      branchSlug = json?.data?.branch_slug || '';
      tableCode = json?.data?.table_code || '';
    }
  } catch {
    // Fallback to restaurant menu even if lookup fails
  }

  const query = new URLSearchParams();
  if (branchSlug) query.set('branch', branchSlug);
  if (tableCode) query.set('table', tableCode);
  const qs = query.toString();
  redirect(`/restaurants/${encodeURIComponent(params.slug)}${qs ? `?${qs}` : ''}`);
}
