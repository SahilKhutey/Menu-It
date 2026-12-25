import React, { type CSSProperties, type ReactNode } from 'react';
import './alert.css';

export type AlertVariant = 'info' | 'success' | 'warning' | 'destructive';

export interface AlertProps {
  variant?: AlertVariant;
  title?: string;
  children: ReactNode;
  onDismiss?: () => void;
  className?: string;
  style?: CSSProperties;
}

export function Alert({
  variant = 'info',
  title,
  children,
  onDismiss,
  className,
  style,
}: AlertProps) {
  const role = variant === 'destructive' || variant === 'warning' ? 'alert' : 'status';

  return (
    <div
      role={role}
      className={['ui-alert', `ui-alert--${variant}`, className].filter(Boolean).join(' ')}
      style={style}
    >
      <div className="ui-alert__content">
        {title && <p className="ui-alert__title">{title}</p>}
        <div className="ui-alert__body">{children}</div>
      </div>
      {onDismiss && (
        <button
          type="button"
          className="ui-alert__dismiss"
          onClick={onDismiss}
          aria-label="Dismiss alert"
        >
          ×
        </button>
      )}
    </div>
  );
}
