'use client';

import { useEffect, useState } from 'react';
import { Alert, Badge, Button, Card, EmptyState, Input, Select } from '@menu-it/ui';
import { PageContainer } from '@/components/shell';
import { useOptionalActiveOrganization } from '@/hooks/useActiveOrganization';
import { useOptionalAuth } from '@/hooks/useAuth';
import {
  analyticsAdminApi,
  type AnalyticsOverviewDTO,
  type BranchComparisonDTO,
  type ExportJobDTO,
  type ProductPerformanceDTO,
  type WebhookEndpointDTO,
} from '@/lib/api/analytics-admin';
import { publishingApi, type AnalyticsSummaryDTO, type QRCodeDTO } from '@/services/publishing-api';

type TabKey = 'overview' | 'engagement' | 'products' | 'branches' | 'webhooks' | 'exports';

const TAB_LABELS: Record<TabKey, string> = {
  overview: 'Overview',
  engagement: 'Menu & QR Engagement',
  products: 'Products',
  branches: 'Branches',
  webhooks: 'Webhooks',
  exports: 'Exports',
};

export default function AnalyticsModulePage() {
  const auth = useOptionalAuth();
  const orgCtx = useOptionalActiveOrganization();
  const organizationId = orgCtx?.activeOrganization?.id ?? '';
  const restaurantId = orgCtx?.selectedRestaurantId || orgCtx?.availableRestaurants?.[0]?.id || '';

  const [tab, setTab] = useState<TabKey>('overview');
  const [daysWindow, setDaysWindow] = useState('30');
  const [overview, setOverview] = useState<AnalyticsOverviewDTO | null>(null);
  const [menuSummary, setMenuSummary] = useState<AnalyticsSummaryDTO | null>(null);
  const [qrCodes, setQrCodes] = useState<QRCodeDTO[]>([]);
  const [products, setProducts] = useState<ProductPerformanceDTO[]>([]);
  const [branches, setBranches] = useState<BranchComparisonDTO[]>([]);
  const [webhooks, setWebhooks] = useState<WebhookEndpointDTO[]>([]);
  const [exportsList, setExportsList] = useState<ExportJobDTO[]>([]);
  const [hookName, setHookName] = useState('');
  const [hookUrl, setHookUrl] = useState('');
  const [actionError, setActionError] = useState<string | null>(null);

  useEffect(() => {
    if (auth && (auth.status === 'loading' || !auth.accessToken)) return;
    if (orgCtx && !orgCtx.activeOrganization?.id) return;

    let cancelled = false;
    const token = auth?.accessToken ?? '';
    const parsedDays = Number(daysWindow) || 30;

    Promise.allSettled([
      analyticsAdminApi.getOverview(),
      analyticsAdminApi.getProducts(),
      analyticsAdminApi.compareBranches(),
      analyticsAdminApi.listWebhooks(),
      analyticsAdminApi.listExports(),
      restaurantId
        ? publishingApi.getAnalyticsSummary(token, organizationId, restaurantId, parsedDays)
        : Promise.resolve(null),
      restaurantId
        ? publishingApi.listQrCodes(token, organizationId, restaurantId)
        : Promise.resolve(null),
    ]).then(([ov, pr, br, wh, ex, ms, qrs]) => {
      if (cancelled) return;
      if (ov.status === 'fulfilled') setOverview(ov.value);
      if (pr.status === 'fulfilled') setProducts(pr.value);
      if (br.status === 'fulfilled') setBranches(br.value);
      if (wh.status === 'fulfilled') setWebhooks(wh.value);
      if (ex.status === 'fulfilled') setExportsList(ex.value);
      if (ms.status === 'fulfilled' && ms.value) {
        setMenuSummary(ms.value.data ?? null);
      }
      if (qrs.status === 'fulfilled' && qrs.value) {
        setQrCodes(qrs.value.data ?? []);
      }
    });

    return () => {
      cancelled = true;
    };
  }, [auth?.status, auth?.accessToken, organizationId, restaurantId, daysWindow]); // eslint-disable-line react-hooks/exhaustive-deps

  const currencyEntries = Object.entries(overview?.currencies ?? {});
  const menuViews = menuSummary?.totals?.menu_view ?? 0;
  const qrScans = menuSummary?.totals?.qr_scan ?? 0;
  const itemViews = menuSummary?.totals?.item_view ?? 0;
  const searchQueries = menuSummary?.totals?.search_query ?? 0;
  const dailyRows = menuSummary?.daily ?? [];

  async function handleCreateWebhook() {
    if (!hookName.trim() || !hookUrl.trim()) return;
    setActionError(null);
    try {
      const ep = await analyticsAdminApi.createWebhook({
        name: hookName.trim(),
        target_url: hookUrl.trim(),
        events: ['order.completed'],
      });
      setWebhooks((prev) => [ep, ...prev]);
      setHookName('');
      setHookUrl('');
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Unable to create webhook endpoint.');
    }
  }

  async function handleExportCsv() {
    setActionError(null);
    try {
      const job = await analyticsAdminApi.createExport('DAILY_SALES', 'CSV');
      setExportsList((prev) => [job, ...prev]);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Unable to create sales export.');
    }
  }

  return (
    <PageContainer
      title="Analytics, Exports & Webhooks"
      description="Digital menu traffic, QR scans, multi-currency sales reporting, branch comparison, and outbound webhooks."
      actions={
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'flex-end' }}>
          {orgCtx && orgCtx.availableRestaurants.length > 1 && (
            <Select
              label="Restaurant"
              value={restaurantId}
              onChange={(e) => orgCtx.setSelectedRestaurantId(e.target.value)}
              options={orgCtx.availableRestaurants.map((r) => ({
                value: r.id,
                label: r.name,
              }))}
            />
          )}
          <Select
            label="Menu engagement window"
            value={daysWindow}
            onChange={(e) => setDaysWindow(e.target.value)}
            options={[
              { value: '7', label: 'Last 7 days' },
              { value: '30', label: 'Last 30 days' },
              { value: '90', label: 'Last 90 days' },
            ]}
          />
        </div>
      }
    >
      <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
        <Card className="p-4">
          <div className="text-xs text-slate-500">Menu Views ({daysWindow}d)</div>
          <div className="mt-1 text-2xl font-semibold" data-testid="kpi-menu-views">
            {menuViews}
          </div>
        </Card>
        <Card className="p-4">
          <div className="text-xs text-slate-500">QR Code Scans ({daysWindow}d)</div>
          <div className="mt-1 text-2xl font-semibold" data-testid="kpi-qr-scans">
            {qrScans}
          </div>
        </Card>
        <Card className="p-4">
          <div className="text-xs text-slate-500">Item Views ({daysWindow}d)</div>
          <div className="mt-1 text-2xl font-semibold">{itemViews}</div>
        </Card>
        <Card className="p-4">
          <div className="text-xs text-slate-500">Menu Searches ({daysWindow}d)</div>
          <div className="mt-1 text-2xl font-semibold">{searchQueries}</div>
        </Card>
        <Card className="p-4">
          <div className="text-xs text-slate-500">Total Orders</div>
          <div className="mt-1 text-2xl font-semibold">{overview?.total_orders ?? 0}</div>
        </Card>
        <Card className="p-4">
          <div className="text-xs text-slate-500">Unique Customers</div>
          <div className="mt-1 text-2xl font-semibold">{overview?.unique_customers ?? 0}</div>
        </Card>
        <Card className="p-4">
          <div className="text-xs text-slate-500">Returning Customers</div>
          <div className="mt-1 text-2xl font-semibold">{overview?.returning_customers ?? 0}</div>
        </Card>
        <Card className="p-4">
          <div className="text-xs text-slate-500">Data Freshness</div>
          <div className="mt-1 text-xs font-medium text-slate-700">
            {overview?.freshness_timestamp ?? 'Live'}
          </div>
        </Card>
      </div>

      {actionError && (
        <div className="mt-4">
          <Alert variant="destructive">{actionError}</Alert>
        </div>
      )}

      <div className="mt-6 flex flex-wrap gap-2" role="tablist" aria-label="Analytics sections">
        {(Object.keys(TAB_LABELS) as TabKey[]).map((key) => (
          <Button
            key={key}
            role="tab"
            aria-selected={tab === key}
            variant={tab === key ? 'primary' : 'secondary'}
            onClick={() => setTab(key)}
          >
            {TAB_LABELS[key]}
          </Button>
        ))}
      </div>

      <div className="mt-6" role="tabpanel">
        {tab === 'overview' && (
          <div className="space-y-4">
            <Card className="p-4">
              <h2 className="mb-3 text-base font-semibold">Digital Menu &amp; QR Engagement</h2>
              {!restaurantId ? (
                <EmptyState
                  title="Select a restaurant"
                  description="Choose an active restaurant in the workspace switcher to inspect menu views and QR scan engagement."
                />
              ) : dailyRows.length === 0 && qrCodes.length === 0 ? (
                <EmptyState
                  title="No menu traffic recorded yet"
                  description="Publish your menu and share or scan QR codes to see daily visits and item engagement."
                />
              ) : (
                <div className="space-y-3">
                  <div className="flex flex-wrap gap-3 text-sm">
                    <Badge variant="primary">Menu Views: {menuViews}</Badge>
                    <Badge variant="success">QR Scans: {qrScans}</Badge>
                    <Badge variant="outline">Item Views: {itemViews}</Badge>
                    <Badge variant="outline">
                      Active QRs: {qrCodes.filter((q) => q.is_active).length}
                    </Badge>
                  </div>
                  {qrCodes.slice(0, 5).map((qr) => (
                    <div
                      key={qr.id}
                      className="flex flex-wrap items-center justify-between rounded border p-3"
                    >
                      <div>
                        <div className="font-medium">{qr.label}</div>
                        <div className="text-xs text-slate-500">
                          {qr.target_type}
                          {qr.table_number ? ` · Table ${qr.table_number}` : ''} · {qr.code}
                        </div>
                      </div>
                      <Badge variant={qr.is_active ? 'success' : 'outline'}>
                        {qr.scan_count} scans
                      </Badge>
                    </div>
                  ))}
                </div>
              )}
            </Card>

            <Card className="p-4">
              <h2 className="mb-3 text-base font-semibold">Sales Summary by Currency</h2>
              {currencyEntries.length === 0 ? (
                <EmptyState
                  title="No completed orders in period"
                  description="Completed orders and captured payments will populate multi-currency totals here."
                />
              ) : (
                <div className="space-y-3">
                  {currencyEntries.map(([curr, stats]) => (
                    <div
                      key={curr}
                      className="flex flex-wrap items-center justify-between rounded border p-3"
                    >
                      <div className="font-semibold">{curr}</div>
                      <div className="flex gap-4 text-sm">
                        <span>Completed: {stats.completed_orders}</span>
                        <span>Gross: {(stats.gross_order_value_minor / 100).toFixed(2)}</span>
                        <span>Refunds: {(stats.refunded_minor / 100).toFixed(2)}</span>
                        <span>Net Sales: {(stats.net_sales_minor / 100).toFixed(2)}</span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </Card>
          </div>
        )}

        {tab === 'engagement' && (
          <div className="space-y-4">
            <Card className="p-4">
              <h2 className="mb-3 text-base font-semibold">Daily Menu &amp; QR Breakdown</h2>
              {dailyRows.length === 0 ? (
                <EmptyState
                  title="No daily menu activity yet"
                  description="Daily customer menu views, QR scans, and item clicks appear here once visitors browse your public menu."
                />
              ) : (
                <div className="divide-y">
                  {dailyRows.map((row) => (
                    <div
                      key={String(row.date)}
                      className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm"
                    >
                      <span className="font-medium">{String(row.date)}</span>
                      <div className="flex flex-wrap gap-3 text-slate-600">
                        <span>Menu views: {Number(row.menu_view ?? 0)}</span>
                        <span>QR scans: {Number(row.qr_scan ?? 0)}</span>
                        <span>Item views: {Number(row.item_view ?? 0)}</span>
                        <span>Searches: {Number(row.search_query ?? 0)}</span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </Card>

            <Card className="p-4">
              <h2 className="mb-3 text-base font-semibold">QR Code Performance</h2>
              {qrCodes.length === 0 ? (
                <EmptyState
                  title="No QR codes generated yet"
                  description="Generate QR codes in the Publishing Studio to track scans by location or table."
                />
              ) : (
                <div className="divide-y">
                  {qrCodes.map((qr) => (
                    <div
                      key={qr.id}
                      className="flex flex-wrap items-center justify-between gap-2 py-2"
                    >
                      <div>
                        <div className="font-medium">{qr.label}</div>
                        <div className="text-xs text-slate-500">
                          {qr.target_type}
                          {qr.table_number ? ` · Table ${qr.table_number}` : ''} · {qr.code}
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <Badge variant={qr.is_active ? 'success' : 'outline'}>
                          {qr.is_active ? 'Active' : 'Paused'}
                        </Badge>
                        <span className="text-sm font-semibold">{qr.scan_count} scans</span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </Card>
          </div>
        )}

        {tab === 'products' && (
          <Card className="p-4">
            {products.length === 0 ? (
              <EmptyState
                title="No product sales yet"
                description="Top-selling items appear here."
              />
            ) : (
              <div className="divide-y">
                {products.map((p) => (
                  <div key={p.product_id} className="flex items-center justify-between py-2">
                    <span className="font-medium">{p.product_name}</span>
                    <span className="text-sm text-slate-600">
                      {p.units_sold} sold · {(p.gross_minor / 100).toFixed(2)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </Card>
        )}

        {tab === 'branches' && (
          <Card className="p-4">
            {branches.length === 0 ? (
              <EmptyState title="No branches found" description="Branch comparisons appear here." />
            ) : (
              <div className="divide-y">
                {branches.map((b) => (
                  <div key={b.branch_id} className="flex items-center justify-between py-2">
                    <span className="font-medium">{b.branch_name}</span>
                    <span className="text-sm text-slate-600">
                      {b.completed_orders}/{b.order_count} completed ·{' '}
                      {(b.gross_order_value_minor / 100).toFixed(2)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </Card>
        )}

        {tab === 'webhooks' && (
          <Card className="space-y-4 p-4">
            <div className="flex flex-wrap items-end gap-2">
              <Input
                label="Endpoint name"
                placeholder="Endpoint name"
                value={hookName}
                onChange={(e) => setHookName(e.target.value)}
              />
              <Input
                label="Target URL"
                placeholder="https://example.com/webhooks/menu-it"
                value={hookUrl}
                onChange={(e) => setHookUrl(e.target.value)}
              />
              <Button onClick={handleCreateWebhook}>Add Webhook</Button>
            </div>
            <div className="divide-y">
              {webhooks.map((w) => (
                <div key={w.id} className="flex items-center justify-between py-2">
                  <div>
                    <div className="font-medium">{w.name}</div>
                    <div className="text-xs text-slate-500">{w.target_url}</div>
                  </div>
                  <Badge>{w.status}</Badge>
                </div>
              ))}
            </div>
          </Card>
        )}

        {tab === 'exports' && (
          <Card className="space-y-4 p-4">
            <Button onClick={handleExportCsv}>Export Daily Sales CSV</Button>
            <div className="divide-y">
              {exportsList.map((ex) => (
                <div key={ex.id} className="flex items-center justify-between py-2">
                  <span>
                    {ex.report_type} ({ex.format}) · {ex.row_count} rows
                  </span>
                  <Badge>{ex.status}</Badge>
                </div>
              ))}
            </div>
          </Card>
        )}
      </div>
    </PageContainer>
  );
}
