import { PlatformDirectoryClient } from '@/components/PlatformDirectoryClient';

export default function AdminOrganizationsDirectoryPage() {
  return (
    <PlatformDirectoryClient
      kind="organizations"
      title="Organization Directory"
      sectionTitle="Platform Tenant Governance"
      unauthDescription="Sign in with a Platform Administrator account to inspect organization lifecycles and support access."
    />
  );
}
