'use client';

import { useEffect, useState } from 'react';
import { Badge } from '@menu-it/ui';
import { checkBackendHealth, type BackendHealth } from '@/services/health-service';

type HealthState =
  { phase: 'checking' } | { phase: 'healthy'; health: BackendHealth } | { phase: 'unavailable' };

/**
 * Displays live API health status from the backend /health probe without blocking SSR.
 */
export function BackendHealthStatus() {
  const [state, setState] = useState<HealthState>({ phase: 'checking' });

  useEffect(() => {
    let cancelled = false;

    checkBackendHealth()
      .then((health) => {
        if (!cancelled) {
          setState(
            health.status === 'healthy' ? { phase: 'healthy', health } : { phase: 'unavailable' },
          );
        }
      })
      .catch(() => {
        if (!cancelled) {
          setState({ phase: 'unavailable' });
        }
      });

    return () => {
      cancelled = true;
    };
  }, []);

  if (state.phase === 'checking') {
    return (
      <Badge variant="outline" aria-live="polite">
        Checking API…
      </Badge>
    );
  }

  if (state.phase === 'healthy') {
    return (
      <Badge
        variant="success"
        aria-live="polite"
        title={`${state.health.application} v${state.health.version}`}
      >
        API Healthy ({state.health.version})
      </Badge>
    );
  }

  return (
    <Badge variant="warning" aria-live="polite">
      API Unavailable
    </Badge>
  );
}
