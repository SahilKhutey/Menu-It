'use client';

import { useEffect, useState } from 'react';

export function NetworkStatusBanner() {
  const [online, setOnline] = useState(true);
  const [showReconnected, setShowReconnected] = useState(false);

  useEffect(() => {
    if (typeof navigator !== 'undefined') {
      setOnline(navigator.onLine);
    }

    let timer: ReturnType<typeof setTimeout> | null = null;

    const handleOffline = () => {
      if (timer) clearTimeout(timer);
      setShowReconnected(false);
      setOnline(false);
    };

    const handleOnline = () => {
      setOnline(true);
      setShowReconnected(true);
      timer = setTimeout(() => setShowReconnected(false), 3000);
    };

    window.addEventListener('offline', handleOffline);
    window.addEventListener('online', handleOnline);
    return () => {
      if (timer) clearTimeout(timer);
      window.removeEventListener('offline', handleOffline);
      window.removeEventListener('online', handleOnline);
    };
  }, []);

  if (online && !showReconnected) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      data-testid="network-status-banner"
      style={{
        padding: '8px 16px',
        textAlign: 'center',
        fontSize: '0.875rem',
        fontWeight: 600,
        background: online ? '#15803d' : '#b45309',
        color: '#ffffff',
      }}
    >
      {online
        ? 'Back online — live updates resumed.'
        : 'You appear to be offline — changes may not save until connection returns.'}
    </div>
  );
}
