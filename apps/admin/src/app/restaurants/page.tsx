import { PlatformDirectoryClient } from '@/components/PlatformDirectoryClient';

export default function AdminRestaurantsDirectoryPage() {
  return (
    <PlatformDirectoryClient
      kind="restaurants"
      title="Restaurant Directory"
      sectionTitle="Registered Restaurant Brands"
      unauthDescription="Sign in with a Platform Administrator account to view cross-tenant restaurant directories."
    />
  );
}
