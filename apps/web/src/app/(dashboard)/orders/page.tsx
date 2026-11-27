import { EmptyState } from '@menu-it/ui';
import { PageContainer } from '@/components/shell';

export default function OrdersModulePage() {
  return (
    <PageContainer title="Orders" description="Monitor live restaurant orders and fulfillment.">
      <EmptyState
        title="Order operations module"
        description="Live order tracking and kitchen routing will be enabled in the Ordering phase."
      />
    </PageContainer>
  );
}
