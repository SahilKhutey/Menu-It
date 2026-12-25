import type { ReactNode } from 'react';
import Link from 'next/link';
import { appConfig } from '@/config/app.config';

export interface AuthLayoutProps {
  children: ReactNode;
  title?: string;
  subtitle?: string;
}

export function AuthLayout({ children, title, subtitle }: AuthLayoutProps) {
  return (
    <div className="auth-layout">
      <header className="auth-layout__header">
        <Link href={appConfig.defaultHomeHref} className="brand">
          {appConfig.name}
        </Link>
      </header>
      <main id="main-content" tabIndex={-1} className="auth-layout__main">
        <section className="auth-layout__card">
          {(title || subtitle) && (
            <div className="auth-layout__heading">
              {title && <h1>{title}</h1>}
              {subtitle && <p>{subtitle}</p>}
            </div>
          )}
          <div className="auth-layout__body">{children}</div>
        </section>
      </main>
    </div>
  );
}
