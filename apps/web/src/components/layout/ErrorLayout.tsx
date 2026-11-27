import type { ReactNode } from 'react';
import Link from 'next/link';
import { appConfig } from '@/config/app.config';

export interface ErrorLayoutProps {
  code?: string;
  title: string;
  description: string;
  actions?: ReactNode;
}

export function ErrorLayout({ code, title, description, actions }: ErrorLayoutProps) {
  return (
    <main id="main-content" tabIndex={-1} className="error-layout">
      <section className="error-layout__card" role="alert">
        {code && <p className="error-layout__code">{code}</p>}
        <h1>{title}</h1>
        <p>{description}</p>
        <div className="error-layout__actions">
          {actions ?? (
            <Link href={appConfig.defaultHomeHref} className="primary-button">
              Return to home
            </Link>
          )}
        </div>
      </section>
    </main>
  );
}
