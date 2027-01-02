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
import { tableOpsApi, type DiningTableDTO, type ReservationDTO } from '@/services/table-ops-api';

export default function ReservationsPage() {
  const { accessToken } = useAuth();
  const { activeOrganization, availableBranches } = useActiveOrganization();
  const { notify } = useToast();

  const [branchId, setBranchId] = useState('');
  const [reservations, setReservations] = useState<ReservationDTO[]>([]);
  const [tables, setTables] = useState<DiningTableDTO[]>([]);
  const [guestName, setGuestName] = useState('');
  const [guestPhone, setGuestPhone] = useState('');
  const [partySize, setPartySize] = useState('4');
  const [reservationAt, setReservationAt] = useState('');
  const [loading, setLoading] = useState(false);
  const [confirmCancel, setConfirmCancel] = useState<ReservationDTO | null>(null);
  const [seatTarget, setSeatTarget] = useState<ReservationDTO | null>(null);
  const [selectedTableId, setSelectedTableId] = useState('');
  const [seating, setSeating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!branchId && availableBranches.length > 0) {
      setBranchId(availableBranches[0].id);
    }
  }, [availableBranches, branchId]);

  const loadReservations = useCallback(async () => {
    if (!accessToken || !activeOrganization || !branchId) return;
    setLoading(true);
    setError(null);
    try {
      const [res, snap] = await Promise.all([
        tableOpsApi.listReservations(accessToken, activeOrganization.id, branchId),
        tableOpsApi.getLiveSnapshot(accessToken, activeOrganization.id, branchId).catch(() => null),
      ]);
      setReservations(res.data ?? []);
      if (snap?.data?.tables) {
        setTables(snap.data.tables);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load reservations.');
    } finally {
      setLoading(false);
    }
  }, [accessToken, activeOrganization, branchId]);

  useEffect(() => {
    setReservations([]);
    setTables([]);
    setSeatTarget(null);
    setSelectedTableId('');
    void loadReservations();
  }, [loadReservations]);

  async function handleCreate(e: FormEvent) {
    e.preventDefault();
    if (!accessToken || !activeOrganization || !branchId || !guestName.trim() || !reservationAt) {
      return;
    }
    try {
      await tableOpsApi.createReservation(accessToken, activeOrganization.id, branchId, {
        guest_name: guestName.trim(),
        party_size: Number(partySize) || 2,
        reservation_at: new Date(reservationAt).toISOString(),
        ...(guestPhone.trim() ? { guest_phone: guestPhone.trim() } : {}),
      });
      setGuestName('');
      setGuestPhone('');
      notify({ title: 'Reservation created', variant: 'success' });
      await loadReservations();
    } catch (err) {
      notify({
        title: 'Reservation failed',
        description: err instanceof Error ? err.message : 'Unable to create reservation.',
        variant: 'error',
      });
    }
  }

  return (
    <PageContainer
      title="Reservations"
      description="Create bookings, confirm arrivals, check in guests, and manage seating."
    >
      <Stack gap="lg">
        {!accessToken && (
          <Alert variant="info">
            Please <Link href="/login?next=/operations/reservations">sign in</Link> to manage
            reservations.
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
            <div style={{ minWidth: 'min(100%, 260px)', width: '100%', maxWidth: 320 }}>
              <Select
                label="Branch"
                value={branchId}
                onChange={(e) => setBranchId(e.target.value)}
                options={availableBranches.map((b) => ({ value: b.id, label: b.name }))}
              />
            </div>
          )}
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <Button variant="outline" loading={loading} onClick={() => void loadReservations()}>
              Refresh
            </Button>
            <Link href="/operations">
              <Button variant="outline">Back to Live Floor</Button>
            </Link>
          </div>
        </div>

        {error && <Alert variant="destructive">{error}</Alert>}

        <Card>
          <CardHeader>
            <CardTitle>New Reservation</CardTitle>
          </CardHeader>
          <CardContent>
            <form
              onSubmit={handleCreate}
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 200px), 1fr))',
                gap: 12,
                alignItems: 'end',
              }}
            >
              <Input
                label="Guest Name"
                placeholder="Aarav Mehta"
                value={guestName}
                onChange={(e) => setGuestName(e.target.value)}
                required
              />
              <Input
                label="Phone (optional)"
                type="tel"
                placeholder="+91 98765 43210"
                value={guestPhone}
                onChange={(e) => setGuestPhone(e.target.value)}
              />
              <Input
                label="Party Size"
                type="number"
                min={1}
                value={partySize}
                onChange={(e) => setPartySize(e.target.value)}
              />
              <Input
                label="Date & Time"
                type="datetime-local"
                value={reservationAt}
                onChange={(e) => setReservationAt(e.target.value)}
                required
              />
              <div style={{ alignSelf: 'flex-end' }}>
                <Button type="submit">Create Booking</Button>
              </div>
            </form>
          </CardContent>
        </Card>

        {reservations.length === 0 ? (
          <EmptyState
            title="No reservations"
            description="Create a reservation above to manage guest arrivals."
          />
        ) : (
          <Stack gap="sm">
            {reservations.map((r) => (
              <Card key={r.id}>
                <CardContent style={{ padding: 16 }}>
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      gap: 12,
                      flexWrap: 'wrap',
                    }}
                  >
                    <div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        <strong>{r.guest_name}</strong>
                        <Badge
                          variant={
                            r.status === 'CONFIRMED' || r.status === 'SEATED'
                              ? 'success'
                              : r.status === 'CHECKED_IN'
                                ? 'primary'
                                : 'outline'
                          }
                        >
                          {r.status}
                        </Badge>
                        <span style={{ fontSize: 12, color: 'var(--muted-foreground)' }}>
                          {r.reservation_reference}
                        </span>
                      </div>
                      <div style={{ fontSize: 13, color: 'var(--muted-foreground)', marginTop: 4 }}>
                        Party of {r.party_size} · {new Date(r.reservation_at).toLocaleString()}
                        {r.guest_notes ? ` · ${r.guest_notes}` : ''}
                      </div>
                    </div>
                    <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                      {r.status === 'PENDING' && (
                        <Button
                          variant="outline"
                          aria-label={`Confirm reservation for ${r.guest_name}`}
                          onClick={async () => {
                            if (!accessToken || !activeOrganization) return;
                            setError(null);
                            try {
                              await tableOpsApi.confirmReservation(
                                accessToken,
                                activeOrganization.id,
                                r.id,
                              );
                              await loadReservations();
                            } catch (err) {
                              setError(
                                err instanceof Error
                                  ? err.message
                                  : 'Unable to confirm reservation.',
                              );
                            }
                          }}
                        >
                          Confirm
                        </Button>
                      )}
                      {r.status === 'CONFIRMED' && (
                        <>
                          <Button
                            variant="outline"
                            aria-label={`Check in reservation for ${r.guest_name}`}
                            onClick={async () => {
                              if (!accessToken || !activeOrganization) return;
                              setError(null);
                              try {
                                await tableOpsApi.checkInReservation(
                                  accessToken,
                                  activeOrganization.id,
                                  r.id,
                                );
                                await loadReservations();
                              } catch (err) {
                                setError(
                                  err instanceof Error
                                    ? err.message
                                    : 'Unable to check in reservation.',
                                );
                              }
                            }}
                          >
                            Check In
                          </Button>
                          <Button
                            variant="outline"
                            aria-label={`Mark no-show for ${r.guest_name}`}
                            onClick={async () => {
                              if (!accessToken || !activeOrganization) return;
                              setError(null);
                              try {
                                await tableOpsApi.markReservationNoShow(
                                  accessToken,
                                  activeOrganization.id,
                                  r.id,
                                );
                                notify({ title: 'Marked as no-show', variant: 'info' });
                                await loadReservations();
                              } catch (err) {
                                setError(
                                  err instanceof Error
                                    ? err.message
                                    : 'Unable to mark reservation as no-show.',
                                );
                              }
                            }}
                          >
                            No-Show
                          </Button>
                        </>
                      )}
                      {r.status === 'CHECKED_IN' && (
                        <Button
                          variant="primary"
                          aria-label={`Seat reservation for ${r.guest_name}`}
                          onClick={() => {
                            setSeatTarget(r);
                            const openTables = tables.filter(
                              (t) =>
                                t.is_active &&
                                (t.operational_status === 'AVAILABLE' ||
                                  t.operational_status === 'RESERVED' ||
                                  t.operational_status === 'HELD'),
                            );
                            const fitting =
                              openTables.find((t) => t.capacity_max >= r.party_size) ??
                              openTables[0];
                            setSelectedTableId(fitting?.id ?? '');
                          }}
                        >
                          Seat at Table
                        </Button>
                      )}
                      {(r.status === 'PENDING' || r.status === 'CONFIRMED') && (
                        <Button
                          variant="outline"
                          aria-label={`Cancel reservation for ${r.guest_name}`}
                          onClick={() => setConfirmCancel(r)}
                        >
                          Cancel
                        </Button>
                      )}
                    </div>
                  </div>
                </CardContent>
              </Card>
            ))}
          </Stack>
        )}
      </Stack>
      <Dialog
        open={Boolean(seatTarget)}
        onClose={() => setSeatTarget(null)}
        title={seatTarget ? `Seat ${seatTarget.guest_name}` : 'Seat Reservation'}
        description={
          seatTarget
            ? `Assign a table for party of ${seatTarget.party_size} to open a live dining session.`
            : undefined
        }
      >
        <Stack gap="md">
          {(() => {
            const seatable = tables.filter(
              (t) =>
                t.is_active &&
                (t.operational_status === 'AVAILABLE' ||
                  t.operational_status === 'RESERVED' ||
                  t.operational_status === 'HELD'),
            );
            if (seatable.length === 0) {
              return (
                <Alert variant="warning">
                  No available, reserved, or held tables are currently open on this branch. Free a
                  table on the Live Floor or add tables in the Floor Editor.
                </Alert>
              );
            }
            return (
              <Select
                label="Assign Table"
                value={selectedTableId}
                onChange={(e) => setSelectedTableId(e.target.value)}
                options={seatable.map((t) => ({
                  value: t.id,
                  label: `${t.table_code} — ${t.display_name} (${t.capacity_max} seats · ${t.operational_status})`,
                }))}
              />
            );
          })()}
        </Stack>
        <DialogFooter>
          <Button variant="outline" onClick={() => setSeatTarget(null)}>
            Cancel
          </Button>
          <Button
            loading={seating}
            disabled={!selectedTableId}
            onClick={async () => {
              if (!seatTarget || !selectedTableId || !accessToken || !activeOrganization) return;
              setSeating(true);
              setError(null);
              try {
                await tableOpsApi.seatReservation(
                  accessToken,
                  activeOrganization.id,
                  seatTarget.id,
                  [selectedTableId],
                );
                notify({ title: `${seatTarget.guest_name} seated`, variant: 'success' });
                setSeatTarget(null);
                await loadReservations();
              } catch (err) {
                setError(err instanceof Error ? err.message : 'Unable to seat reservation.');
              } finally {
                setSeating(false);
              }
            }}
          >
            Confirm Seating
          </Button>
        </DialogFooter>
      </Dialog>

      <Dialog
        open={Boolean(confirmCancel)}
        onClose={() => setConfirmCancel(null)}
        title={confirmCancel ? `Cancel reservation for ${confirmCancel.guest_name}?` : 'Cancel?'}
        description="This releases the booking and marks it as cancelled."
      >
        <DialogFooter>
          <Button variant="outline" onClick={() => setConfirmCancel(null)}>
            Keep Booking
          </Button>
          <Button
            variant="destructive"
            onClick={async () => {
              const target = confirmCancel;
              setConfirmCancel(null);
              if (!target || !accessToken || !activeOrganization) return;
              setError(null);
              try {
                await tableOpsApi.cancelReservation(accessToken, activeOrganization.id, target.id);
                notify({ title: 'Reservation cancelled', variant: 'info' });
                await loadReservations();
              } catch (err) {
                setError(err instanceof Error ? err.message : 'Unable to cancel reservation.');
              }
            }}
          >
            Cancel Booking
          </Button>
        </DialogFooter>
      </Dialog>
    </PageContainer>
  );
}
