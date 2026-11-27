import { EmptyState } from '@menu-it/ui';
import { PageContainer } from '@/components/shell';

export default function CustomersModulePage() {
  return (
    <PageContainer title="Customers" description="View customer profiles, reviews, and loyalty.">
      <EmptyState
        title="Customer engagement module"
        description="Customer directory and loyalty insights will appear here."
      />
    </PageContainer>
  );
}
