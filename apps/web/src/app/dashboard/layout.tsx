import type { ReactNode } from 'react';
import { DashboardLayout } from '@/components/layout';
import { OrganizationSwitcher } from '@/components/shell/OrganizationSwitcher';
import { UnauthNotice } from '@/components/shell/UnauthNotice';
import { UserMenu } from '@/components/shell/UserMenu';

export default function DashboardRootLayout({
  children,
}: Readonly<{
  children: ReactNode;
}>) {
  return (
    <DashboardLayout
      headerTitle="Workspace"
      contextSelector={<OrganizationSwitcher />}
      userMenuSlot={<UserMenu />}
    >
      <UnauthNotice />
      {children}
    </DashboardLayout>
  );
}
