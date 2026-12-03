import React, { useState } from 'react';
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it } from 'vitest';
import {
  Dialog,
  ErrorSummary,
  LiveRegion,
  SkipLink,
  VisuallyHidden,
  contrastRatio,
  formatCartAnnouncement,
  meetsWcagAA,
} from '../src';

describe('@menu-it/ui accessibility primitives', () => {
  afterEach(() => {
    cleanup();
  });

  it('VisuallyHidden and SkipLink render accessible landmarks and labels', () => {
    render(
      <div>
        <SkipLink />
        <VisuallyHidden>Supplemental screen reader context</VisuallyHidden>
      </div>,
    );

    const skip = screen.getByRole('link', { name: 'Skip to main content' });
    expect(skip.getAttribute('href')).toBe('#main-content');
    expect(screen.getByText('Supplemental screen reader context').className).toContain(
      'visually-hidden',
    );
  });

  it('ErrorSummary renders alert region with linked field errors', () => {
    render(
      <ErrorSummary
        errors={[
          { id: 'email', label: 'Email', message: 'Enter a valid email address' },
          { id: 'name', label: 'Full name', message: 'Name is required' },
        ]}
      />,
    );

    const summary = screen.getByRole('alert');
    expect(summary).toBeTruthy();
    expect(
      screen.getByRole('link', { name: 'Email: Enter a valid email address' }).getAttribute('href'),
    ).toBe('#email');
  });

  it('LiveRegion announces cart updates politely', () => {
    const message = formatCartAnnouncement('added', 'Margherita Pizza', 2);
    render(<LiveRegion message={message} />);
    expect(screen.getByRole('status').textContent).toBe('Added 2 of Margherita Pizza to cart.');
  });

  it('Dialog closes on Escape and restores focus to the trigger button', async () => {
    const user = userEvent.setup();
    function DialogHarness() {
      const [open, setOpen] = useState(false);
      return (
        <div>
          <button type="button" onClick={() => setOpen(true)}>
            Open dialog
          </button>
          <Dialog open={open} onClose={() => setOpen(false)} title="Customize item">
            <button type="button">Confirm choice</button>
          </Dialog>
        </div>
      );
    }

    render(<DialogHarness />);
    const trigger = screen.getByRole('button', { name: 'Open dialog' });
    await user.click(trigger);

    expect(screen.getByRole('dialog', { name: 'Customize item' })).toBeTruthy();
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(document.activeElement).toBe(trigger);
  });

  it('contrastRatio and meetsWcagAA evaluate WCAG AA thresholds', () => {
    expect(contrastRatio('#111827', '#ffffff')).toBeGreaterThanOrEqual(4.5);
    expect(meetsWcagAA('#155eef', '#ffffff', 'normal-text')).toBe(true);
    expect(meetsWcagAA('#cccccc', '#ffffff', 'normal-text')).toBe(false);
  });
});
