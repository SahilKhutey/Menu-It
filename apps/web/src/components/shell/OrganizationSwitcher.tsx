'use client';

import { useActiveOrganization } from '@/hooks/useActiveOrganization';

export function OrganizationSwitcher() {
  const { organizations, activeOrganization, loading, switchOrganization } =
    useActiveOrganization();

  if (organizations.length === 0) {
    return null;
  }

  return (
    <label style={{ display: 'inline-flex', alignItems: 'center', gap: '8px' }}>
      <span className="nav-group__title" style={{ margin: 0, padding: 0 }}>
        Org
      </span>
      <select
        aria-label="Active organization"
        value={activeOrganization?.id ?? ''}
        disabled={loading}
        onChange={(e) => {
          if (e.target.value) {
            void switchOrganization(e.target.value);
          }
        }}
        className="ui-select"
        style={{ minHeight: '36px', width: 'auto', minWidth: '160px' }}
      >
        {organizations.map((org) => (
          <option key={org.id} value={org.id}>
            {org.name} ({org.role})
          </option>
        ))}
      </select>
    </label>
  );
}
