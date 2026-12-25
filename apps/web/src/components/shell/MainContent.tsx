import type { ReactNode } from 'react';

export interface MainContentProps {
  children: ReactNode;
  className?: string;
}

export function MainContent({ children, className }: MainContentProps) {
  return (
    <main
      id="main-content"
      tabIndex={-1}
      className={className ? `app-shell__content ${className}` : 'app-shell__content'}
    >
      {children}
    </main>
  );
}
