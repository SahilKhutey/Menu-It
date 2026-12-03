import React, { type HTMLAttributes } from 'react';
import '../../styles/accessibility.css';

export function VisuallyHidden({ children, className, ...props }: HTMLAttributes<HTMLSpanElement>) {
  return (
    <span className={['visually-hidden', className].filter(Boolean).join(' ')} {...props}>
      {children}
    </span>
  );
}
