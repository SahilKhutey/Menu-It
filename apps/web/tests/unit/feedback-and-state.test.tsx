import { act, cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ConfirmDialog } from '@/components/common/ConfirmDialog';
import { ErrorState, LoadingState } from '@/components/common/StateViews';
import { useAsyncState } from '@/hooks/useAsyncState';
import { ToastProvider, useToast } from '@/providers/ToastProvider';

function ToastHarness() {
  const { notify } = useToast();
  return (
    <button
      type="button"
      onClick={() => notify({ title: 'Menu saved', description: 'All changes stored.', variant: 'success' })}
    >
      Trigger toast
    </button>
  );
}

function AsyncHarness({ fn }: { fn: () => Promise<string> }) {
  const { status, data, error, run } = useAsyncState<string>();
  return (
    <div>
      <button type="button" onClick={() => void run(fn)}>
        Execute
      </button>
      <span data-testid="status">{status}</span>
      {data && <span data-testid="data">{data}</span>}
      {error && <span role="alert">{error}</span>}
    </div>
  );
}

describe('P01-08 & P01-09 State Management and Feedback', () => {
  afterEach(() => {
    cleanup();
  });

  it('ToastProvider displays and dismisses notifications', async () => {
    const user = userEvent.setup();
    render(
      <ToastProvider>
        <ToastHarness />
      </ToastProvider>,
    );

    await user.click(screen.getByRole('button', { name: 'Trigger toast' }));
    expect(screen.getByRole('status').textContent).toContain('Menu saved');

    await user.click(screen.getByRole('button', { name: 'Dismiss notification' }));
    expect(screen.queryByText('Menu saved')).toBeNull();
  });

  it('ConfirmDialog handles cancel, confirm, and Escape', async () => {
    const user = userEvent.setup();
    const onConfirm = vi.fn();
    const onCancel = vi.fn();

    render(
      <ConfirmDialog
        open
        destructive
        title="Delete menu?"
        description="This action cannot be undone."
        onConfirm={onConfirm}
        onCancel={onCancel}
      />,
    );

    expect(screen.getByRole('alertdialog')).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Confirm' }));
    expect(onConfirm).toHaveBeenCalledTimes(1);

    await user.keyboard('{Escape}');
    expect(onCancel).toHaveBeenCalledTimes(1);
  });

  it('ConfirmDialog disables buttons when loading', () => {
    render(
      <ConfirmDialog
        open
        loading
        title="Deleting"
        description="Please wait"
        onConfirm={vi.fn()}
        onCancel={vi.fn()}
      />,
    );

    expect((screen.getByRole('button', { name: 'Cancel' }) as HTMLButtonElement).disabled).toBe(true);
    expect(
      (screen.getByRole('button', { name: /Processing/i }) as HTMLButtonElement).disabled,
    ).toBe(true);
  });

  it('useAsyncState transitions idle -> success and idle -> error', async () => {
    const user = userEvent.setup();
    const okFn = vi.fn().mockResolvedValue('Loaded');
    render(<AsyncHarness fn={okFn} />);

    expect(screen.getByTestId('status').textContent).toBe('idle');
    await act(async () => {
      await user.click(screen.getByRole('button', { name: 'Execute' }));
    });
    expect(screen.getByTestId('status').textContent).toBe('success');
    expect(screen.getByTestId('data').textContent).toBe('Loaded');

    cleanup();
    const failFn = vi.fn().mockRejectedValue(new Error('Network down'));
    render(<AsyncHarness fn={failFn} />);
    await act(async () => {
      await user.click(screen.getByRole('button', { name: 'Execute' }));
    });
    expect(screen.getByRole('alert').textContent).toBe('Network down');
  });

  it('LoadingState and ErrorState render accessible roles', async () => {
    const user = userEvent.setup();
    const onRetry = vi.fn();
    render(
      <div>
        <LoadingState message="Loading menus..." />
        <ErrorState message="Failed to fetch" onRetry={onRetry} />
      </div>,
    );

    expect(screen.getByRole('status').textContent).toContain('Loading menus...');
    await user.click(screen.getByRole('button', { name: 'Try again' }));
    expect(onRetry).toHaveBeenCalledTimes(1);
  });
});
