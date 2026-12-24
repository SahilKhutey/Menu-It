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
  Checkbox,
  Dialog,
  DialogFooter,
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
  const [editingFloor, setEditingFloor] = useState<FloorDTO | null>(null);
  const [editFloorName, setEditFloorName] = useState('');
  const [editFloorWidth, setEditFloorWidth] = useState('1000');
  const [editFloorHeight, setEditFloorHeight] = useState('700');
  const [editingTable, setEditingTable] = useState<DiningTableDTO | null>(null);
  const [editTableName, setEditTableName] = useState('');
  const [editTableMin, setEditTableMin] = useState('1');
  const [editTableMax, setEditTableMax] = useState('4');
  const [editTableShape, setEditTableShape] = useState('RECTANGLE');
  const [editTableX, setEditTableX] = useState('60');
  const [editTableY, setEditTableY] = useState('60');
  const [editTableActive, setEditTableActive] = useState(true);
  const [savingEdit, setSavingEdit] = useState(false);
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
    setFloors([]);
    setTables([]);
    setEditingFloor(null);
    setEditingTable(null);
  }, [branchId]);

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

  function openEditFloor(floor: FloorDTO) {
    setEditingFloor(floor);
    setEditFloorName(floor.name);
    setEditFloorWidth(String(floor.layout_width || 1000));
    setEditFloorHeight(String(floor.layout_height || 700));
  }

  async function handleSaveFloor() {
    if (!editingFloor || !accessToken || !activeOrganization || !editFloorName.trim()) return;
    setSavingEdit(true);
    setError(null);
    try {
      await tableOpsApi.updateFloor(accessToken, activeOrganization.id, editingFloor.id, {
        name: editFloorName.trim(),
        layout_width: Math.max(400, Number(editFloorWidth) || 1000),
        layout_height: Math.max(300, Number(editFloorHeight) || 700),
        expected_version: editingFloor.version,
      });
      setEditingFloor(null);
      notify({ title: 'Floor updated', variant: 'success' });
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update floor.');
    } finally {
      setSavingEdit(false);
    }
  }

  function openEditTable(table: DiningTableDTO) {
    setEditingTable(table);
    setEditTableName(table.display_name);
    setEditTableMin(String(table.capacity_min || 1));
    setEditTableMax(String(table.capacity_max || 4));
    setEditTableShape(table.shape || 'RECTANGLE');
    setEditTableX(String(Math.round(table.position_x)));
    setEditTableY(String(Math.round(table.position_y)));
    setEditTableActive(table.is_active);
  }

  async function handleSaveTable() {
    if (!editingTable || !accessToken || !activeOrganization || !editTableName.trim()) return;
    setSavingEdit(true);
    setError(null);
    try {
      const minCap = Math.max(1, Number(editTableMin) || 1);
      const maxCap = Math.max(minCap, Number(editTableMax) || 4);
      await tableOpsApi.updateTable(accessToken, activeOrganization.id, editingTable.id, {
        display_name: editTableName.trim(),
        capacity_min: minCap,
        capacity_max: maxCap,
        shape: editTableShape,
        position_x: Math.max(0, Number(editTableX) || 0),
        position_y: Math.max(0, Number(editTableY) || 0),
        is_active: editTableActive,
        expected_version: editingTable.version,
      });
      setEditingTable(null);
      notify({ title: 'Table updated', variant: 'success' });
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update table.');
    } finally {
      setSavingEdit(false);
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
        {!accessToken && (
          <Alert variant="info">
            Please <Link href="/login?next=/operations/floors">sign in</Link> to edit floor plans
            and tables.
          </Alert>
        )}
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
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <Link href="/publishing/qr-codes">
              <Button variant="outline">Table QR Codes</Button>
            </Link>
            <Link href="/operations">
              <Button variant="outline">Back to Live Floor</Button>
            </Link>
          </div>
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
              <>
                <Card>
                  <CardHeader>
                    <div
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        gap: 10,
                        flexWrap: 'wrap',
                      }}
                    >
                      <CardTitle>Visual Floor Canvas — {activeFloor.name}</CardTitle>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => openEditFloor(activeFloor)}
                      >
                        Edit Floor
                      </Button>
                    </div>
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
                        <g
                          key={t.id}
                          transform={`translate(${t.position_x}, ${t.position_y})`}
                          style={{ cursor: 'pointer', opacity: t.is_active ? 1 : 0.45 }}
                          onClick={() => openEditTable(t)}
                        >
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
                    <p
                      style={{ margin: '8px 0 0', fontSize: 12, color: 'var(--muted-foreground)' }}
                    >
                      Click any table on the canvas or in the list below to edit seats, shape, or
                      position.
                    </p>
                  </CardContent>
                </Card>

                {floorTables.length > 0 && (
                  <Card>
                    <CardHeader>
                      <CardTitle>Tables on {activeFloor.name}</CardTitle>
                    </CardHeader>
                    <CardContent>
                      <Stack gap="sm">
                        {floorTables.map((t) => (
                          <div
                            key={t.id}
                            style={{
                              display: 'flex',
                              justifyContent: 'space-between',
                              alignItems: 'center',
                              gap: 10,
                              flexWrap: 'wrap',
                              padding: '10px 0',
                              borderBottom: '1px solid var(--border)',
                            }}
                          >
                            <div>
                              <strong>
                                {t.table_code} — {t.display_name}
                              </strong>
                              <div style={{ fontSize: 12, color: 'var(--muted-foreground)' }}>
                                {t.capacity_min}–{t.capacity_max} seats · {t.shape} · (
                                {Math.round(t.position_x)}, {Math.round(t.position_y)})
                              </div>
                            </div>
                            <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                              <Badge variant={t.is_active ? 'success' : 'outline'}>
                                {t.is_active ? t.operational_status : 'INACTIVE'}
                              </Badge>
                              <Button size="sm" variant="outline" onClick={() => openEditTable(t)}>
                                Edit
                              </Button>
                            </div>
                          </div>
                        ))}
                      </Stack>
                    </CardContent>
                  </Card>
                )}
              </>
            )}
          </>
        )}
      </Stack>

      <Dialog open={Boolean(editingFloor)} onClose={() => setEditingFloor(null)} title="Edit Floor">
        <Stack gap="md">
          <Input
            label="Floor Name"
            value={editFloorName}
            onChange={(e) => setEditFloorName(e.target.value)}
            required
          />
          <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
            <Input
              label="Canvas Width"
              type="number"
              min={400}
              value={editFloorWidth}
              onChange={(e) => setEditFloorWidth(e.target.value)}
            />
            <Input
              label="Canvas Height"
              type="number"
              min={300}
              value={editFloorHeight}
              onChange={(e) => setEditFloorHeight(e.target.value)}
            />
          </div>
        </Stack>
        <DialogFooter>
          <Button variant="outline" onClick={() => setEditingFloor(null)}>
            Cancel
          </Button>
          <Button loading={savingEdit} onClick={() => void handleSaveFloor()}>
            Save Floor
          </Button>
        </DialogFooter>
      </Dialog>

      <Dialog
        open={Boolean(editingTable)}
        onClose={() => setEditingTable(null)}
        title={editingTable ? `Edit Table ${editingTable.table_code}` : 'Edit Table'}
      >
        <Stack gap="md">
          <Input
            label="Display Name"
            value={editTableName}
            onChange={(e) => setEditTableName(e.target.value)}
            required
          />
          <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
            <Input
              label="Min Seats"
              type="number"
              min={1}
              value={editTableMin}
              onChange={(e) => setEditTableMin(e.target.value)}
            />
            <Input
              label="Max Seats"
              type="number"
              min={1}
              value={editTableMax}
              onChange={(e) => setEditTableMax(e.target.value)}
            />
          </div>
          <Select
            label="Shape"
            value={editTableShape}
            onChange={(e) => setEditTableShape(e.target.value)}
            options={[
              { value: 'RECTANGLE', label: 'Rectangle' },
              { value: 'CIRCLE', label: 'Circle / Round' },
            ]}
          />
          <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
            <Input
              label="Position X"
              type="number"
              min={0}
              value={editTableX}
              onChange={(e) => setEditTableX(e.target.value)}
            />
            <Input
              label="Position Y"
              type="number"
              min={0}
              value={editTableY}
              onChange={(e) => setEditTableY(e.target.value)}
            />
          </div>
          <Checkbox
            label="Table is active and available for seating"
            checked={editTableActive}
            onChange={(e) => setEditTableActive(e.target.checked)}
          />
        </Stack>
        <DialogFooter>
          <Button variant="outline" onClick={() => setEditingTable(null)}>
            Cancel
          </Button>
          <Button loading={savingEdit} onClick={() => void handleSaveTable()}>
            Save Table
          </Button>
        </DialogFooter>
      </Dialog>
    </PageContainer>
  );
}
