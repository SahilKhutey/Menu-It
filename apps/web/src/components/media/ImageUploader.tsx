'use client';

import { useId, useRef, useState, type ChangeEvent } from 'react';
import { Alert, Button, Progress } from '@menu-it/ui';
import { resolveMediaUrl } from '@/lib/format';
import { filesApi, validateImageFile, type UploadedFileDTO } from '@/services/files-api';

export interface ImageUploaderProps {
  label: string;
  token: string;
  organizationId: string;
  currentImageUrl?: string | null;
  helperText?: string;
  previewAlt?: string;
  disabled?: boolean;
  onUploaded: (uploaded: UploadedFileDTO) => Promise<void> | void;
  onRemove?: () => Promise<void> | void;
}

export function ImageUploader({
  label,
  token,
  organizationId,
  currentImageUrl,
  helperText = 'JPEG, PNG, or WebP up to 10 MB',
  previewAlt = 'Uploaded preview',
  disabled = false,
  onUploaded,
  onRemove,
}: ImageUploaderProps) {
  const inputId = useId();
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [progress, setProgress] = useState<number | null>(null);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const resolvedUrl = resolveMediaUrl(currentImageUrl);

  const handleFileChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    const validationError = validateImageFile(file);
    if (validationError) {
      setError(validationError);
      return;
    }

    setError(null);
    setUploading(true);
    setProgress(10);
    try {
      const res = await filesApi.uploadImage(token, organizationId, file, {
        visibility: 'public',
        onProgress: setProgress,
      });
      if (!res.data) {
        throw new Error('Upload succeeded without file metadata.');
      }
      await onUploaded(res.data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Image upload failed.');
    } finally {
      setUploading(false);
      setProgress(null);
    }
  };

  return (
    <div
      style={{
        border: '1px solid var(--border-color, #e5e7eb)',
        borderRadius: '8px',
        padding: '12px',
        display: 'grid',
        gap: '10px',
      }}
    >
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: '8px',
        }}
      >
        <div>
          <label
            htmlFor={inputId}
            style={{ fontWeight: 600, fontSize: '0.875rem', display: 'block' }}
          >
            {label}
          </label>
          <span className="page-subtitle" style={{ fontSize: '0.75rem' }}>
            {helperText}
          </span>
        </div>
        <div style={{ display: 'flex', gap: '8px' }}>
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={disabled || uploading}
            loading={uploading}
            onClick={() => inputRef.current?.click()}
          >
            {resolvedUrl ? 'Replace Image' : 'Upload Image'}
          </Button>
          {resolvedUrl && onRemove && (
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={disabled || uploading}
              onClick={async () => {
                setError(null);
                try {
                  await onRemove();
                } catch (err) {
                  setError(err instanceof Error ? err.message : 'Unable to remove image.');
                }
              }}
            >
              Remove
            </Button>
          )}
        </div>
      </div>

      <input
        ref={inputRef}
        id={inputId}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        onChange={handleFileChange}
        disabled={disabled || uploading}
        style={{
          position: 'absolute',
          width: '1px',
          height: '1px',
          opacity: 0,
          pointerEvents: 'none',
        }}
      />

      {uploading && progress !== null && (
        <Progress value={progress} max={100} label="Uploading image" />
      )}

      {error && <Alert variant="destructive">{error}</Alert>}

      {resolvedUrl && (
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={resolvedUrl}
            alt={previewAlt}
            style={{
              width: '88px',
              height: '88px',
              objectFit: 'cover',
              borderRadius: '8px',
              border: '1px solid var(--border-color, #e5e7eb)',
            }}
          />
          <span className="page-subtitle" style={{ fontSize: '0.75rem' }}>
            Stored publicly for fast menu rendering
          </span>
        </div>
      )}
    </div>
  );
}
