import { EmptyState } from '@menu-it/ui';
import { PageContainer } from '@/components/shell';

export default function TablesModulePage() {
  return (
    <PageContainer title="Tables" description="Manage dining tables and QR code assignments.">
      <EmptyState
        title="Table management module"
        description="Floor plans and table QR codes will be managed here."
      />
    </PageContainer>
  );
}
