import { PlatformDirectoryClient } from '@/components/PlatformDirectoryClient';

export default function AdminBranchesDirectoryPage() {
  return (
    <PlatformDirectoryClient
      kind="branches"
      title="Branch Directory"
      sectionTitle="Physical Locations Overview"
      unauthDescription="Sign in with a Platform Administrator account to inspect branch operational statuses."
    />
  );
}
