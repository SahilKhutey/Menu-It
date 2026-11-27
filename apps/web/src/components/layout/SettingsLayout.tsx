import type { ReactNode } from 'react';
import { PageContainer, type BreadcrumbItem } from '@/components/shell/PageContainer';

export interface SettingsLayoutProps {
  title?: string;
  description?: string;
  breadcrumbs?: BreadcrumbItem[];
  actions?: ReactNode;
  sidebar?: ReactNode;
  children: ReactNode;
}

export function SettingsLayout({
  title = 'Settings',
  description,
  breadcrumbs,
  actions,
  sidebar,
  children,
}: SettingsLayoutProps) {
  return (
    <PageContainer
      title={title}
      description={description}
      breadcrumbs={breadcrumbs}
      actions={actions}
    >
      <div className={sidebar ? 'settings-layout settings-layout--with-nav' : 'settings-layout'}>
        {sidebar && <aside className="settings-layout__nav">{sidebar}</aside>}
        <div className="settings-layout__panel">{children}</div>
      </div>
    </PageContainer>
  );
}
