'use client';

import { useCallback, useEffect, useState, type FormEvent } from 'react';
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
import { AdminShell } from '@/components/AdminShell';
import { useOptionalAdminAuth } from '@/components/AdminAuthProvider';
import { platformAdminApi, type PlatformUserSummary } from '@/services/platform-admin-api';

export default function AdminUsersPage() {
  const auth = useOptionalAdminAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [query, setQuery] = useState('');
  const [users, setUsers] = useState<PlatformUserSummary[]>([]);
  const [suspendTarget, setSuspendTarget] = useState<PlatformUserSummary | null>(null);
  const [busyUserId, setBusyUserId] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const loadUsers = useCallback(async () => {
    if (!auth?.accessToken) {
      setUsers([]);
      setMessage(null);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const list = await platformAdminApi.listUsers(auth.accessToken, query.trim() || undefined);
      setUsers(list);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load users.');
    } finally {
      setLoading(false);
    }
  }, [auth?.accessToken, query]);

  useEffect(() => {
    void loadUsers();
  }, [loadUsers]);

  const handleLogin = async (e: FormEvent) => {
    e.preventDefault();
    if (!auth) return;
    setError(null);
    try {
      await auth.login(email.trim(), password);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Sign in failed.');
    }
  };

  return (
    <AdminShell>
      <Stack gap="lg">
        <div>
          <h1 style={{ margin: '0 0 6px' }}>User Directory</h1>
          <p style={{ margin: 0, color: 'var(--muted-foreground)' }}>
            Search platform accounts and suspend or reactivate access.
          </p>
        </div>

        {error && <Alert variant="destructive">{error}</Alert>}
        {message && <Alert variant="success">{message}</Alert>}

        {auth?.status === 'loading' ? (
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px', padding: '16px 0' }}>
            <Spinner />
            <span>Checking session...</span>
          </div>
        ) : !auth?.accessToken ? (
          <Card>
            <CardHeader>
              <CardTitle>Platform Admin Sign In</CardTitle>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleLogin}>
                <Stack gap="md">
                  <Input
                    label="Admin Email"
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    required
                  />
                  <Input
                    label="Password"
                    type="password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    required
                  />
                  <Button type="submit">Sign in</Button>
                </Stack>
              </form>
            </CardContent>
          </Card>
        ) : (
          <Card>
            <CardHeader>
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  gap: 12,
                  flexWrap: 'wrap',
                }}
              >
                <CardTitle>Users ({users.length})</CardTitle>
                <div style={{ display: 'flex', gap: 8 }}>
                  <Input
                    label="Search"
                    placeholder="Email or name"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                  />
                  <Button variant="outline" loading={loading} onClick={() => void loadUsers()}>
                    Refresh
                  </Button>
                </div>
              </div>
            </CardHeader>
            <CardContent>
              {users.length === 0 ? (
                <EmptyState
                  title="No matching users"
                  description={
                    query.trim()
                      ? `No platform accounts match "${query.trim()}".`
                      : 'No registered platform accounts found.'
                  }
                />
              ) : (
                <Stack gap="sm">
                  {users.map((u) => (
                    <div
                      key={u.id}
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        gap: 12,
                        padding: '10px 0',
                        borderBottom: '1px solid var(--border)',
                        flexWrap: 'wrap',
                      }}
                    >
                      <div>
                        <div style={{ fontWeight: 600 }}>{u.display_name}</div>
                        <div style={{ fontSize: 12, color: 'var(--muted-foreground)' }}>
                          {u.email} · {u.email_verified ? 'Verified' : 'Unverified'}
                        </div>
                      </div>
                      <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                        <Badge variant={u.status === 'active' ? 'success' : 'outline'}>
                          {u.status}
                        </Badge>
                        {u.status === 'active' ? (
                          <Button size="sm" variant="outline" onClick={() => setSuspendTarget(u)}>
                            Suspend
                          </Button>
                        ) : (
                          <Button
                            size="sm"
                            variant="outline"
                            loading={busyUserId === u.id}
                            disabled={busyUserId === u.id}
                            onClick={async () => {
                              if (busyUserId) return;
                              setBusyUserId(u.id);
                              setError(null);
                              setMessage(null);
                              try {
                                await platformAdminApi.reactivateUser(auth.accessToken!, u.id);
                                setMessage(`Reactivated ${u.email}.`);
                                await loadUsers();
                              } catch (err) {
                                setError(err instanceof Error ? err.message : 'Action failed.');
                              } finally {
                                setBusyUserId(null);
                              }
                            }}
                          >
                            Reactivate
                          </Button>
                        )}
                      </div>
                    </div>
                  ))}
                </Stack>
              )}
            </CardContent>
          </Card>
        )}
      </Stack>

      <Dialog
        open={Boolean(suspendTarget)}
        onClose={() => {
          if (!busyUserId) setSuspendTarget(null);
        }}
        title="Suspend user account?"
        description={
          suspendTarget
            ? `Suspend ${suspendTarget.display_name} (${suspendTarget.email})? They will lose access until reactivated.`
            : undefined
        }
      >
        <DialogFooter>
          <Button
            variant="outline"
            disabled={Boolean(busyUserId)}
            onClick={() => setSuspendTarget(null)}
          >
            Cancel
          </Button>
          <Button
            variant="destructive"
            loading={Boolean(busyUserId)}
            onClick={async () => {
              if (!suspendTarget || !auth?.accessToken || busyUserId) return;
              const target = suspendTarget;
              setBusyUserId(target.id);
              setError(null);
              setMessage(null);
              try {
                await platformAdminApi.suspendUser(auth.accessToken, target.id);
                setSuspendTarget(null);
                setMessage(`Suspended ${target.email}.`);
                await loadUsers();
              } catch (err) {
                setSuspendTarget(null);
                setError(err instanceof Error ? err.message : 'Action failed.');
              } finally {
                setBusyUserId(null);
              }
            }}
          >
            Suspend Account
          </Button>
        </DialogFooter>
      </Dialog>
    </AdminShell>
  );
}
