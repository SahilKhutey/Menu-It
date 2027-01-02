'use client';

import { Component, type ErrorInfo, type ReactNode } from 'react';
import Link from 'next/link';
import { Alert, Button, Card, CardContent, CardHeader, CardTitle, Stack } from '@menu-it/ui';

export interface ErrorBoundaryProps {
  children: ReactNode;
  fallbackTitle?: string;
}

interface ErrorBoundaryState {
  hasError: boolean;
  message: string | null;
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = { hasError: false, message: null };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error?.message || 'An unexpected interface error occurred.',
    };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('Module ErrorBoundary caught error.', {
      message: error?.message,
      componentStack: info?.componentStack,
    });
  }

  handleReset = () => {
    this.setState({ hasError: false, message: null });
  };

  render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    return (
      <Card>
        <CardHeader>
          <CardTitle>{this.props.fallbackTitle ?? 'Something went wrong in this view'}</CardTitle>
        </CardHeader>
        <CardContent>
          <Stack gap="md">
            <Alert variant="destructive">
              {this.state.message ?? 'An unexpected interface error occurred.'}
            </Alert>
            <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
              <Button onClick={this.handleReset}>Try again</Button>
              <Link href="/dashboard">
                <Button variant="outline">Back to Dashboard</Button>
              </Link>
            </div>
          </Stack>
        </CardContent>
      </Card>
    );
  }
}
