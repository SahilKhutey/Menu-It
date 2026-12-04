'use client';

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import Link from 'next/link';
import {
  Alert,
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  EmptyState,
  Input,
  Select,
  Stack,
} from '@menu-it/ui';
import { PageContainer } from '@/components/shell';
import { useActiveOrganization } from '@/hooks/useActiveOrganization';
import { useAuth } from '@/hooks/useAuth';
import { useToast } from '@/providers/ToastProvider';
import { kitchenApi, type KitchenStationDTO } from '@/services/kitchen-api';

export default function KitchenStationsPage() {
  const { accessToken } = useAuth();
  const { activeOrganization, availableBranches } = useActiveOrganization();
  const { notify } = useToast();

  const [branchId, setBranchId] = useState('');
  const [stations, setStations] = useState<KitchenStationDTO[]>([]);
  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [stationType, setStationType] = useState('HOT_KITCHEN');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!branchId && availableBranches.length > 0) {
      setBranchId(availableBranches[0].id);
    }
  }, [availableBranches, branchId]);

  const loadStations = useCallback(async () => {
    if (!accessToken || !activeOrganization || !branchId) return;
    setError(null);
    try {
      const res = await kitchenApi.listStations(accessToken, activeOrganization.id, branchId);
      setStations(res.data ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load stations.');
    }
  }, [accessToken, activeOrganization, branchId]);

  useEffect(() => {
    void loadStations();
  }, [loadStations]);

  async function handleCreate(e: FormEvent) {
    e.preventDefault();
    if (!accessToken || !activeOrganization || !branchId || !name.trim() || !code.trim()) return;
    setError(null);
    try {
      await kitchenApi.createStation(accessToken, activeOrganization.id, branchId, {
        name: name.trim(),
        code: code.trim(),
        station_type: stationType,
        is_default: stations.length === 0,
      });
      setName('');
      setCode('');
      notify({ title: 'Kitchen station created', variant: 'success' });
      await loadStations();
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Unable to create station.';
      setError(message);
      notify({
        title: 'Create station failed',
        description: message,
        variant: 'error',
      });
    }
  }

  return (
    <PageContainer
      title="Kitchen Stations"
      description="Configure preparation stations and routing defaults for each branch."
    >
      <Stack gap="lg">
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'flex-end',
            gap: 12,
            flexWrap: 'wrap',
          }}
        >
          {availableBranches.length > 0 && (
            <div style={{ minWidth: 240 }}>
              <Select
                label="Branch"
                value={branchId}
                onChange={(e) => setBranchId(e.target.value)}
                options={availableBranches.map((b) => ({ value: b.id, label: b.name }))}
              />
            </div>
          )}
          <Link href="/kitchen">
            <Button variant="outline">Back to Kitchen Display</Button>
          </Link>
        </div>

        {!accessToken && (
          <Alert variant="info">
            Please <Link href="/login">sign in</Link> to configure kitchen stations.
          </Alert>
        )}
        {error && <Alert variant="destructive">{error}</Alert>}

        <Card>
          <CardHeader>
            <CardTitle>Add Kitchen Station</CardTitle>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleCreate} style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
              <Input
                label="Station Name"
                placeholder="Grill Station"
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
              />
              <Input
                label="Code"
                placeholder="GRILL"
                value={code}
                onChange={(e) => setCode(e.target.value)}
                required
              />
              <Select
                label="Station Type"
                value={stationType}
                onChange={(e) => setStationType(e.target.value)}
                options={[
                  { value: 'HOT_KITCHEN', label: 'Hot Kitchen' },
                  { value: 'GRILL', label: 'Grill' },
                  { value: 'FRYER', label: 'Fryer' },
                  { value: 'COLD_KITCHEN', label: 'Cold Kitchen' },
                  { value: 'BEVERAGE', label: 'Beverage' },
                  { value: 'PACKING', label: 'Packing / Expo' },
                ]}
              />
              <div style={{ alignSelf: 'flex-end' }}>
                <Button type="submit" disabled={!accessToken || !branchId}>
                  Create Station
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>

        {stations.length === 0 ? (
          <EmptyState
            title="No stations configured"
            description="Add your first station above to route incoming kitchen items."
          />
        ) : (
          <div style={{ display: 'grid', gap: 10 }}>
            {stations.map((s) => (
              <Card key={s.id}>
                <CardContent style={{ padding: 14 }}>
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                    }}
                  >
                    <div>
                      <strong>{s.name}</strong> ({s.code})
                    </div>
                    <div style={{ display: 'flex', gap: 8 }}>
                      <Badge variant="outline">{s.station_type}</Badge>
                      {s.is_default && <Badge variant="success">Default</Badge>}
                    </div>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        )}
      </Stack>
    </PageContainer>
  );
}
