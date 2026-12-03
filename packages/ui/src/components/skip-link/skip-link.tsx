import React, { type AnchorHTMLAttributes } from 'react';
import '../../styles/accessibility.css';

export interface SkipLinkProps extends AnchorHTMLAttributes<HTMLAnchorElement> {
  targetId?: string;
}

export function SkipLink({
  targetId = 'main-content',
  children = 'Skip to main content',
  className,
  href,
  ...props
}: SkipLinkProps) {
  return (
    <a
      href={href ?? `#${targetId}`}
      className={['skip-link', className].filter(Boolean).join(' ')}
      {...props}
    >
      {children}
    </a>
  );
}
