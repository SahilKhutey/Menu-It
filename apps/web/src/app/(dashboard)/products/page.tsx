import { EmptyState } from '@menu-it/ui';
import { PageContainer } from '@/components/shell';

export default function ProductsModulePage() {
  return (
    <PageContainer title="Products" description="Manage dishes, modifiers, and pricing.">
      <EmptyState
        title="Product catalog module"
        description="Products and modifiers will be managed here in the Menu Management phase."
      />
    </PageContainer>
  );
}
