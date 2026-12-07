import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ImageUploader } from '@/components/media/ImageUploader';
import { filesApi, validateImageFile } from '@/services/files-api';

describe('Phase 03 ImageUploader & Media Validation', () => {
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it('rejects unsupported formats and oversized files client-side', () => {
    const pdf = new File(['%PDF-1.4'], 'menu.pdf', { type: 'application/pdf' });
    expect(validateImageFile(pdf)).toMatch(/Unsupported file format/i);

    const empty = new File([], 'empty.png', { type: 'image/png' });
    expect(validateImageFile(empty)).toMatch(/empty/i);

    const bigBytes = new Uint8Array(10 * 1024 * 1024 + 5);
    const big = new File([bigBytes], 'huge.png', { type: 'image/png' });
    expect(validateImageFile(big)).toMatch(/10 MB/i);
  });

  it('uploads valid image, notifies parent, and triggers remove callback', async () => {
    const uploadSpy = vi.spyOn(filesApi, 'uploadImage').mockResolvedValue({
      success: true,
      data: {
        id: 'file-1',
        filename: 'dish.png',
        mime_type: 'image/png',
        size_bytes: 128,
        visibility: 'public',
        status: 'stored',
        created_at: '2026-01-01T00:00:00Z',
        content_url: '/api/v1/files/file-1/content?variant=display',
        thumbnail_url: '/api/v1/files/file-1/content?variant=thumb',
      },
      error: null,
      meta: { request_id: 'r1', timestamp: '2026-01-01T00:00:00Z' },
    });
    const onUploaded = vi.fn().mockResolvedValue(undefined);
    const onRemove = vi.fn().mockResolvedValue(undefined);

    const { rerender } = render(
      <ImageUploader
        label="Dish Photo"
        token="tok-1"
        organizationId="org-1"
        currentImageUrl={null}
        onUploaded={onUploaded}
        onRemove={onRemove}
      />,
    );

    const input = document.querySelector('input[type="file"]') as HTMLInputElement;
    const validPng = new File([new Uint8Array([0x89, 0x50, 0x4e, 0x47])], 'dish.png', {
      type: 'image/png',
    });
    fireEvent.change(input, { target: { files: [validPng] } });

    await waitFor(() => {
      expect(uploadSpy).toHaveBeenCalledWith(
        'tok-1',
        'org-1',
        validPng,
        expect.objectContaining({ visibility: 'public' }),
      );
      expect(onUploaded).toHaveBeenCalledTimes(1);
    });

    rerender(
      <ImageUploader
        label="Dish Photo"
        token="tok-1"
        organizationId="org-1"
        currentImageUrl="/api/v1/files/file-1/content?variant=display"
        previewAlt="Paneer Dish"
        onUploaded={onUploaded}
        onRemove={onRemove}
      />,
    );

    const img = screen.getByAltText('Paneer Dish') as HTMLImageElement;
    expect(img.src).toContain('/api/v1/files/file-1/content?variant=display');

    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: 'Remove' }));
    expect(onRemove).toHaveBeenCalledTimes(1);
  });
});
