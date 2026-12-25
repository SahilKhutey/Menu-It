'use client';

import { useCallback, useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import Link from 'next/link';
import type { BranchDTO } from '@menu-it/shared-types';
import {
  Alert,
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  Container,
  Dialog,
  DialogFooter,
  EmptyState,
  Input,
  Stack,
} from '@menu-it/ui';
import { useOptionalAuth } from '@/hooks/useAuth';
import {
  activateBranch,
  listRestaurantBranches,
  suspendBranch,
  updateBranch,
} from '@/services/org-api';

export default function RestaurantBranchesPage() {
  const params = useParams<{ organizationId: string; restaurantId: string }>();
  const auth = useOptionalAuth();
  const [branches, setBranches] = useState<BranchDTO[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [editingBranch, setEditingBranch] = useState<BranchDTO | null>(null);
  const [editName, setEditName] = useState('');
  const [editCity, setEditCity] = useState('');
  const [editPhone, setEditPhone] = useState('');
  const [editTimezone, setEditTimezone] = useState('');
  const [saving, setSaving] = useState(false);
  const [editError, setEditError] = useState<string | null>(null);
  const [statusBusy, setStatusBusy] = useState(false);
  const [statusTarget, setStatusTarget] = useState<{
    branch: BranchDTO;
    action: 'activate' | 'suspend';
  } | null>(null);

  const reload = useCallback(() => {
    if (!params.organizationId || !params.restaurantId) {
      setLoading(false);
      return;
    }
    if (auth && auth.status === 'loading') return;
    if (auth && !auth.accessToken) {
      setBranches([]);
      setLoading(false);
      return;
    }

    setError(null);
    setBranches([]);
    setLoading(true);
    listRestaurantBranches(
      params.restaurantId,
      params.organizationId,
      auth?.accessToken ?? undefined,
    )
      .then((res) => setBranches(res.data ?? []))
      .catch((err) => setError(err instanceof Error ? err.message : 'Unable to load branches.'))
      .finally(() => setLoading(false));
  }, [params.organizationId, params.restaurantId, auth?.status, auth?.accessToken]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    reload();
  }, [reload]);

  return (
    <Container size="lg" style={{ padding: '40px 24px' }}>
      <Link href={`/dashboard/organizations/${params.organizationId}/restaurants`}>
        ← Back to Restaurants
      </Link>
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          margin: '16px 0 24px',
        }}
      >
        <h1>Branches</h1>
        <Link
          href={`/dashboard/organizations/${params.organizationId}/restaurants/${params.restaurantId}/branches/new`}
          className="primary-button"
        >
          Add Branch
        </Link>
      </div>

      {loading && <p>Loading branches...</p>}
      {!loading && auth && !auth.accessToken && (
        <Alert variant="info">
          Please{' '}
          <Link
            href={`/login?next=${encodeURIComponent(`/dashboard/organizations/${params.organizationId}/restaurants/${params.restaurantId}/branches`)}`}
          >
            sign in
          </Link>{' '}
          to manage branches.
        </Alert>
      )}
      {error && <Alert variant="destructive">{error}</Alert>}
      {!loading && !error && (!auth || auth.accessToken) && branches.length === 0 && (
        <EmptyState
          title="No branches yet"
          description="Add a physical branch location for this restaurant."
        />
      )}

      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))',
          gap: '16px',
        }}
      >
        {branches.map((b) => (
          <Card key={b.id}>
            <CardHeader>
              <div
                style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}
              >
                <CardTitle>{b.name}</CardTitle>
                <Badge variant={b.status === 'active' ? 'primary' : 'default'}>{b.status}</Badge>
              </div>
            </CardHeader>
            <CardContent>
              <p>
                {b.city ? `${b.city}, ` : ''}
                {b.country_code}
              </p>
              <p style={{ fontSize: '13px', opacity: 0.8 }}>TZ: {b.timezone}</p>
              <div style={{ display: 'flex', gap: 8, marginTop: 12, flexWrap: 'wrap' }}>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    setEditingBranch(b);
                    setEditError(null);
                    setEditName(b.name);
                    setEditCity(b.city ?? '');
                    setEditPhone(b.phone ?? '');
                    setEditTimezone(b.timezone ?? '');
                  }}
                >
                  Edit
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() =>
                    setStatusTarget({
                      branch: b,
                      action: b.status === 'active' ? 'suspend' : 'activate',
                    })
                  }
                >
                  {b.status === 'active' ? 'Suspend' : 'Activate'}
                </Button>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      <Dialog
        open={Boolean(editingBranch)}
        onClose={() => {
          if (!saving) setEditingBranch(null);
        }}
        title={editingBranch ? `Edit ${editingBranch.name}` : 'Edit Branch'}
      >
        <Stack gap="md">
          {editError && <Alert variant="destructive">{editError}</Alert>}
          <Input
            label="Branch Name"
            value={editName}
            onChange={(e) => setEditName(e.target.value)}
            required
          />
          <Input label="City" value={editCity} onChange={(e) => setEditCity(e.target.value)} />
          <Input label="Phone" value={editPhone} onChange={(e) => setEditPhone(e.target.value)} />
          <Input
            label="Timezone"
            value={editTimezone}
            onChange={(e) => setEditTimezone(e.target.value)}
          />
        </Stack>
        <DialogFooter>
          <Button variant="outline" onClick={() => setEditingBranch(null)}>
            Cancel
          </Button>
          <Button
            disabled={saving || !editName.trim()}
            onClick={async () => {
              if (!editingBranch || !params.organizationId) return;
              setSaving(true);
              setEditError(null);
              try {
                await updateBranch(
                  editingBranch.id,
                  params.organizationId,
                  {
                    name: editName.trim(),
                    city: editCity.trim() || null,
                    phone: editPhone.trim() || null,
                    timezone: editTimezone.trim() || null,
                  },
                  auth?.accessToken ?? undefined,
                );
                setEditingBranch(null);
                reload();
              } catch (err) {
                setEditError(err instanceof Error ? err.message : 'Unable to update branch.');
              } finally {
                setSaving(false);
              }
            }}
          >
            {saving ? 'Saving...' : 'Save Changes'}
          </Button>
        </DialogFooter>
      </Dialog>

      <Dialog
        open={Boolean(statusTarget)}
        onClose={() => {
          if (!statusBusy) setStatusTarget(null);
        }}
        title={
          statusTarget
            ? `${statusTarget.action === 'suspend' ? 'Suspend' : 'Activate'} ${statusTarget.branch.name}?`
            : 'Confirm'
        }
        description={
          statusTarget?.action === 'suspend'
            ? 'Suspended branches stop accepting live customer orders until reactivated.'
            : 'Reactivating this branch restores customer and staff access.'
        }
      >
        <DialogFooter>
          <Button variant="outline" disabled={statusBusy} onClick={() => setStatusTarget(null)}>
            Cancel
          </Button>
          <Button
            loading={statusBusy}
            variant={statusTarget?.action === 'suspend' ? 'destructive' : 'primary'}
            onClick={async () => {
              if (!statusTarget || !params.organizationId || statusBusy) return;
              const target = statusTarget;
              setStatusBusy(true);
              setError(null);
              try {
                if (target.action === 'suspend') {
                  await suspendBranch(
                    target.branch.id,
                    params.organizationId,
                    auth?.accessToken ?? undefined,
                  );
                } else {
                  await activateBranch(
                    target.branch.id,
                    params.organizationId,
                    auth?.accessToken ?? undefined,
                  );
                }
                setStatusTarget(null);
                reload();
              } catch (err) {
                setStatusTarget(null);
                setError(err instanceof Error ? err.message : 'Unable to change branch status.');
              } finally {
                setStatusBusy(false);
              }
            }}
          >
            {statusTarget?.action === 'suspend' ? 'Suspend Branch' : 'Activate Branch'}
          </Button>
        </DialogFooter>
      </Dialog>
    </Container>
  );
}
