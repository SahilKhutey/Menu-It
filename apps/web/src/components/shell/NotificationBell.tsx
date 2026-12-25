'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { Badge, Button, Stack } from '@menu-it/ui';
import { useOptionalActiveOrganization } from '@/hooks/useActiveOrganization';
import { useOptionalAuth } from '@/hooks/useAuth';
import { notificationsApi, type NotificationItemDTO } from '@/services/notifications-api';

export function NotificationBell() {
  const auth = useOptionalAuth();
  const orgCtx = useOptionalActiveOrganization();
  const accessToken = auth?.accessToken ?? null;
  const organizationId = orgCtx?.activeOrganization?.id ?? null;

  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<NotificationItemDTO[]>([]);
  const containerRef = useRef<HTMLDivElement>(null);

  const loadNotifications = useCallback(async () => {
    if (!accessToken) {
      setItems([]);
      return;
    }
    try {
      const list = await notificationsApi.list(accessToken, organizationId);
      setItems(list);
    } catch {
      // Transient polling errors should not raise unhandled rejections
    }
  }, [accessToken, organizationId]);

  useEffect(() => {
    if (!accessToken) return;
    void loadNotifications();
    const timer = setInterval(() => void loadNotifications(), 30000);
    return () => clearInterval(timer);
  }, [accessToken, loadNotifications]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    const onClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('keydown', onKeyDown);
    document.addEventListener('mousedown', onClickOutside);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('mousedown', onClickOutside);
    };
  }, [open]);

  if (!accessToken) return null;

  const unreadCount = items.filter((n) => !n.read_at).length;

  return (
    <div ref={containerRef} style={{ position: 'relative' }}>
      <button
        type="button"
        className="app-header__icon-button"
        aria-label={unreadCount > 0 ? `Notifications (${unreadCount} unread)` : 'Notifications'}
        aria-expanded={open}
        aria-haspopup="dialog"
        onClick={() => {
          setOpen((prev) => !prev);
          if (!open) void loadNotifications();
        }}
        style={{ position: 'relative' }}
      >
        <span aria-hidden="true">🔔</span>
        {unreadCount > 0 && (
          <span
            style={{
              position: 'absolute',
              top: 2,
              right: 2,
              minWidth: 16,
              height: 16,
              padding: '0 4px',
              borderRadius: 999,
              background: '#dc2626',
              color: '#fff',
              fontSize: 10,
              fontWeight: 700,
              lineHeight: '16px',
              textAlign: 'center',
            }}
          >
            {unreadCount > 9 ? '9+' : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div
          role="dialog"
          aria-label="Notifications"
          style={{
            position: 'absolute',
            top: 'calc(100% + 8px)',
            right: 0,
            width: 320,
            maxWidth: '90vw',
            maxHeight: 420,
            overflowY: 'auto',
            background: 'var(--card)',
            color: 'var(--foreground)',
            border: '1px solid var(--border)',
            borderRadius: 12,
            boxShadow: '0 12px 30px rgba(0,0,0,0.18)',
            padding: 12,
            zIndex: 60,
          }}
        >
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              gap: 6,
              marginBottom: 10,
            }}
          >
            <strong style={{ fontSize: 14 }}>Notifications</strong>
            <div style={{ display: 'flex', gap: 4 }}>
              {unreadCount > 0 && (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={async () => {
                    try {
                      const ok = await notificationsApi.markAllRead(accessToken, organizationId);
                      if (ok) {
                        const ts = new Date().toISOString();
                        setItems((prev) =>
                          prev.map((item) => (item.read_at ? item : { ...item, read_at: ts })),
                        );
                      }
                    } catch {
                      // Leave unread badges intact on transient failure
                    }
                  }}
                >
                  Mark all read
                </Button>
              )}
              <Button variant="ghost" size="sm" onClick={() => void loadNotifications()}>
                Refresh
              </Button>
            </div>
          </div>
          {items.length === 0 ? (
            <p style={{ margin: '12px 0', fontSize: 13, color: 'var(--muted-foreground)' }}>
              You&apos;re all caught up. No notifications yet.
            </p>
          ) : (
            <Stack gap="sm">
              {items.slice(0, 15).map((n) => (
                <div
                  key={n.id}
                  style={{
                    padding: 10,
                    borderRadius: 8,
                    border: '1px solid var(--border)',
                    opacity: n.read_at ? 0.72 : 1,
                    fontSize: 13,
                  }}
                >
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      gap: 6,
                      marginBottom: 4,
                    }}
                  >
                    <strong>{n.title}</strong>
                    {!n.read_at && <Badge variant="primary">New</Badge>}
                  </div>
                  <p style={{ margin: '0 0 6px', color: 'var(--muted-foreground)', fontSize: 12 }}>
                    {n.body}
                  </p>
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                    }}
                  >
                    <span style={{ fontSize: 11, color: 'var(--muted-foreground)' }}>
                      {new Date(n.created_at).toLocaleString()}
                    </span>
                    {!n.read_at && (
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={async () => {
                          try {
                            const ok = await notificationsApi.markRead(accessToken, n.id);
                            if (ok) {
                              setItems((prev) =>
                                prev.map((item) =>
                                  item.id === n.id
                                    ? { ...item, read_at: new Date().toISOString() }
                                    : item,
                                ),
                              );
                            }
                          } catch {
                            // Leave unread badge intact on transient failure
                          }
                        }}
                      >
                        Mark read
                      </Button>
                    )}
                  </div>
                </div>
              ))}
            </Stack>
          )}
        </div>
      )}
    </div>
  );
}
