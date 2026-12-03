'use client';

import React, { useEffect, useId, useRef } from 'react';
import '../../styles/accessibility.css';

export interface FormErrorItem {
  id: string;
  label: string;
  message: string;
}

export interface ErrorSummaryProps {
  errors: FormErrorItem[];
  title?: string;
  focusOnError?: boolean;
}

export function ErrorSummary({
  errors,
  title = 'Please correct the following errors',
  focusOnError = true,
}: ErrorSummaryProps) {
  const headingId = useId();
  const containerRef = useRef<HTMLElement>(null);

  useEffect(() => {
    if (focusOnError && errors.length > 0) {
      containerRef.current?.focus();
    }
  }, [errors, focusOnError]);

  if (errors.length === 0) return null;

  return (
    <section
      ref={containerRef}
      aria-labelledby={headingId}
      role="alert"
      tabIndex={-1}
      className="ui-error-summary"
    >
      <h2 id={headingId} className="ui-error-summary__title">
        {title}
      </h2>
      <ul className="ui-error-summary__list">
        {errors.map((error) => (
          <li key={error.id}>
            <a className="ui-error-summary__link" href={`#${error.id}`}>
              {error.label}: {error.message}
            </a>
          </li>
        ))}
      </ul>
    </section>
  );
}
