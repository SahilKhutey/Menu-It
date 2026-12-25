import type { ReactNode } from 'react';
import Link from 'next/link';

export interface BreadcrumbItem {
  label: string;
  href?: string;
}

export interface PageContainerProps {
  title?: string;
  description?: string;
  breadcrumbs?: BreadcrumbItem[];
  actions?: ReactNode;
  children: ReactNode;
  className?: string;
}

export function PageContainer({
  title,
  description,
  breadcrumbs,
  actions,
  children,
  className,
}: PageContainerProps) {
  return (
    <section className={className ? `page-container ${className}` : 'page-container'}>
      {breadcrumbs && breadcrumbs.length > 0 && (
        <nav aria-label="Breadcrumb" className="page-breadcrumbs">
          <ol className="page-breadcrumbs__list">
            {breadcrumbs.map((crumb, index) => {
              const isLast = index === breadcrumbs.length - 1;
              return (
                <li key={`${crumb.label}-${index}`} className="page-breadcrumbs__item">
                  {crumb.href && !isLast ? (
                    <Link href={crumb.href} className="page-breadcrumbs__link">
                      {crumb.label}
                    </Link>
                  ) : (
                    <span aria-current={isLast ? 'page' : undefined}>{crumb.label}</span>
                  )}
                </li>
              );
            })}
          </ol>
        </nav>
      )}

      {(title || description || actions) && (
        <header className="page-container__header">
          <div className="page-container__heading">
            {title && <h1 className="page-container__title">{title}</h1>}
            {description && <p className="page-container__description">{description}</p>}
          </div>
          {actions && <div className="page-container__actions">{actions}</div>}
        </header>
      )}

      <div className="page-container__body">{children}</div>
    </section>
  );
}
