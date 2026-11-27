import { EmptyState } from '@menu-it/ui';
import { PageContainer } from '@/components/shell';

export default function AnalyticsModulePage() {
  return (
    <PageContainer title="Analytics" description="Sales reports and operational performance.">
      <EmptyState
        title="Analytics & insights module"
        description="Revenue, order volume, and menu performance dashboards will appear here."
      />
    </PageContainer>
  );
}
