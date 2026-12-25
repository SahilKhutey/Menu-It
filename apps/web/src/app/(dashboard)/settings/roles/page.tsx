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
  Spinner,
  Stack,
} from '@menu-it/ui';
import { SettingsLayout } from '@/components/layout';
import { useActiveOrganization } from '@/hooks/useActiveOrganization';
import { useAuth } from '@/hooks/useAuth';
import { useToast } from '@/providers/ToastProvider';
import {
  roleService,
  type PermissionCatalogDTO,
  type RoleDTO,
  type RoleScope,
} from '@/services/role.service';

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
  const [deleteTarget, setDeleteTarget] = useState<RoleDTO | null>(null);
  const [permRole, setPermRole] = useState<RoleDTO | null>(null);
  const [catalog, setCatalog] = useState<PermissionCatalogDTO[]>([]);
  const [selectedPerms, setSelectedPerms] = useState<string[]>([]);
  const [loadingPerms, setLoadingPerms] = useState(false);
  const [permError, setPermError] = useState<string | null>(null);
  const [savingPerms, setSavingPerms] = useState(false);

  const openPermissionsEditor = async (role: RoleDTO) => {
    if (!accessToken || !organizationId.trim()) return;
    setError(null);
    setPermError(null);
    setCatalog([]);
    setSelectedPerms([]);
    setPermRole(role);
    setLoadingPerms(true);
    try {
      const [catRes, rolePermRes] = await Promise.all([
        roleService.listPermissions(accessToken, organizationId.trim()),
        roleService.getRolePermissions(accessToken, organizationId.trim(), role.id),
      ]);
      setCatalog(catRes.data ?? []);
      setSelectedPerms(rolePermRes.data ?? []);
    } catch (err) {
      setPermError(err instanceof Error ? err.message : 'Unable to load role permissions.');
    } finally {
      setLoadingPerms(false);
    }
  };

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
      setRoles([]);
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
                    onChange={(e) => {
                      setRoles([]);
                      setOrganizationId(e.target.value);
                    }}
                    options={organizations.map((org) => ({
                      value: org.id,
                      label: `${org.name} (${org.role})`,
                    }))}
                  />
                ) : (
                  <Input
                    label="Organization ID"
                    value={organizationId}
                    onChange={(e) => {
                      setRoles([]);
                      setOrganizationId(e.target.value);
                    }}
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
                        {role.description ? ` · ${role.description}` : ''}
                      </p>
                    </div>
                    <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                      <Badge variant={role.is_system ? 'primary' : 'outline'}>
                        {role.is_system ? 'System' : 'Custom'}
                      </Badge>
                      {!role.is_system && (
                        <>
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => void openPermissionsEditor(role)}
                          >
                            Permissions
                          </Button>
                          <Button size="sm" variant="outline" onClick={() => setDeleteTarget(role)}>
                            Delete
                          </Button>
                        </>
                      )}
                    </div>
                  </div>
                ))}
              </Stack>
            )}
          </CardContent>
        </Card>
      </Stack>
      <Dialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        title="Delete custom role?"
        description={
          deleteTarget
            ? `Permanently delete "${deleteTarget.name}" (${deleteTarget.slug})?`
            : undefined
        }
      >
        <DialogFooter>
          <Button variant="outline" onClick={() => setDeleteTarget(null)}>
            Cancel
          </Button>
          <Button
            variant="destructive"
            onClick={async () => {
              const target = deleteTarget;
              setDeleteTarget(null);
              if (!target || !accessToken || !organizationId.trim()) return;
              setError(null);
              try {
                await roleService.deleteRole(accessToken, organizationId.trim(), target.id);
                notify({ title: `Deleted role ${target.name}`, variant: 'info' });
                await loadRoles();
              } catch (err) {
                setError(err instanceof Error ? err.message : 'Unable to delete role.');
              }
            }}
          >
            Delete Role
          </Button>
        </DialogFooter>
      </Dialog>
      <Dialog
        open={Boolean(permRole)}
        onClose={() => {
          if (!savingPerms) {
            setPermError(null);
            setPermRole(null);
          }
        }}
        title={permRole ? `Permissions — ${permRole.name}` : 'Permissions'}
        description="Toggle permissions granted to members assigned this custom role."
      >
        <Stack gap="sm">
          {permError && <Alert variant="destructive">{permError}</Alert>}
          {loadingPerms ? (
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '12px 0' }}>
              <Spinner />
              <span>Loading permissions...</span>
            </div>
          ) : (
            <div style={{ maxHeight: 320, overflowY: 'auto', display: 'grid', gap: 8 }}>
              {catalog.map((perm) => {
                const checked = selectedPerms.includes(perm.name);
                return (
                  <Checkbox
                    key={perm.id}
                    label={`${perm.name}${perm.description ? ` — ${perm.description}` : ''}`}
                    checked={checked}
                    onChange={(e) => {
                      const isChecked = e.target.checked;
                      setSelectedPerms((prev) =>
                        isChecked ? [...prev, perm.name] : prev.filter((p) => p !== perm.name),
                      );
                    }}
                  />
                );
              })}
              {catalog.length === 0 && !permError && (
                <p style={{ margin: 0, color: 'var(--muted-foreground)', fontSize: 13 }}>
                  No permission definitions found.
                </p>
              )}
            </div>
          )}
          <DialogFooter>
            <Button
              variant="outline"
              disabled={savingPerms}
              onClick={() => {
                setPermError(null);
                setPermRole(null);
              }}
            >
              Cancel
            </Button>
            <Button
              loading={savingPerms}
              disabled={loadingPerms || Boolean(permError && catalog.length === 0)}
              onClick={async () => {
                if (!permRole || !accessToken || !organizationId.trim()) return;
                setSavingPerms(true);
                setPermError(null);
                try {
                  await roleService.setRolePermissions(
                    accessToken,
                    organizationId.trim(),
                    permRole.id,
                    selectedPerms,
                  );
                  notify({ title: `Saved permissions for ${permRole.name}`, variant: 'success' });
                  setPermRole(null);
                } catch (err) {
                  setPermError(err instanceof Error ? err.message : 'Unable to save permissions.');
                } finally {
                  setSavingPerms(false);
                }
              }}
            >
              Save Permissions
            </Button>
          </DialogFooter>
        </Stack>
      </Dialog>
    </SettingsLayout>
  );
}
