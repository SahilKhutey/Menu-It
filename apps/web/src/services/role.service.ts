import { apiRequest } from '@/services/api-client';

export type RoleScope = 'platform' | 'organization' | 'restaurant' | 'branch' | 'customer';

export interface PermissionCatalogDTO {
  id: string;
  name: string;
  resource: string;
  action: string;
  description: string | null;
}

export interface RoleDTO {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  scope_type: RoleScope;
  is_system: boolean;
  organization_id: string | null;
  created_at: string;
  updated_at: string;
}

export interface CreateRolePayload {
  name: string;
  slug: string;
  description?: string;
  scope_type: RoleScope;
}

function orgHeaders(organizationId: string): Record<string, string> {
  return { 'X-Organization-ID': organizationId };
}

export const roleService = {
  listPermissions(token: string, organizationId: string) {
    return apiRequest<PermissionCatalogDTO[]>('/permissions', {
      method: 'GET',
      token,
      headers: orgHeaders(organizationId),
    });
  },

  listRoles(token: string, organizationId: string) {
    return apiRequest<RoleDTO[]>('/roles', {
      method: 'GET',
      token,
      headers: orgHeaders(organizationId),
    });
  },

  createRole(token: string, organizationId: string, payload: CreateRolePayload) {
    return apiRequest<RoleDTO>('/roles', {
      method: 'POST',
      token,
      headers: orgHeaders(organizationId),
      body: JSON.stringify(payload),
    });
  },

  deleteRole(token: string, organizationId: string, roleId: string) {
    return apiRequest<{ message: string }>(`/roles/${roleId}`, {
      method: 'DELETE',
      token,
      headers: orgHeaders(organizationId),
    });
  },

  getRolePermissions(token: string, organizationId: string, roleId: string) {
    return apiRequest<string[]>(`/roles/${roleId}/permissions`, {
      method: 'GET',
      token,
      headers: orgHeaders(organizationId),
    });
  },

  setRolePermissions(token: string, organizationId: string, roleId: string, permissions: string[]) {
    return apiRequest<string[]>(`/roles/${roleId}/permissions`, {
      method: 'PUT',
      token,
      headers: orgHeaders(organizationId),
      body: JSON.stringify({ permissions }),
    });
  },
};
