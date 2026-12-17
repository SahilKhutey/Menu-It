'use client';

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import Link from 'next/link';
import {
  Alert,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  Input,
  Select,
  Stack,
} from '@menu-it/ui';
import { PageContainer } from '@/components/shell';
import { useActiveOrganization } from '@/hooks/useActiveOrganization';
import { useAuth } from '@/hooks/useAuth';
import { useToast } from '@/providers/ToastProvider';
import { tableOpsApi, type DiningTableDTO, type FloorDTO } from '@/services/table-ops-api';

export default function FloorEditorPage() {
  const { accessToken } = useAuth();
  const { activeOrganization, availableBranches } = useActiveOrganization();
  const { notify } = useToast();

  const [branchId, setBranchId] = useState('');
  const [floors, setFloors] = useState<FloorDTO[]>([]);
  const [selectedFloorId, setSelectedFloorId] = useState('');
  const [tables, setTables] = useState<DiningTableDTO[]>([]);

  const [floorName, setFloorName] = useState('');
  const [floorNumber, setFloorNumber] = useState('1');
  const [tableCode, setTableCode] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [capacityMax, setCapacityMax] = useState('4');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!branchId && availableBranches.length > 0) {
      setBranchId(availableBranches[0].id);
    }
  }, [availableBranches, branchId]);

  const loadData = useCallback(async () => {
    if (!accessToken || !activeOrganization || !branchId) return;
    setError(null);
    try {
      const snap = await tableOpsApi.getLiveSnapshot(accessToken, activeOrganization.id, branchId);
      setFloors(snap.data.floors);
      if (!selectedFloorId && snap.data.floors.length > 0) {
        setSelectedFloorId(snap.data.floors[0].id);
      }
      setTables(snap.data.tables);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load floor editor.');
    }
  }, [accessToken, activeOrganization, branchId, selectedFloorId]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  async function handleCreateFloor(e: FormEvent) {
    e.preventDefault();
    if (!accessToken || !activeOrganization || !branchId || !floorName.trim()) return;
    setError(null);
    try {
      const res = await tableOpsApi.createFloor(accessToken, activeOrganization.id, branchId, {
        name: floorName.trim(),
        floor_number: Number(floorNumber) || 1,
      });
      setFloorName('');
      setSelectedFloorId(res.data.id);
      notify({ title: 'Floor created', variant: 'success' });
      await loadData();
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Unable to create floor.';
      setError(message);
      notify({
        title: 'Create floor failed',
        description: message,
        variant: 'error',
      });
    }
  }

  async function handleCreateTable(e: FormEvent) {
    e.preventDefault();
    if (!accessToken || !activeOrganization || !branchId || !selectedFloorId) return;
    setError(null);
    try {
      const floorTableCount = tables.filter((t) => t.floor_id === selectedFloorId).length;
      await tableOpsApi.createTable(accessToken, activeOrganization.id, branchId, {
        floor_id: selectedFloorId,
        table_code: tableCode.trim(),
        display_name: displayName.trim() || tableCode.trim(),
        capacity_min: 1,
        capacity_max: Number(capacityMax) || 4,
        position_x: 60 + (floorTableCount % 5) * 140,
        position_y: 60 + Math.floor(floorTableCount / 5) * 110,
      });
      setTableCode('');
      setDisplayName('');
      notify({ title: 'Table added to floor', variant: 'success' });
      await loadData();
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Unable to create table.';
      setError(message);
      notify({
        title: 'Add table failed',
        description: message,
        variant: 'error',
      });
    }
  }

  const floorTables = tables.filter((t) => t.floor_id === selectedFloorId);
  const activeFloor = floors.find((f) => f.id === selectedFloorId);

  return (
    <PageContainer
      title="Floor & Table Editor"
      description="Configure branch floors, sections, and visual table coordinates."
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
            <div style={{ minWidth: 260 }}>
              <Select
                label="Branch"
                value={branchId}
                onChange={(e) => {
                  setBranchId(e.target.value);
                  setSelectedFloorId('');
                }}
                options={availableBranches.map((b) => ({ value: b.id, label: b.name }))}
              />
            </div>
          )}
          <Link href="/operations">
            <Button variant="outline">Back to Live Floor</Button>
          </Link>
        </div>

        {!accessToken && (
          <Alert variant="info">
            Please <Link href="/login">sign in</Link> to configure floors and tables.
          </Alert>
        )}
        {error && <Alert variant="destructive">{error}</Alert>}

        <Card>
          <CardHeader>
            <CardTitle>Create Floor</CardTitle>
          </CardHeader>
          <CardContent>
            <form
              onSubmit={handleCreateFloor}
              style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}
            >
              <Input
                label="Floor Name"
                placeholder="Ground Floor"
                value={floorName}
                onChange={(e) => setFloorName(e.target.value)}
                required
              />
              <Input
                label="Floor Number"
                type="number"
                value={floorNumber}
                onChange={(e) => setFloorNumber(e.target.value)}
              />
              <div style={{ alignSelf: 'flex-end' }}>
                <Button type="submit" disabled={!accessToken || !branchId}>
                  Add Floor
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>

        {floors.length > 0 && (
          <>
            <div style={{ maxWidth: 320 }}>
              <Select
                label="Active Floor"
                value={selectedFloorId}
                onChange={(e) => setSelectedFloorId(e.target.value)}
                options={floors.map((f) => ({
                  value: f.id,
                  label: `${f.name} (Level ${f.floor_number})`,
                }))}
              />
            </div>

            <Card>
              <CardHeader>
                <CardTitle>Add Table to Floor</CardTitle>
              </CardHeader>
              <CardContent>
                <form
                  onSubmit={handleCreateTable}
                  style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}
                >
                  <Input
                    label="Table Code"
                    placeholder="T-01"
                    value={tableCode}
                    onChange={(e) => setTableCode(e.target.value)}
                    required
                  />
                  <Input
                    label="Display Name"
                    placeholder="Window Table 1"
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                  />
                  <Input
                    label="Max Seats"
                    type="number"
                    min={1}
                    value={capacityMax}
                    onChange={(e) => setCapacityMax(e.target.value)}
                  />
                  <div style={{ alignSelf: 'flex-end' }}>
                    <Button type="submit" disabled={!accessToken || !branchId}>
                      Add Table
                    </Button>
                  </div>
                </form>
              </CardContent>
            </Card>

            {activeFloor && (
              <Card>
                <CardHeader>
                  <CardTitle>Visual Floor Canvas — {activeFloor.name}</CardTitle>
                </CardHeader>
                <CardContent>
                  <svg
                    role="img"
                    aria-label={`Floor layout map for ${activeFloor.name} (${floorTables.length} tables)`}
                    viewBox={`0 0 ${activeFloor.layout_width} ${activeFloor.layout_height}`}
                    style={{
                      width: '100%',
                      maxHeight: 460,
                      border: '1px solid var(--border)',
                      borderRadius: 12,
                      background: 'var(--card)',
                    }}
                  >
                    {floorTables.map((t) => (
                      <g key={t.id} transform={`translate(${t.position_x}, ${t.position_y})`}>
                        <rect
                          width={t.width}
                          height={t.height}
                          rx={t.shape === 'CIRCLE' ? t.width / 2 : 10}
                          fill={t.operational_status === 'AVAILABLE' ? '#dcfce7' : '#fef3c7'}
                          stroke="#334155"
                          strokeWidth={2}
                        />
                        <text
                          x={t.width / 2}
                          y={t.height / 2 + 4}
                          textAnchor="middle"
                          fontSize={14}
                          fontWeight={700}
                          fill="#0f172a"
                        >
                          {t.table_code} ({t.capacity_max})
                        </text>
                      </g>
                    ))}
                  </svg>
                </CardContent>
              </Card>
            )}
          </>
        )}
      </Stack>
    </PageContainer>
  );
}
