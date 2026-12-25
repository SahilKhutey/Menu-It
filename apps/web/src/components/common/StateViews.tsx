'use client';

import type { ReactNode } from 'react';
import { Alert, Button, EmptyState, Spinner } from '@menu-it/ui';

export interface LoadingStateProps {
  message?: string;
}

export function LoadingState({ message = 'Loading...' }: LoadingStateProps) {
  return (
    <div className="ui-state-box" role="status" aria-live="polite">
      <Spinner size="md" decorative />
      <p className="ui-state-box__text">{message}</p>
    </div>
  );
}

export interface ErrorStateProps {
  title?: string;
  message: string;
  onRetry?: () => void;
}

export function ErrorState({
  title = 'Unable to load information',
  message,
  onRetry,
}: ErrorStateProps) {
  return (
    <Alert variant="destructive" title={title}>
      <p style={{ margin: '0 0 8px' }}>{message}</p>
      {onRetry && (
        <Button size="sm" variant="outline" onClick={onRetry}>
          Try again
        </Button>
      )}
    </Alert>
  );
}

export interface EmptyStateViewProps {
  title: string;
  description?: string;
  action?: ReactNode;
}

export function EmptyStateView({ title, description, action }: EmptyStateViewProps) {
  return <EmptyState title={title} description={description} action={action} />;
}
