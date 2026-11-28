import type { ReactNode } from 'react';
import { DashboardLayout } from '@/components/layout';
import { OrganizationSwitcher } from '@/components/shell/OrganizationSwitcher';

export default function DashboardRootLayout({
  children,
}: Readonly<{
  children: ReactNode;
}>) {
  return (
    <DashboardLayout headerTitle="Workspace" contextSelector={<OrganizationSwitcher />}>
      {children}
    </DashboardLayout>
  );
}
