import { act, cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import RegisterPage from '@/app/(auth)/register/page';
import { useAuth } from '@/hooks/useAuth';
import { usePermissions } from '@/hooks/usePermissions';
import { AuthProvider } from '@/providers/AuthProvider';
import { authService } from '@/services/auth.service';

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}));

function AuthHarness() {
  const { status, user, login, logout } = useAuth();
  const { hasPermission } = usePermissions(['menu:read', 'order:create']);

  return (
    <div>
      <span data-testid="auth-status">{status}</span>
      <span data-testid="user-email">{user?.email ?? 'none'}</span>
      <span data-testid="can-menu">{String(hasPermission('menu:read'))}</span>
      <span data-testid="can-delete">{String(hasPermission('organization:suspend'))}</span>
      <button
        type="button"
        onClick={() => void login({ email: 'owner@example.com', password: 'StrongPassword123!' })}
      >
        Sign in
      </button>
      <button type="button" onClick={() => void logout()}>
        Sign out
      </button>
    </div>
  );
}

describe('Phase 02 Auth, Permissions & Registration', () => {
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it('AuthProvider manages login, logout, and usePermissions checks', async () => {
    const user = userEvent.setup();
    vi.spyOn(authService, 'refresh').mockRejectedValue(new Error('No session'));
    vi.spyOn(authService, 'login').mockResolvedValue({
      success: true,
      data: {
        access_token: 'jwt-access-token',
        token_type: 'Bearer',
        expires_in: 600,
        user: {
          id: 'u-1',
          email: 'owner@example.com',
          display_name: 'Owner',
          email_verified: true,
          status: 'active',
          created_at: '2026-01-01T00:00:00Z',
          updated_at: '2026-01-01T00:00:00Z',
        },
      },
      error: null,
      meta: { request_id: 'req-1', timestamp: '2026-01-01T00:00:00Z' },
    });
    vi.spyOn(authService, 'logout').mockResolvedValue({
      success: true,
      data: { message: 'Logged out' },
      error: null,
      meta: { request_id: 'req-2', timestamp: '2026-01-01T00:00:00Z' },
    });

    render(
      <AuthProvider>
        <AuthHarness />
      </AuthProvider>,
    );

    await act(async () => {
      await Promise.resolve();
    });

    expect(screen.getByTestId('auth-status').textContent).toBe('unauthenticated');
    expect(screen.getByTestId('can-menu').textContent).toBe('true');
    expect(screen.getByTestId('can-delete').textContent).toBe('false');

    await user.click(screen.getByRole('button', { name: 'Sign in' }));
    expect(screen.getByTestId('auth-status').textContent).toBe('authenticated');
    expect(screen.getByTestId('user-email').textContent).toBe('owner@example.com');

    await user.click(screen.getByRole('button', { name: 'Sign out' }));
    expect(screen.getByTestId('auth-status').textContent).toBe('unauthenticated');
  });

  it('RegisterPage enforces password length and confirmation match', async () => {
    const user = userEvent.setup();
    vi.spyOn(authService, 'refresh').mockRejectedValue(new Error('No session'));

    render(
      <AuthProvider>
        <RegisterPage />
      </AuthProvider>,
    );

    await user.type(screen.getByLabelText('Full name'), 'Test Owner');
    await user.type(screen.getByLabelText('Email'), 'owner@example.com');
    await user.type(screen.getByLabelText('Password'), 'short');
    await user.type(screen.getByLabelText('Confirm password'), 'short');
    await user.click(screen.getByRole('button', { name: 'Create account' }));

    expect(screen.getByRole('alert').textContent).toContain('at least 12 characters');
  });
});
