'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { Alert, Badge, Button, Card, EmptyState, Input, Select, Stack } from '@menu-it/ui';
import { ConfirmDialog } from '@/components/common/ConfirmDialog';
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
import { downloadBlobFile } from '@/lib/format';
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

const kpiGridStyle = {
  display: 'grid',
  gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
  gap: 16,
};

const rowStyle = {
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'space-between',
  gap: 12,
  padding: '10px 0',
  borderBottom: '1px solid var(--border)',
  flexWrap: 'wrap' as const,
};

export default function AnalyticsModulePage() {
  const auth = useOptionalAuth();
  const authStatus = auth?.status;
  const authToken = auth?.accessToken;
  const hasAuthProvider = Boolean(auth);
  const orgCtx = useOptionalActiveOrganization();
  const hasOrgProvider = Boolean(orgCtx);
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
  const [createdSecret, setCreatedSecret] = useState<string | null>(null);
  const [deleteWebhookTarget, setDeleteWebhookTarget] = useState<WebhookEndpointDTO | null>(null);
  const [loading, setLoading] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [actionSuccess, setActionSuccess] = useState<string | null>(null);

  const loadAnalytics = useCallback(() => {
    if (hasAuthProvider && (authStatus === 'loading' || !authToken)) return;
    if (hasOrgProvider && !organizationId) return;

    const token = authToken ?? '';
    const parsedDays = Number(daysWindow) || 30;
    setLoading(true);
    setActionError(null);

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
    ])
      .then(([ov, pr, br, wh, ex, ms, qrs]) => {
        const failures: string[] = [];
        if (ov.status === 'fulfilled') setOverview(ov.value);
        else failures.push('overview');
        if (pr.status === 'fulfilled') setProducts(pr.value);
        else failures.push('products');
        if (br.status === 'fulfilled') setBranches(br.value);
        else failures.push('branches');
        if (wh.status === 'fulfilled') setWebhooks(wh.value);
        else failures.push('webhooks');
        if (ex.status === 'fulfilled') setExportsList(ex.value);
        else failures.push('exports');
        if (ms.status === 'fulfilled' && ms.value) setMenuSummary(ms.value.data ?? null);
        else if (ms.status === 'rejected') failures.push('menu engagement');
        if (qrs.status === 'fulfilled' && qrs.value) setQrCodes(qrs.value.data ?? []);
        else if (qrs.status === 'rejected') failures.push('QR codes');
        if (failures.length > 0) {
          setActionError(`Unable to load: ${failures.join(', ')}.`);
        }
      })
      .finally(() => {
        setLoading(false);
      });
  }, [
    hasAuthProvider,
    hasOrgProvider,
    authStatus,
    authToken,
    organizationId,
    restaurantId,
    daysWindow,
  ]);

  useEffect(() => {
    setOverview(null);
    setMenuSummary(null);
    setQrCodes([]);
    setProducts([]);
    setBranches([]);
    setWebhooks([]);
    setExportsList([]);
    setCreatedSecret(null);
    loadAnalytics();
  }, [loadAnalytics]);

  const currencyEntries = Object.entries(overview?.currencies ?? {});
  const primaryCurrency = currencyEntries.length === 1 ? `${currencyEntries[0][0]} ` : '';
  const menuViews = menuSummary?.totals?.menu_view ?? 0;
  const qrScans = menuSummary?.totals?.qr_scan ?? 0;
  const itemViews = menuSummary?.totals?.item_view ?? 0;
  const searchQueries = menuSummary?.totals?.search_query ?? 0;
  const dailyRows = menuSummary?.daily ?? [];

  async function handleCreateWebhook() {
    if (!hookName.trim() || !hookUrl.trim()) return;
    setActionError(null);
    setActionSuccess(null);
    setCreatedSecret(null);
    try {
      const ep = await analyticsAdminApi.createWebhook({
        name: hookName.trim(),
        target_url: hookUrl.trim(),
        events: ['order.completed'],
      });
      setWebhooks((prev) => [ep, ...prev]);
      if (ep.signing_secret) setCreatedSecret(ep.signing_secret);
      setHookName('');
      setHookUrl('');
      setActionSuccess(`Webhook "${ep.name}" created.`);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Unable to create webhook endpoint.');
    }
  }

  async function handleTestWebhook(endpointId: string) {
    setActionError(null);
    setActionSuccess(null);
    try {
      const res = await analyticsAdminApi.testWebhook(endpointId);
      if (res.status === 'SUCCEEDED') {
        setActionSuccess(`Webhook delivered (HTTP ${res.response_status_code ?? 200}).`);
      } else {
        setActionError(`Webhook test failed: ${res.last_error ?? res.status}`);
      }
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Webhook test failed.');
    }
  }

  async function handleConfirmDeleteWebhook() {
    if (!deleteWebhookTarget) return;
    const target = deleteWebhookTarget;
    setDeleteWebhookTarget(null);
    setActionError(null);
    try {
      await analyticsAdminApi.deleteWebhook(target.id);
      setWebhooks((prev) => prev.filter((w) => w.id !== target.id));
      setActionSuccess(`Webhook "${target.name}" deleted.`);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Unable to delete webhook.');
    }
  }

  async function handleExport(format: 'CSV' | 'XLSX' | 'PDF') {
    setActionError(null);
    setActionSuccess(null);
    try {
      const job = await analyticsAdminApi.createExport('DAILY_SALES', format);
      setExportsList((prev) => [job, ...prev]);
      setActionSuccess(`${format} export ready (${job.row_count} rows).`);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : `Unable to create ${format} export.`);
    }
  }

  async function handleDownloadExport(job: ExportJobDTO) {
    setActionError(null);
    try {
      const blob = await analyticsAdminApi.downloadExportBlob(job.id);
      downloadBlobFile(`${job.report_type.toLowerCase()}.${job.format.toLowerCase()}`, blob);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Unable to download export.');
    }
  }

  return (
    <PageContainer
      title="Analytics, Exports & Webhooks"
      description="Menu traffic and QR scans are scoped to the selected restaurant; sales, products, exports, and webhooks are organization-wide."
      actions={
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'flex-end' }}>
          {orgCtx && orgCtx.availableRestaurants.length > 1 && (
            <Select
              label="Restaurant (Menu & QR)"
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
          <Button variant="outline" loading={loading} onClick={loadAnalytics}>
            Refresh
          </Button>
        </div>
      }
    >
      <Stack gap="lg">
        {auth && auth.status === 'unauthenticated' && !auth.accessToken && (
          <Alert variant="info">
            Please <Link href="/login?next=/analytics">sign in</Link> to view analytics, webhooks,
            and exports.
          </Alert>
        )}
        <div style={kpiGridStyle}>
          <Card style={{ padding: 16 }}>
            <div style={{ fontSize: 12, color: 'var(--muted-foreground)' }}>
              Menu Views ({daysWindow}d)
            </div>
            <div
              style={{ marginTop: 4, fontSize: '1.5rem', fontWeight: 700 }}
              data-testid="kpi-menu-views"
            >
              {menuViews}
            </div>
          </Card>
          <Card style={{ padding: 16 }}>
            <div style={{ fontSize: 12, color: 'var(--muted-foreground)' }}>
              QR Code Scans ({daysWindow}d)
            </div>
            <div
              style={{ marginTop: 4, fontSize: '1.5rem', fontWeight: 700 }}
              data-testid="kpi-qr-scans"
            >
              {qrScans}
            </div>
          </Card>
          <Card style={{ padding: 16 }}>
            <div style={{ fontSize: 12, color: 'var(--muted-foreground)' }}>
              Item Views ({daysWindow}d)
            </div>
            <div style={{ marginTop: 4, fontSize: '1.5rem', fontWeight: 700 }}>{itemViews}</div>
          </Card>
          <Card style={{ padding: 16 }}>
            <div style={{ fontSize: 12, color: 'var(--muted-foreground)' }}>
              Menu Searches ({daysWindow}d)
            </div>
            <div style={{ marginTop: 4, fontSize: '1.5rem', fontWeight: 700 }}>{searchQueries}</div>
          </Card>
          <Card style={{ padding: 16 }}>
            <div style={{ fontSize: 12, color: 'var(--muted-foreground)' }}>Total Orders (Org)</div>
            <div style={{ marginTop: 4, fontSize: '1.5rem', fontWeight: 700 }}>
              {overview?.total_orders ?? 0}
            </div>
          </Card>
          <Card style={{ padding: 16 }}>
            <div style={{ fontSize: 12, color: 'var(--muted-foreground)' }}>Unique Customers</div>
            <div style={{ marginTop: 4, fontSize: '1.5rem', fontWeight: 700 }}>
              {overview?.unique_customers ?? 0}
            </div>
          </Card>
          <Card style={{ padding: 16 }}>
            <div style={{ fontSize: 12, color: 'var(--muted-foreground)' }}>
              Returning Customers
            </div>
            <div style={{ marginTop: 4, fontSize: '1.5rem', fontWeight: 700 }}>
              {overview?.returning_customers ?? 0}
            </div>
          </Card>
          <Card style={{ padding: 16 }}>
            <div style={{ fontSize: 12, color: 'var(--muted-foreground)' }}>Data Freshness</div>
            <div style={{ marginTop: 6, fontSize: 12, fontWeight: 500 }}>
              {overview?.freshness_timestamp
                ? new Date(overview.freshness_timestamp).toLocaleString()
                : 'Live'}
            </div>
          </Card>
        </div>

        {actionError && <Alert variant="destructive">{actionError}</Alert>}
        {actionSuccess && <Alert variant="success">{actionSuccess}</Alert>}

        <div
          style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}
          role="tablist"
          aria-label="Analytics sections"
        >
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

        <div role="tabpanel">
          {tab === 'overview' && (
            <Stack gap="md">
              <Card style={{ padding: 20 }}>
                <h2 style={{ margin: '0 0 12px', fontSize: '1.05rem' }}>
                  Digital Menu &amp; QR Engagement
                </h2>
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
                  <Stack gap="sm">
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                      <Badge variant="primary">Menu Views: {menuViews}</Badge>
                      <Badge variant="success">QR Scans: {qrScans}</Badge>
                      <Badge variant="outline">Item Views: {itemViews}</Badge>
                      <Badge variant="outline">
                        Active QRs: {qrCodes.filter((q) => q.is_active).length}
                      </Badge>
                    </div>
                    {qrCodes.slice(0, 5).map((qr) => (
                      <div key={qr.id} style={rowStyle}>
                        <div>
                          <div style={{ fontWeight: 600 }}>{qr.label}</div>
                          <div style={{ fontSize: 12, color: 'var(--muted-foreground)' }}>
                            {qr.target_type}
                            {qr.table_number ? ` · Table ${qr.table_number}` : ''} · {qr.code}
                          </div>
                        </div>
                        <Badge variant={qr.is_active ? 'success' : 'outline'}>
                          {qr.scan_count} scans
                        </Badge>
                      </div>
                    ))}
                  </Stack>
                )}
              </Card>

              <Card style={{ padding: 20 }}>
                <h2 style={{ margin: '0 0 12px', fontSize: '1.05rem' }}>
                  Sales Summary by Currency
                </h2>
                {currencyEntries.length === 0 ? (
                  <EmptyState
                    title="No completed orders in period"
                    description="Completed orders and captured payments will populate multi-currency totals here."
                  />
                ) : (
                  <div>
                    {currencyEntries.map(([curr, stats]) => (
                      <div key={curr} style={rowStyle}>
                        <strong>{curr}</strong>
                        <div style={{ display: 'flex', gap: 16, fontSize: 14, flexWrap: 'wrap' }}>
                          <span>Completed: {stats.completed_orders}</span>
                          <span>
                            Gross: {curr} {(stats.gross_order_value_minor / 100).toFixed(2)}
                          </span>
                          <span>
                            Refunds: {curr} {(stats.refunded_minor / 100).toFixed(2)}
                          </span>
                          <span>
                            Net Sales: {curr} {(stats.net_sales_minor / 100).toFixed(2)}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </Card>
            </Stack>
          )}

          {tab === 'engagement' && (
            <Stack gap="md">
              <Card style={{ padding: 20 }}>
                <h2 style={{ margin: '0 0 12px', fontSize: '1.05rem' }}>
                  Daily Menu &amp; QR Breakdown
                </h2>
                {dailyRows.length === 0 ? (
                  <EmptyState
                    title="No daily menu activity yet"
                    description="Daily customer menu views, QR scans, and item clicks appear here once visitors browse your public menu."
                  />
                ) : (
                  <div>
                    {dailyRows.map((row) => (
                      <div key={String(row.date)} style={rowStyle}>
                        <strong>{String(row.date)}</strong>
                        <div style={{ display: 'flex', gap: 14, fontSize: 14, flexWrap: 'wrap' }}>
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

              <Card style={{ padding: 20 }}>
                <h2 style={{ margin: '0 0 12px', fontSize: '1.05rem' }}>QR Code Performance</h2>
                {qrCodes.length === 0 ? (
                  <EmptyState
                    title="No QR codes generated yet"
                    description="Generate QR codes in the Publishing Studio to track scans by location or table."
                  />
                ) : (
                  <div>
                    {qrCodes.map((qr) => (
                      <div key={qr.id} style={rowStyle}>
                        <div>
                          <div style={{ fontWeight: 600 }}>{qr.label}</div>
                          <div style={{ fontSize: 12, color: 'var(--muted-foreground)' }}>
                            {qr.target_type}
                            {qr.table_number ? ` · Table ${qr.table_number}` : ''} · {qr.code}
                          </div>
                        </div>
                        <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                          <Badge variant={qr.is_active ? 'success' : 'outline'}>
                            {qr.is_active ? 'Active' : 'Paused'}
                          </Badge>
                          <span style={{ fontWeight: 600, fontSize: 14 }}>
                            {qr.scan_count} scans
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </Card>
            </Stack>
          )}

          {tab === 'products' && (
            <Card style={{ padding: 20 }}>
              {products.length === 0 ? (
                <EmptyState
                  title="No product sales yet"
                  description="Top-selling items appear here."
                />
              ) : (
                <div>
                  {products.map((p) => (
                    <div key={p.product_id} style={rowStyle}>
                      <strong>{p.product_name}</strong>
                      <span style={{ fontSize: 14, color: 'var(--muted-foreground)' }}>
                        {p.units_sold} sold · {primaryCurrency}
                        {(p.gross_minor / 100).toFixed(2)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </Card>
          )}

          {tab === 'branches' && (
            <Card style={{ padding: 20 }}>
              {branches.length === 0 ? (
                <EmptyState
                  title="No branches found"
                  description="Branch comparisons appear here."
                />
              ) : (
                <div>
                  {branches.map((b) => (
                    <div key={b.branch_id} style={rowStyle}>
                      <strong>{b.branch_name}</strong>
                      <span style={{ fontSize: 14, color: 'var(--muted-foreground)' }}>
                        {b.completed_orders}/{b.order_count} completed · {primaryCurrency}
                        {(b.gross_order_value_minor / 100).toFixed(2)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </Card>
          )}

          {tab === 'webhooks' && (
            <Card style={{ padding: 20 }}>
              <Stack gap="md">
                {createdSecret && (
                  <Alert variant="info">
                    Copy your webhook signing secret now (shown once): <code>{createdSecret}</code>
                  </Alert>
                )}
                <div style={{ display: 'flex', gap: 12, alignItems: 'flex-end', flexWrap: 'wrap' }}>
                  <Input
                    label="Endpoint name"
                    placeholder="Order sync"
                    value={hookName}
                    onChange={(e) => setHookName(e.target.value)}
                  />
                  <Input
                    label="Target URL"
                    placeholder="https://example.com/webhooks/menu-it"
                    value={hookUrl}
                    onChange={(e) => setHookUrl(e.target.value)}
                  />
                  <Button onClick={() => void handleCreateWebhook()}>Add Webhook</Button>
                </div>
                <div>
                  {webhooks.length === 0 ? (
                    <EmptyState
                      title="No webhook endpoints configured"
                      description="Register an HTTPS endpoint above to receive real-time order events."
                    />
                  ) : (
                    webhooks.map((w) => (
                      <div key={w.id} style={rowStyle}>
                        <div>
                          <div style={{ fontWeight: 600 }}>{w.name}</div>
                          <div style={{ fontSize: 12, color: 'var(--muted-foreground)' }}>
                            {w.target_url}
                          </div>
                        </div>
                        <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                          <Badge>{w.status}</Badge>
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => void handleTestWebhook(w.id)}
                          >
                            Test
                          </Button>
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => setDeleteWebhookTarget(w)}
                          >
                            Delete
                          </Button>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </Stack>
            </Card>
          )}

          {tab === 'exports' && (
            <Card style={{ padding: 20 }}>
              <Stack gap="md">
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  <Button onClick={() => void handleExport('CSV')}>Export CSV</Button>
                  <Button variant="secondary" onClick={() => void handleExport('XLSX')}>
                    Export XLSX
                  </Button>
                  <Button variant="outline" onClick={() => void handleExport('PDF')}>
                    Export PDF
                  </Button>
                </div>
                <div>
                  {exportsList.length === 0 ? (
                    <EmptyState
                      title="No exports generated yet"
                      description="Generate a CSV, XLSX, or PDF daily sales report using the buttons above."
                    />
                  ) : (
                    exportsList.map((ex) => (
                      <div key={ex.id} style={rowStyle}>
                        <span>
                          {ex.report_type} ({ex.format}) · {ex.row_count} rows
                        </span>
                        <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                          <Badge>{ex.status}</Badge>
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => void handleDownloadExport(ex)}
                          >
                            Download
                          </Button>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </Stack>
            </Card>
          )}
        </div>
      </Stack>

      <ConfirmDialog
        open={Boolean(deleteWebhookTarget)}
        title="Delete Webhook Endpoint"
        description={`Stop delivering events to "${deleteWebhookTarget?.name ?? ''}" (${deleteWebhookTarget?.target_url ?? ''})?`}
        confirmLabel="Delete webhook"
        destructive
        onConfirm={() => void handleConfirmDeleteWebhook()}
        onCancel={() => setDeleteWebhookTarget(null)}
      />
    </PageContainer>
  );
}
