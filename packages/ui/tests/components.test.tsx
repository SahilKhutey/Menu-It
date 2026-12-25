import React from 'react';
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  Alert,
  Button,
  Checkbox,
  Input,
  Pagination,
  Progress,
  Select,
  Spinner,
  Switch,
  Textarea,
} from '../src';

describe('@menu-it/ui components', () => {
  afterEach(() => {
    cleanup();
  });

  it('Button handles click and loading disabled state', async () => {
    const user = userEvent.setup();
    const onClick = vi.fn();
    render(<Button onClick={onClick}>Save</Button>);

    await user.click(screen.getByRole('button', { name: 'Save' }));
    expect(onClick).toHaveBeenCalledTimes(1);

    cleanup();
    render(<Button loading>Saving</Button>);
    expect((screen.getByRole('button') as HTMLButtonElement).disabled).toBe(true);
  });

  it('Input, Textarea, and Select expose accessible labels and errors', () => {
    render(
      <div>
        <Input label="Email" error="Invalid email" />
        <Textarea label="Notes" hint="Optional" />
        <Select
          label="Role"
          options={[
            { value: 'owner', label: 'Owner' },
            { value: 'staff', label: 'Staff' },
          ]}
        />
      </div>,
    );

    expect(screen.getByLabelText('Email').getAttribute('aria-invalid')).toBe('true');
    expect(screen.getByRole('alert').textContent).toBe('Invalid email');
    expect(screen.getByLabelText('Notes')).toBeTruthy();
    expect(screen.getByLabelText('Role')).toBeTruthy();
  });

  it('Checkbox and Switch toggle state accessibly', async () => {
    const user = userEvent.setup();
    const onCheckedChange = vi.fn();
    render(
      <div>
        <Checkbox label="Accept terms" />
        <Switch checked={false} onCheckedChange={onCheckedChange} label="Dark mode" />
      </div>,
    );

    const checkbox = screen.getByRole('checkbox', { name: 'Accept terms' }) as HTMLInputElement;
    await user.click(checkbox);
    expect(checkbox.checked).toBe(true);

    const sw = screen.getByRole('switch', { name: /Dark mode/i });
    await user.click(sw);
    expect(onCheckedChange).toHaveBeenCalledWith(true);
  });

  it('Alert, Spinner, Progress, and Pagination render semantic roles', async () => {
    const user = userEvent.setup();
    const onPageChange = vi.fn();
    render(
      <div>
        <Alert variant="destructive" title="Error">
          Failed to save
        </Alert>
        <Spinner label="Loading data" />
        <Progress value={40} max={100} label="Upload" />
        <Pagination page={2} totalPages={5} onPageChange={onPageChange} />
      </div>,
    );

    expect(screen.getByRole('alert').textContent).toContain('Failed to save');
    expect(screen.getByRole('status', { name: 'Loading data' })).toBeTruthy();
    expect(screen.getByRole('progressbar', { name: 'Upload' }).getAttribute('aria-valuenow')).toBe(
      '40',
    );
    await user.click(screen.getByRole('button', { name: 'Next' }));
    expect(onPageChange).toHaveBeenCalledWith(3);
  });
});
