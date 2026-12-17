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
  Input,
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
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const loadUsers = useCallback(async () => {
    if (!auth?.accessToken) return;
    setError(null);
    try {
      const list = await platformAdminApi.listUsers(auth.accessToken, query.trim() || undefined);
      setUsers(list);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load users.');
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

        {!auth?.accessToken ? (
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
                  <Button variant="outline" onClick={() => void loadUsers()}>
                    Refresh
                  </Button>
                </div>
              </div>
            </CardHeader>
            <CardContent>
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
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={async () => {
                            setError(null);
                            try {
                              await platformAdminApi.suspendUser(auth.accessToken!, u.id);
                              setMessage(`Suspended ${u.email}.`);
                              await loadUsers();
                            } catch (err) {
                              setError(err instanceof Error ? err.message : 'Action failed.');
                            }
                          }}
                        >
                          Suspend
                        </Button>
                      ) : (
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={async () => {
                            setError(null);
                            try {
                              await platformAdminApi.reactivateUser(auth.accessToken!, u.id);
                              setMessage(`Reactivated ${u.email}.`);
                              await loadUsers();
                            } catch (err) {
                              setError(err instanceof Error ? err.message : 'Action failed.');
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
            </CardContent>
          </Card>
        )}
      </Stack>
    </AdminShell>
  );
}
