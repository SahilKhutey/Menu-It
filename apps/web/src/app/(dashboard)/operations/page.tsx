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
  Select,
  Stack,
} from '@menu-it/ui';
import { PageContainer } from '@/components/shell';
import { useActiveOrganization } from '@/hooks/useActiveOrganization';
import { useAuth } from '@/hooks/useAuth';
import { useToast } from '@/providers/ToastProvider';
import {
  tableOpsApi,
  type DiningSessionDTO,
  type DiningTableDTO,
  type LiveOperationsSnapshotDTO,
  type TableOperationalStatus,
} from '@/services/table-ops-api';

const STATUS_BADGE: Record<TableOperationalStatus, 'success' | 'outline'> = {
  AVAILABLE: 'success',
  OCCUPIED: 'outline',
  RESERVED: 'outline',
  HELD: 'outline',
  CLEANING: 'outline',
  OUT_OF_SERVICE: 'outline',
};

export default function LiveOperationsPage() {
  const { accessToken } = useAuth();
  const { activeOrganization, availableBranches } = useActiveOrganization();
  const { notify } = useToast();

  const [branchId, setBranchId] = useState('');
  const [floorFilter, setFloorFilter] = useState('ALL');
  const [snapshot, setSnapshot] = useState<LiveOperationsSnapshotDTO | null>(null);
  const [selectedTableId, setSelectedTableId] = useState<string | null>(null);
  const [partySize, setPartySize] = useState('2');
  const [guestName, setGuestName] = useState('');
  const [transferSession, setTransferSession] = useState<DiningSessionDTO | null>(null);
  const [transferTableId, setTransferTableId] = useState('');
  const [transferReason, setTransferReason] = useState('');
  const [transferring, setTransferring] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!branchId && availableBranches.length > 0) {
      setBranchId(availableBranches[0].id);
    }
  }, [availableBranches, branchId]);

  const loadSnapshot = useCallback(async () => {
    if (!accessToken || !activeOrganization || !branchId) return;
    setError(null);
    try {
      const res = await tableOpsApi.getLiveSnapshot(accessToken, activeOrganization.id, branchId);
      setSnapshot(res.data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load live floor snapshot.');
    }
  }, [accessToken, activeOrganization, branchId]);

  useEffect(() => {
    setSnapshot(null);
    setSelectedTableId(null);
    setFloorFilter('ALL');
  }, [branchId]);

  useEffect(() => {
    void loadSnapshot();
    const timer = setInterval(() => void loadSnapshot(), 15000);
    return () => clearInterval(timer);
  }, [loadSnapshot]);

  const allTables = useMemo(() => snapshot?.tables ?? [], [snapshot]);
  const floors = useMemo(() => snapshot?.floors ?? [], [snapshot]);
  const tables = useMemo(
    () => (floorFilter === 'ALL' ? allTables : allTables.filter((t) => t.floor_id === floorFilter)),
    [allTables, floorFilter],
  );
  const selectedTable = useMemo<DiningTableDTO | null>(
    () => allTables.find((t) => t.id === selectedTableId) ?? null,
    [allTables, selectedTableId],
  );
  const transferableTables = useMemo(
    () =>
      allTables.filter(
        (t) =>
          t.is_active &&
          (t.operational_status === 'AVAILABLE' ||
            t.operational_status === 'RESERVED' ||
            t.operational_status === 'HELD'),
      ),
    [allTables],
  );

  async function handleSeatWalkIn(e: FormEvent) {
    e.preventDefault();
    if (!accessToken || !activeOrganization || !branchId || !selectedTable) return;
    try {
      await tableOpsApi.openWalkInSession(accessToken, activeOrganization.id, branchId, {
        table_ids: [selectedTable.id],
        party_size: Number(partySize) || 2,
        guest_name: guestName.trim() || undefined,
      });
      setGuestName('');
      notify({ title: `Seated at ${selectedTable.table_code}`, variant: 'success' });
      await loadSnapshot();
      setSelectedTableId(null);
    } catch (err) {
      notify({
        title: 'Seating failed',
        description: err instanceof Error ? err.message : 'Unable to seat party.',
        variant: 'error',
      });
    }
  }

  return (
    <PageContainer
      title="Live Dining Floor"
      description="Monitor real-time table availability, seat walk-in guests, manage active dining sessions, and assign table QR codes."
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
          <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', alignItems: 'flex-end' }}>
            {availableBranches.length > 0 && (
              <div style={{ minWidth: 240 }}>
                <Select
                  label="Branch"
                  value={branchId}
                  onChange={(e) => {
                    setBranchId(e.target.value);
                    setFloorFilter('ALL');
                    setSelectedTableId(null);
                  }}
                  options={availableBranches.map((b) => ({ value: b.id, label: b.name }))}
                />
              </div>
            )}
            {floors.length > 1 && (
              <div style={{ minWidth: 180 }}>
                <Select
                  label="Floor"
                  value={floorFilter}
                  onChange={(e) => setFloorFilter(e.target.value)}
                  options={[
                    { value: 'ALL', label: 'All Floors' },
                    ...floors.map((f) => ({ value: f.id, label: f.name })),
                  ]}
                />
              </div>
            )}
            <Badge variant="success">Live · 15s</Badge>
          </div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <Link href="/operations/floors">
              <Button variant="outline">Floor Editor</Button>
            </Link>
            <Link href="/operations/reservations">
              <Button variant="outline">
                Reservations ({snapshot?.upcoming_reservations_count ?? 0})
              </Button>
            </Link>
            <Button variant="outline" onClick={() => void loadSnapshot()}>
              Refresh
            </Button>
          </div>
        </div>

        {!accessToken && (
          <Alert variant="info">
            Please <Link href="/login?next=/operations">sign in</Link> to manage live floor
            operations.
          </Alert>
        )}
        {error && <Alert variant="destructive">{error}</Alert>}

        {snapshot && (
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
            {Object.entries(snapshot.status_counts).map(([st, count]) => (
              <Badge key={st} variant={st === 'AVAILABLE' ? 'success' : 'outline'}>
                {st}: {count}
              </Badge>
            ))}
          </div>
        )}

        {tables.length === 0 ? (
          <EmptyState
            title="No dining tables configured"
            description="Create a floor and add tables in the Floor Editor to start seating guests."
            action={
              <Link href="/operations/floors">
                <Button>Open Floor Editor</Button>
              </Link>
            }
          />
        ) : (
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))',
              gap: 12,
            }}
          >
            {tables.map((t) => (
              <Card
                key={t.id}
                style={{
                  cursor: 'pointer',
                  borderColor:
                    selectedTable?.id === t.id ? 'var(--brand-primary, #f97316)' : undefined,
                }}
                onClick={() => setSelectedTableId(t.id)}
              >
                <CardHeader>
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                    }}
                  >
                    <CardTitle style={{ fontSize: '1rem' }}>{t.table_code}</CardTitle>
                    <Badge variant={STATUS_BADGE[t.operational_status]}>
                      {t.operational_status}
                    </Badge>
                  </div>
                </CardHeader>
                <CardContent>
                  <div style={{ fontSize: 13, color: 'var(--muted-foreground)' }}>
                    {t.display_name} · Seats {t.capacity_min}–{t.capacity_max}
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        )}

        {selectedTable && (
          <Card>
            <CardHeader>
              <div
                style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}
              >
                <CardTitle>
                  Table {selectedTable.table_code} ({selectedTable.display_name})
                </CardTitle>
                <Button variant="outline" onClick={() => setSelectedTableId(null)}>
                  Close
                </Button>
              </div>
            </CardHeader>
            <CardContent>
              <Stack gap="md">
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  {(selectedTable.operational_status === 'CLEANING' ||
                    selectedTable.operational_status === 'OUT_OF_SERVICE' ||
                    selectedTable.operational_status === 'HELD' ||
                    selectedTable.operational_status === 'RESERVED') && (
                    <Button
                      onClick={async () => {
                        if (!accessToken || !activeOrganization) return;
                        setError(null);
                        try {
                          await tableOpsApi.changeTableStatus(
                            accessToken,
                            activeOrganization.id,
                            selectedTable.id,
                            'AVAILABLE',
                            selectedTable.version,
                            'Marked available by staff',
                          );
                          await loadSnapshot();
                          setSelectedTableId(null);
                        } catch (err) {
                          setError(
                            err instanceof Error ? err.message : 'Unable to update table status.',
                          );
                        }
                      }}
                    >
                      Mark Available
                    </Button>
                  )}
                  {selectedTable.operational_status === 'AVAILABLE' && (
                    <Button
                      variant="outline"
                      onClick={async () => {
                        if (!accessToken || !activeOrganization) return;
                        setError(null);
                        try {
                          await tableOpsApi.changeTableStatus(
                            accessToken,
                            activeOrganization.id,
                            selectedTable.id,
                            'HELD',
                            selectedTable.version,
                            'Staff hold',
                          );
                          await loadSnapshot();
                          setSelectedTableId(null);
                        } catch (err) {
                          setError(err instanceof Error ? err.message : 'Unable to hold table.');
                        }
                      }}
                    >
                      Hold Table
                    </Button>
                  )}
                  {selectedTable.operational_status === 'OCCUPIED' && (
                    <Button
                      variant="outline"
                      onClick={async () => {
                        if (!accessToken || !activeOrganization) return;
                        setError(null);
                        try {
                          await tableOpsApi.changeTableStatus(
                            accessToken,
                            activeOrganization.id,
                            selectedTable.id,
                            'CLEANING',
                            selectedTable.version,
                            'Table marked for cleaning',
                          );
                          await loadSnapshot();
                          setSelectedTableId(null);
                        } catch (err) {
                          setError(
                            err instanceof Error ? err.message : 'Unable to mark table cleaning.',
                          );
                        }
                      }}
                    >
                      Mark Cleaning
                    </Button>
                  )}
                  {(selectedTable.operational_status === 'AVAILABLE' ||
                    selectedTable.operational_status === 'HELD' ||
                    selectedTable.operational_status === 'RESERVED' ||
                    selectedTable.operational_status === 'CLEANING') && (
                    <Button
                      variant="outline"
                      onClick={async () => {
                        if (!accessToken || !activeOrganization) return;
                        setError(null);
                        try {
                          await tableOpsApi.changeTableStatus(
                            accessToken,
                            activeOrganization.id,
                            selectedTable.id,
                            'OUT_OF_SERVICE',
                            selectedTable.version,
                            'Marked out of service',
                          );
                          await loadSnapshot();
                          setSelectedTableId(null);
                        } catch (err) {
                          setError(
                            err instanceof Error
                              ? err.message
                              : 'Unable to mark table out of service.',
                          );
                        }
                      }}
                    >
                      Out of Service
                    </Button>
                  )}
                  <Button
                    variant="outline"
                    onClick={async () => {
                      if (!accessToken || !activeOrganization) return;
                      setError(null);
                      try {
                        const res = await tableOpsApi.assignTableQr(
                          accessToken,
                          activeOrganization.id,
                          selectedTable.id,
                        );
                        notify({
                          title: 'Table QR assigned',
                          description: res.data.public_url,
                          variant: 'success',
                        });
                        await loadSnapshot();
                      } catch (err) {
                        setError(err instanceof Error ? err.message : 'Unable to assign table QR.');
                      }
                    }}
                  >
                    Generate / Refresh QR
                  </Button>
                </div>

                {selectedTable.qr_public_url && (
                  <div
                    style={{
                      display: 'flex',
                      gap: 10,
                      alignItems: 'center',
                      flexWrap: 'wrap',
                      padding: 10,
                      border: '1px solid var(--border)',
                      borderRadius: 8,
                      fontSize: 13,
                    }}
                  >
                    <span style={{ wordBreak: 'break-all' }}>
                      <strong>Table QR URL:</strong>{' '}
                      <a href={selectedTable.qr_public_url} target="_blank" rel="noreferrer">
                        {selectedTable.qr_public_url}
                      </a>
                    </span>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={async () => {
                        try {
                          await navigator.clipboard.writeText(selectedTable.qr_public_url || '');
                          notify({ title: 'QR link copied', variant: 'success' });
                        } catch {
                          notify({ title: 'Copy failed', variant: 'error' });
                        }
                      }}
                    >
                      Copy URL
                    </Button>
                  </div>
                )}

                {selectedTable.operational_status === 'AVAILABLE' && (
                  <form
                    onSubmit={handleSeatWalkIn}
                    style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}
                  >
                    <Input
                      label="Party Size"
                      type="number"
                      min={1}
                      max={selectedTable.capacity_max}
                      value={partySize}
                      onChange={(e) => setPartySize(e.target.value)}
                    />
                    <Input
                      label="Guest Name (Optional)"
                      value={guestName}
                      onChange={(e) => setGuestName(e.target.value)}
                    />
                    <div style={{ alignSelf: 'flex-end' }}>
                      <Button type="submit">Seat Walk-in</Button>
                    </div>
                  </form>
                )}
              </Stack>
            </CardContent>
          </Card>
        )}

        {(snapshot?.active_sessions ?? []).length > 0 && (
          <Card>
            <CardHeader>
              <CardTitle>Active Dining Sessions</CardTitle>
            </CardHeader>
            <CardContent>
              <Stack gap="sm">
                {(snapshot?.active_sessions ?? []).map((sess) => (
                  <div
                    key={sess.id}
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      padding: 10,
                      border: '1px solid var(--border)',
                      borderRadius: 8,
                    }}
                  >
                    <div>
                      <strong>{sess.session_reference}</strong> · {sess.guest_name || 'Walk-in'} (
                      {sess.party_size} guests)
                    </div>
                    <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                      {transferableTables.length > 0 && (
                        <Button
                          variant="outline"
                          aria-label={`Transfer session ${sess.session_reference}`}
                          onClick={() => {
                            setTransferSession(sess);
                            const fitting =
                              transferableTables.find((t) => t.capacity_max >= sess.party_size) ??
                              transferableTables[0];
                            setTransferTableId(fitting?.id ?? '');
                            setTransferReason('');
                          }}
                        >
                          Transfer
                        </Button>
                      )}
                      <Button
                        variant="outline"
                        aria-label={`Complete session ${sess.session_reference}`}
                        onClick={async () => {
                          if (!accessToken || !activeOrganization) return;
                          setError(null);
                          try {
                            await tableOpsApi.completeSession(
                              accessToken,
                              activeOrganization.id,
                              sess.id,
                            );
                            notify({ title: 'Session completed', variant: 'success' });
                            await loadSnapshot();
                          } catch (err) {
                            setError(
                              err instanceof Error ? err.message : 'Unable to complete session.',
                            );
                          }
                        }}
                      >
                        Complete Session
                      </Button>
                    </div>
                  </div>
                ))}
              </Stack>
            </CardContent>
          </Card>
        )}
      </Stack>

      <Dialog
        open={Boolean(transferSession)}
        onClose={() => setTransferSession(null)}
        title={
          transferSession
            ? `Transfer ${transferSession.session_reference}`
            : 'Transfer Dining Session'
        }
        description={
          transferSession
            ? `Move ${transferSession.guest_name || 'Walk-in'} (${transferSession.party_size} guests) to another table.`
            : undefined
        }
      >
        <Stack gap="md">
          <Select
            label="Destination Table"
            value={transferTableId}
            onChange={(e) => setTransferTableId(e.target.value)}
            options={transferableTables.map((t) => ({
              value: t.id,
              label: `${t.table_code} — ${t.display_name} (${t.capacity_max} seats · ${t.operational_status})`,
            }))}
          />
          <Input
            label="Reason (optional)"
            placeholder="Guest requested patio seating"
            value={transferReason}
            onChange={(e) => setTransferReason(e.target.value)}
          />
        </Stack>
        <DialogFooter>
          <Button variant="outline" onClick={() => setTransferSession(null)}>
            Cancel
          </Button>
          <Button
            loading={transferring}
            disabled={!transferTableId}
            onClick={async () => {
              if (!transferSession || !transferTableId || !accessToken || !activeOrganization) {
                return;
              }
              setTransferring(true);
              setError(null);
              try {
                await tableOpsApi.transferSession(
                  accessToken,
                  activeOrganization.id,
                  transferSession.id,
                  [transferTableId],
                  transferReason.trim() || undefined,
                );
                notify({ title: 'Session transferred', variant: 'success' });
                setTransferSession(null);
                await loadSnapshot();
              } catch (err) {
                setError(err instanceof Error ? err.message : 'Unable to transfer session.');
              } finally {
                setTransferring(false);
              }
            }}
          >
            Confirm Transfer
          </Button>
        </DialogFooter>
      </Dialog>
    </PageContainer>
  );
}
