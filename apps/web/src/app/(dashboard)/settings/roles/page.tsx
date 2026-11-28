'use client';

import { useState, type FormEvent } from 'react';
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
import { useAuth } from '@/hooks/useAuth';
import { useToast } from '@/providers/ToastProvider';
import { roleService, type RoleDTO, type RoleScope } from '@/services/role.service';

export default function RolesManagementPage() {
  const { accessToken } = useAuth();
  const { notify } = useToast();

  const [organizationId, setOrganizationId] = useState('');
  const [roles, setRoles] = useState<RoleDTO[]>([]);
  const [name, setName] = useState('');
  const [slug, setSlug] = useState('');
  const [scopeType, setScopeType] = useState<RoleScope>('organization');
  const [description, setDescription] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const loadRoles = async () => {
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
  };

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault();
    if (!accessToken || !organizationId.trim()) return;
    setError(null);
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
    }
  };

  return (
    <SettingsLayout
      title="Role Management"
      description="Configure organization, restaurant, and branch roles."
      breadcrumbs={[{ label: 'Settings', href: '/settings' }, { label: 'Roles' }]}
    >
      <Stack gap="lg">
        {error && <Alert variant="destructive">{error}</Alert>}

        <Card>
          <CardHeader>
            <CardTitle>Organization Context</CardTitle>
          </CardHeader>
          <CardContent>
            <div style={{ display: 'flex', gap: '12px', alignItems: 'flex-end' }}>
              <div style={{ flex: 1 }}>
                <Input
                  label="Organization ID"
                  value={organizationId}
                  onChange={(e) => setOrganizationId(e.target.value)}
                  placeholder="Enter organization UUID"
                />
              </div>
              <Button
                onClick={loadRoles}
                loading={loading}
                disabled={!accessToken || !organizationId}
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
                  <Button type="submit" disabled={!accessToken || !organizationId}>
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
          </CardContent>
        </Card>
      </Stack>
    </SettingsLayout>
  );
}
