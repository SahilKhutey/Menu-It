import { cleanup, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { BackendHealthStatus } from '@/components/BackendHealthStatus';
import * as healthService from '@/services/health-service';

describe('BackendHealthStatus', () => {
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it('renders API Healthy badge when backend health check succeeds', async () => {
    vi.spyOn(healthService, 'checkBackendHealth').mockResolvedValue({
      status: 'healthy',
      application: 'Menu-It',
      version: '0.1.0',
    });

    render(<BackendHealthStatus />);

    expect(screen.getByText('Checking API…')).toBeTruthy();

    await waitFor(() => {
      expect(screen.getByText('API Healthy (0.1.0)')).toBeTruthy();
    });
  });

  it('renders API Unavailable badge gracefully when backend check rejects', async () => {
    vi.spyOn(healthService, 'checkBackendHealth').mockRejectedValue(
      new Error('Network unreachable'),
    );

    render(<BackendHealthStatus />);

    await waitFor(() => {
      expect(screen.getByText('API Unavailable')).toBeTruthy();
    });
  });
});
