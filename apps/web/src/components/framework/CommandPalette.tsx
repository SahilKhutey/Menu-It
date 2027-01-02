'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  filterNavigationItems,
  navigationItems as defaultNavigationItems,
  type NavigationItem,
} from '@/config/navigation.config';

export interface CommandPaletteProps {
  open: boolean;
  onClose: () => void;
  items?: NavigationItem[];
  grantedPermissions?: ReadonlySet<string> | string[];
}

export function CommandPalette({
  open,
  onClose,
  items = defaultNavigationItems,
  grantedPermissions,
}: CommandPaletteProps) {
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);

  const visibleItems = useMemo(
    () => filterNavigationItems(items, grantedPermissions),
    [items, grantedPermissions],
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return visibleItems;
    return visibleItems.filter((item) => {
      const text =
        `${item.label} ${item.group} ${item.description ?? ''} ${item.href}`.toLowerCase();
      return text.includes(q);
    });
  }, [query, visibleItems]);

  useEffect(() => {
    if (open) {
      setQuery('');
      setActiveIndex(0);
      setTimeout(() => inputRef.current?.focus(), 0);
    }
  }, [open]);

  useEffect(() => {
    setActiveIndex(0);
  }, [query]);

  useEffect(() => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        setActiveIndex((prev) => (filtered.length > 0 ? (prev + 1) % filtered.length : 0));
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setActiveIndex((prev) =>
          filtered.length > 0 ? (prev - 1 + filtered.length) % filtered.length : 0,
        );
      } else if (e.key === 'Enter' && filtered[activeIndex]) {
        e.preventDefault();
        router.push(filtered[activeIndex].href);
        onClose();
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [open, filtered, activeIndex, onClose, router]);

  if (!open) return null;

  return (
    <div
      role="presentation"
      onClick={onClose}
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 80,
        background: 'rgb(0 0 0 / 50%)',
        display: 'flex',
        alignItems: 'flex-start',
        justifyContent: 'center',
        padding: '12vh 16px 16px',
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Quick navigation command palette"
        onClick={(e) => e.stopPropagation()}
        style={{
          width: '100%',
          maxWidth: 540,
          background: 'var(--surface)',
          color: 'var(--foreground)',
          border: '1px solid var(--border)',
          borderRadius: 'var(--radius-lg)',
          boxShadow: 'var(--shadow-lg)',
          overflow: 'hidden',
        }}
      >
        <div style={{ padding: 12, borderBottom: '1px solid var(--border)' }}>
          <input
            ref={inputRef}
            type="search"
            aria-label="Jump to page or module"
            placeholder="Jump to menus, QR codes, orders, kitchen, settings..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            style={{
              width: '100%',
              padding: '10px 12px',
              borderRadius: 'var(--radius-md)',
              border: '1px solid var(--border)',
              background: 'var(--background)',
              color: 'var(--foreground)',
              fontSize: '0.95rem',
            }}
          />
        </div>
        <div
          role="listbox"
          aria-label="Workspace destinations"
          style={{ maxHeight: 340, overflowY: 'auto', padding: 8 }}
        >
          {filtered.length === 0 ? (
            <p
              style={{
                margin: 0,
                padding: '20px 12px',
                textAlign: 'center',
                color: 'var(--muted-foreground)',
                fontSize: '0.875rem',
              }}
            >
              No matching pages found.
            </p>
          ) : (
            filtered.map((item, idx) => {
              const selected = idx === activeIndex;
              return (
                <button
                  key={item.id}
                  type="button"
                  role="option"
                  aria-selected={selected}
                  onMouseEnter={() => setActiveIndex(idx)}
                  onClick={() => {
                    router.push(item.href);
                    onClose();
                  }}
                  style={{
                    width: '100%',
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    gap: 12,
                    padding: '10px 12px',
                    borderRadius: 'var(--radius-md)',
                    border: 0,
                    textAlign: 'left',
                    cursor: 'pointer',
                    background: selected ? 'var(--accent)' : 'transparent',
                    color: selected ? 'var(--accent-foreground)' : 'var(--foreground)',
                  }}
                >
                  <div>
                    <div style={{ fontWeight: 600, fontSize: '0.9rem' }}>{item.label}</div>
                    {item.description && (
                      <div style={{ fontSize: '0.75rem', opacity: 0.75 }}>{item.description}</div>
                    )}
                  </div>
                  <span style={{ fontSize: '0.75rem', opacity: 0.7 }}>{item.group}</span>
                </button>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
