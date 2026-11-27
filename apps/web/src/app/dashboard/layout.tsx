import type { ReactNode } from 'react';
import { DashboardLayout } from '@/components/layout/DashboardLayout';

export default function DashboardRootLayout({
  children,
}: Readonly<{
  children: ReactNode;
}>) {
  return <DashboardLayout headerTitle="Workspace">{children}</DashboardLayout>;
}
