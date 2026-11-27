import Link from 'next/link';
import { EmptyState } from '@menu-it/ui';
import { PageContainer } from '@/components/shell';

export default function MenusModulePage() {
  return (
    <PageContainer title="Menus" description="Manage digital menus, categories, and publications.">
      <EmptyState
        title="Menu management module"
        description="Select an organization and restaurant to configure menus."
        action={
          <Link href="/dashboard/organizations" className="primary-button">
            Select Organization
          </Link>
        }
      />
    </PageContainer>
  );
}
