'use client';

import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import Link from 'next/link';
import {
  Alert,
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  Dialog,
  DialogFooter,
  EmptyState,
  Input,
  Spinner,
  Stack,
} from '@menu-it/ui';
import { useOptionalAdminAuth } from '@/components/AdminAuthProvider';
import { AdminShell } from '@/components/AdminShell';
import {
  platformAdminApi,
  type PlatformBranchSummary,
  type PlatformRestaurantSummary,
  type PlatformTenantSummary,
} from '@/services/platform-admin-api';

type DirectoryKind = 'organizations' | 'restaurants' | 'branches';

export interface PlatformDirectoryClientProps {
  kind: DirectoryKind;
  title: string;
  sectionTitle: string;
  unauthDescription: string;
}

export function PlatformDirectoryClient({
  kind,
  title,
  sectionTitle,
  unauthDescription,
}: PlatformDirectoryClientProps) {
  const auth = useOptionalAdminAuth();
  const accessToken = auth?.accessToken ?? null;
  const authStatus = auth?.status ?? 'unauthenticated';

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [signingIn, setSigningIn] = useState(false);

  const [tenants, setTenants] = useState<PlatformTenantSummary[]>([]);
  const [restaurants, setRestaurants] = useState<PlatformRestaurantSummary[]>([]);
  const [branches, setBranches] = useState<PlatformBranchSummary[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const [loading, setLoading] = useState(false);
  const [busyTenantId, setBusyTenantId] = useState<string | null>(null);
  const [tenantConfirm, setTenantConfirm] = useState<{
    tenant: PlatformTenantSummary;
    action: 'suspend' | 'reactivate' | 'verify';
  } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedQuery(searchQuery.trim()), 250);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  const loadDirectory = useCallback(async () => {
    if (!accessToken) {
      setTenants([]);
      setRestaurants([]);
      setBranches([]);
      setNotice(null);
      return;
    }
    setLoading(true);
    setError(null);
    const qParam = debouncedQuery || undefined;
    try {
      if (kind === 'organizations') {
        setTenants(await platformAdminApi.listTenants(accessToken, qParam));
      } else if (kind === 'restaurants') {
        setRestaurants(await platformAdminApi.listRestaurants(accessToken, qParam));
      } else {
        setBranches(await platformAdminApi.listBranches(accessToken, qParam));
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load platform directory.');
    } finally {
      setLoading(false);
    }
  }, [accessToken, kind, debouncedQuery]);

  useEffect(() => {
    void loadDirectory();
  }, [loadDirectory]);

  const handleSignIn = async (e: FormEvent) => {
    e.preventDefault();
    if (!auth || signingIn || !email.trim() || !password) return;
    setSigningIn(true);
    setError(null);
    try {
      await auth.login(email.trim(), password);
      setPassword('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Invalid administrator credentials.');
    } finally {
      setSigningIn(false);
    }
  };

  const handleToggleTenant = async (tenant: PlatformTenantSummary) => {
    if (!accessToken || busyTenantId) return;
    setBusyTenantId(tenant.id);
    setError(null);
    setNotice(null);
    try {
      if (tenant.status === 'active') {
        await platformAdminApi.suspendTenant(accessToken, tenant.id, 'Administrative review');
        setNotice(`Suspended organization ${tenant.name}.`);
      } else {
        await platformAdminApi.reactivateTenant(accessToken, tenant.id, 'Review cleared');
        setNotice(`Reactivated organization ${tenant.name}.`);
      }
      await loadDirectory();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update organization status.');
    } finally {
      setBusyTenantId(null);
    }
  };

  const handleVerifyOrg = async (
    tenant: PlatformTenantSummary,
    decision: 'VERIFIED' | 'REJECTED',
  ) => {
    if (!accessToken || busyTenantId) return;
    setBusyTenantId(tenant.id);
    setError(null);
    setNotice(null);
    try {
      await platformAdminApi.verifyOrganization(accessToken, tenant.id, decision);
      setNotice(`Organization ${tenant.name} marked ${decision}.`);
      await loadDirectory();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update verification status.');
    } finally {
      setBusyTenantId(null);
    }
  };

  const q = searchQuery.trim().toLowerCase();
  const filteredTenants = useMemo(
    () =>
      tenants.filter(
        (t) =>
          !q ||
          t.name.toLowerCase().includes(q) ||
          t.slug.toLowerCase().includes(q) ||
          t.status.toLowerCase().includes(q),
      ),
    [tenants, q],
  );
  const filteredRestaurants = useMemo(
    () =>
      restaurants.filter(
        (r) =>
          !q ||
          r.name.toLowerCase().includes(q) ||
          r.slug.toLowerCase().includes(q) ||
          (r.cuisine_type ?? '').toLowerCase().includes(q),
      ),
    [restaurants, q],
  );
  const filteredBranches = useMemo(
    () =>
      branches.filter(
        (b) =>
          !q ||
          b.name.toLowerCase().includes(q) ||
          b.slug.toLowerCase().includes(q) ||
          (b.city ?? '').toLowerCase().includes(q),
      ),
    [branches, q],
  );

  return (
    <AdminShell>
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: '12px',
          flexWrap: 'wrap',
          marginBottom: '24px',
        }}
      >
        <h1 style={{ margin: 0 }}>{title}</h1>
        <div style={{ display: 'flex', gap: '12px', alignItems: 'center' }}>
          <Link href="/">← Admin Home</Link>
          {accessToken && (
            <Button
              variant="outline"
              size="sm"
              loading={loading}
              onClick={() => void loadDirectory()}
            >
              Refresh
            </Button>
          )}
        </div>
      </div>

      <Stack gap="md">
        {error && <Alert variant="destructive">{error}</Alert>}
        {notice && <Alert variant="success">{notice}</Alert>}

        <Card>
          <CardHeader>
            <CardTitle>{sectionTitle}</CardTitle>
          </CardHeader>
          <CardContent>
            {authStatus === 'loading' ? (
              <div
                style={{ display: 'flex', alignItems: 'center', gap: '12px', padding: '16px 0' }}
              >
                <Spinner />
                <span>Checking session...</span>
              </div>
            ) : !accessToken ? (
              <Stack gap="md">
                <EmptyState
                  title="Platform Admin Authentication Required"
                  description={unauthDescription}
                />
                {auth && (
                  <form
                    onSubmit={handleSignIn}
                    style={{
                      display: 'grid',
                      gap: '12px',
                      maxWidth: '420px',
                      margin: '0 auto',
                      width: '100%',
                    }}
                  >
                    <Input
                      label="Platform Admin Email"
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="platform-admin@menuit.dev"
                    />
                    <Input
                      label="Password"
                      type="password"
                      required
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="••••••••••••"
                    />
                    <Button type="submit" loading={signingIn}>
                      Sign In
                    </Button>
                  </form>
                )}
              </Stack>
            ) : loading ? (
              <div
                style={{ display: 'flex', alignItems: 'center', gap: '12px', padding: '16px 0' }}
              >
                <Spinner />
                <span>Loading directory...</span>
              </div>
            ) : (
              <Stack gap="md">
                <Input
                  label="Search directory"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Filter by name, slug, or status..."
                />

                {kind === 'organizations' &&
                  (filteredTenants.length === 0 ? (
                    <p style={{ margin: 0, color: 'var(--muted-foreground)' }}>
                      No organizations match the current filter.
                    </p>
                  ) : (
                    filteredTenants.map((tenant) => (
                      <div
                        key={tenant.id}
                        style={{
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                          gap: '12px',
                          flexWrap: 'wrap',
                          padding: '10px 0',
                          borderBottom: '1px solid var(--border)',
                        }}
                      >
                        <div>
                          <div style={{ fontWeight: 600 }}>{tenant.name}</div>
                          <div
                            style={{ fontSize: 'var(--text-sm)', color: 'var(--muted-foreground)' }}
                          >
                            {tenant.slug}
                          </div>
                        </div>
                        <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                          <Badge variant={tenant.status === 'active' ? 'success' : 'outline'}>
                            {tenant.status}
                          </Badge>
                          <Button
                            size="sm"
                            variant={tenant.status === 'active' ? 'destructive' : 'secondary'}
                            disabled={busyTenantId === tenant.id}
                            aria-label={
                              tenant.status === 'active'
                                ? `Suspend organization ${tenant.name}`
                                : `Reactivate organization ${tenant.name}`
                            }
                            onClick={() =>
                              setTenantConfirm({
                                tenant,
                                action: tenant.status === 'active' ? 'suspend' : 'reactivate',
                              })
                            }
                          >
                            {tenant.status === 'active' ? 'Suspend' : 'Reactivate'}
                          </Button>
                          <Button
                            variant="outline"
                            size="sm"
                            disabled={busyTenantId === tenant.id}
                            aria-label={`Verify organization ${tenant.name}`}
                            onClick={() => setTenantConfirm({ tenant, action: 'verify' })}
                          >
                            Verify
                          </Button>
                        </div>
                      </div>
                    ))
                  ))}

                {kind === 'restaurants' &&
                  (filteredRestaurants.length === 0 ? (
                    <p style={{ margin: 0, color: 'var(--muted-foreground)' }}>
                      No restaurants match the current filter.
                    </p>
                  ) : (
                    filteredRestaurants.map((rest) => (
                      <div
                        key={rest.id}
                        style={{
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                          gap: '12px',
                          flexWrap: 'wrap',
                          padding: '10px 0',
                          borderBottom: '1px solid var(--border)',
                        }}
                      >
                        <div>
                          <div style={{ fontWeight: 600 }}>{rest.name}</div>
                          <div
                            style={{ fontSize: 'var(--text-sm)', color: 'var(--muted-foreground)' }}
                          >
                            {rest.slug}
                            {rest.cuisine_type ? ` · ${rest.cuisine_type}` : ''} · {rest.timezone}
                          </div>
                        </div>
                        <Badge variant={rest.status === 'active' ? 'success' : 'outline'}>
                          {rest.status}
                        </Badge>
                      </div>
                    ))
                  ))}

                {kind === 'branches' &&
                  (filteredBranches.length === 0 ? (
                    <p style={{ margin: 0, color: 'var(--muted-foreground)' }}>
                      No branches match the current filter.
                    </p>
                  ) : (
                    filteredBranches.map((branch) => (
                      <div
                        key={branch.id}
                        style={{
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                          gap: '12px',
                          flexWrap: 'wrap',
                          padding: '10px 0',
                          borderBottom: '1px solid var(--border)',
                        }}
                      >
                        <div>
                          <div style={{ fontWeight: 600 }}>{branch.name}</div>
                          <div
                            style={{ fontSize: 'var(--text-sm)', color: 'var(--muted-foreground)' }}
                          >
                            {branch.slug}
                            {branch.city ? ` · ${branch.city}` : ''} ({branch.country_code}) ·{' '}
                            {branch.timezone}
                          </div>
                        </div>
                        <Badge variant={branch.status === 'active' ? 'success' : 'outline'}>
                          {branch.status}
                        </Badge>
                      </div>
                    ))
                  ))}
              </Stack>
            )}
          </CardContent>
        </Card>
      </Stack>

      <Dialog
        open={Boolean(tenantConfirm)}
        onClose={() => {
          if (!busyTenantId) setTenantConfirm(null);
        }}
        title={
          tenantConfirm
            ? tenantConfirm.action === 'suspend'
              ? `Suspend ${tenantConfirm.tenant.name}?`
              : tenantConfirm.action === 'reactivate'
                ? `Reactivate ${tenantConfirm.tenant.name}?`
                : `Verify ${tenantConfirm.tenant.name}?`
            : 'Confirm'
        }
        description={
          tenantConfirm?.action === 'suspend'
            ? 'Suspending this organization pauses tenant access until reactivated.'
            : tenantConfirm?.action === 'reactivate'
              ? 'Reactivating this organization restores tenant access.'
              : 'Mark this organization as VERIFIED for platform governance.'
        }
      >
        <DialogFooter>
          <Button
            variant="outline"
            disabled={Boolean(busyTenantId)}
            onClick={() => setTenantConfirm(null)}
          >
            Cancel
          </Button>
          <Button
            loading={Boolean(busyTenantId)}
            variant={tenantConfirm?.action === 'suspend' ? 'destructive' : 'primary'}
            onClick={async () => {
              if (!tenantConfirm || busyTenantId) return;
              const target = tenantConfirm;
              if (target.action === 'verify') {
                await handleVerifyOrg(target.tenant, 'VERIFIED');
              } else {
                await handleToggleTenant(target.tenant);
              }
              setTenantConfirm(null);
            }}
          >
            {tenantConfirm?.action === 'suspend'
              ? 'Suspend Organization'
              : tenantConfirm?.action === 'reactivate'
                ? 'Reactivate Organization'
                : 'Mark Verified'}
          </Button>
        </DialogFooter>
      </Dialog>
    </AdminShell>
  );
}
