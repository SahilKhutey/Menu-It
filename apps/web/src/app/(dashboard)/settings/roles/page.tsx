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
  Input,
  Select,
  Stack,
} from '@menu-it/ui';
import { SettingsLayout } from '@/components/layout';
import { useActiveOrganization } from '@/hooks/useActiveOrganization';
import { useAuth } from '@/hooks/useAuth';
import { useToast } from '@/providers/ToastProvider';
import { roleService, type RoleDTO, type RoleScope } from '@/services/role.service';

export default function RolesManagementPage() {
  const { accessToken } = useAuth();
  const { activeOrganization, organizations } = useActiveOrganization();
  const { notify } = useToast();

  const [organizationId, setOrganizationId] = useState('');
  const [roles, setRoles] = useState<RoleDTO[]>([]);
  const [name, setName] = useState('');
  const [slug, setSlug] = useState('');
  const [scopeType, setScopeType] = useState<RoleScope>('organization');
  const [description, setDescription] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [creating, setCreating] = useState(false);

  useEffect(() => {
    if (!organizationId && activeOrganization?.id) {
      setOrganizationId(activeOrganization.id);
    }
  }, [activeOrganization?.id, organizationId]);

  const loadRoles = useCallback(async () => {
    if (!accessToken || !organizationId.trim()) return;
    setLoading(true);
    setError(null);
    try {
      const res = await roleService.listRoles(accessToken, organizationId.trim());
      setRoles(res.data ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load roles.');
    } finally {
      setLoading(false);
    }
  }, [accessToken, organizationId]);

  useEffect(() => {
    void loadRoles();
  }, [loadRoles]);

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault();
    if (!accessToken || !organizationId.trim() || creating) return;
    setError(null);
    setCreating(true);
    try {
      await roleService.createRole(accessToken, organizationId.trim(), {
        name: name.trim(),
        slug: slug.trim().toLowerCase(),
        scope_type: scopeType,
        description: description.trim() || undefined,
      });
      setName('');
      setSlug('');
      setDescription('');
      notify({ title: 'Custom role created', variant: 'success' });
      await loadRoles();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to create role.');
    } finally {
      setCreating(false);
    }
  };

  return (
    <SettingsLayout
      title="Role Management"
      description="Configure organization, restaurant, and branch roles."
      breadcrumbs={[{ label: 'Settings', href: '/settings' }, { label: 'Roles' }]}
    >
      <Stack gap="lg">
        {!accessToken && (
          <Alert variant="info">
            Please <Link href="/login">sign in</Link> to manage roles and permissions.
          </Alert>
        )}
        {error && <Alert variant="destructive">{error}</Alert>}

        <Card>
          <CardHeader>
            <CardTitle>Organization Context</CardTitle>
          </CardHeader>
          <CardContent>
            <div
              style={{
                display: 'flex',
                gap: '12px',
                alignItems: 'flex-end',
                flexWrap: 'wrap',
              }}
            >
              <div style={{ flex: 1, minWidth: 220 }}>
                {organizations.length > 0 ? (
                  <Select
                    label="Organization"
                    value={organizationId}
                    onChange={(e) => setOrganizationId(e.target.value)}
                    options={organizations.map((org) => ({
                      value: org.id,
                      label: `${org.name} (${org.role})`,
                    }))}
                  />
                ) : (
                  <Input
                    label="Organization ID"
                    value={organizationId}
                    onChange={(e) => setOrganizationId(e.target.value)}
                    placeholder="Enter organization UUID"
                  />
                )}
              </div>
              <Button
                onClick={() => void loadRoles()}
                loading={loading}
                disabled={!accessToken || !organizationId.trim()}
              >
                Load roles
              </Button>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Create Custom Role</CardTitle>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleCreate}>
              <Stack gap="md">
                <Input
                  label="Role name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  required
                />
                <Input
                  label="Slug"
                  value={slug}
                  onChange={(e) => setSlug(e.target.value)}
                  placeholder="shift_supervisor"
                  required
                />
                <Select
                  label="Scope"
                  value={scopeType}
                  onChange={(e) => setScopeType(e.target.value as RoleScope)}
                  options={[
                    { value: 'organization', label: 'Organization' },
                    { value: 'restaurant', label: 'Restaurant' },
                    { value: 'branch', label: 'Branch' },
                  ]}
                />
                <Input
                  label="Description"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                />
                <div>
                  <Button
                    type="submit"
                    loading={creating}
                    disabled={!accessToken || !organizationId.trim()}
                  >
                    Create role
                  </Button>
                </div>
              </Stack>
            </form>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Roles ({roles.length})</CardTitle>
          </CardHeader>
          <CardContent>
            {roles.length === 0 ? (
              <p
                style={{ margin: 0, color: 'var(--muted-foreground)', fontSize: 'var(--text-sm)' }}
              >
                No roles loaded yet for this organization.
              </p>
            ) : (
              <Stack gap="sm">
                {roles.map((role) => (
                  <div
                    key={role.id}
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      padding: '8px 0',
                      borderBottom: '1px solid var(--border)',
                    }}
                  >
                    <div>
                      <strong>{role.name}</strong> <code>({role.slug})</code>
                      <p
                        style={{
                          margin: 0,
                          fontSize: 'var(--text-xs)',
                          color: 'var(--muted-foreground)',
                        }}
                      >
                        Scope: {role.scope_type}
                      </p>
                    </div>
                    <Badge variant={role.is_system ? 'primary' : 'outline'}>
                      {role.is_system ? 'System' : 'Custom'}
                    </Badge>
                  </div>
                ))}
              </Stack>
            )}
          </CardContent>
        </Card>
      </Stack>
    </SettingsLayout>
  );
}
