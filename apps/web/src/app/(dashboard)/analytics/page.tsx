'use client';

import { useEffect, useState } from 'react';
import { Alert, Badge, Button, Card, EmptyState, Input } from '@menu-it/ui';
import { PageContainer } from '@/components/shell';
import {
  analyticsAdminApi,
  type AnalyticsOverviewDTO,
  type BranchComparisonDTO,
  type ExportJobDTO,
  type ProductPerformanceDTO,
  type WebhookEndpointDTO,
} from '@/lib/api/analytics-admin';

type TabKey = 'overview' | 'products' | 'branches' | 'webhooks' | 'exports';

export default function AnalyticsModulePage() {
  const [tab, setTab] = useState<TabKey>('overview');
  const [overview, setOverview] = useState<AnalyticsOverviewDTO | null>(null);
  const [products, setProducts] = useState<ProductPerformanceDTO[]>([]);
  const [branches, setBranches] = useState<BranchComparisonDTO[]>([]);
  const [webhooks, setWebhooks] = useState<WebhookEndpointDTO[]>([]);
  const [exportsList, setExportsList] = useState<ExportJobDTO[]>([]);
  const [hookName, setHookName] = useState('');
  const [hookUrl, setHookUrl] = useState('');
  const [actionError, setActionError] = useState<string | null>(null);

  useEffect(() => {
    Promise.allSettled([
      analyticsAdminApi.getOverview(),
      analyticsAdminApi.getProducts(),
      analyticsAdminApi.compareBranches(),
      analyticsAdminApi.listWebhooks(),
      analyticsAdminApi.listExports(),
    ]).then(([ov, pr, br, wh, ex]) => {
      if (ov.status === 'fulfilled') setOverview(ov.value);
      if (pr.status === 'fulfilled') setProducts(pr.value);
      if (br.status === 'fulfilled') setBranches(br.value);
      if (wh.status === 'fulfilled') setWebhooks(wh.value);
      if (ex.status === 'fulfilled') setExportsList(ex.value);
    });
  }, []);

  const currencyEntries = Object.entries(overview?.currencies ?? {});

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
      description="Multi-currency sales reporting, product performance, branch comparison, and outbound webhooks."
    >
      <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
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
        {(['overview', 'products', 'branches', 'webhooks', 'exports'] as TabKey[]).map((key) => (
          <Button
            key={key}
            role="tab"
            aria-selected={tab === key}
            variant={tab === key ? 'primary' : 'secondary'}
            onClick={() => setTab(key)}
          >
            {key.charAt(0).toUpperCase() + key.slice(1)}
          </Button>
        ))}
      </div>

      <div className="mt-6" role="tabpanel">
        {tab === 'overview' && (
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
