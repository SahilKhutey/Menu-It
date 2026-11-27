import type { ReactNode } from 'react';
import { AppShell, type AppShellProps } from '@/components/shell/AppShell';

export interface DashboardLayoutProps extends Omit<AppShellProps, 'children'> {
  children: ReactNode;
}

export function DashboardLayout({ children, ...shellProps }: DashboardLayoutProps) {
  return (
    <AppShell {...shellProps}>
      <div className="dashboard-layout">{children}</div>
    </AppShell>
  );
}
