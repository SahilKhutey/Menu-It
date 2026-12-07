import { apiRequest } from './api-client';

export const ALLOWED_IMAGE_MIME_TYPES = ['image/jpeg', 'image/png', 'image/webp'] as const;
export const MAX_IMAGE_UPLOAD_BYTES = 10 * 1024 * 1024;

export interface UploadedFileDTO {
  id: string;
  filename: string;
  mime_type: string;
  size_bytes: number;
  visibility: string;
  status: string;
  created_at: string;
  content_url: string | null;
  thumbnail_url: string | null;
}

export function validateImageFile(file: File): string | null {
  if (!ALLOWED_IMAGE_MIME_TYPES.includes(file.type as (typeof ALLOWED_IMAGE_MIME_TYPES)[number])) {
    return 'Unsupported file format. Please upload a JPEG, PNG, or WebP image.';
  }
  if (file.size <= 0) {
    return 'Selected file is empty.';
  }
  if (file.size > MAX_IMAGE_UPLOAD_BYTES) {
    return 'Image exceeds the 10 MB maximum file size limit.';
  }
  return null;
}

export const filesApi = {
  async uploadImage(
    token: string,
    organizationId: string,
    file: File,
    options?: {
      visibility?: 'public' | 'tenant_private';
      onProgress?: (percent: number) => void;
    },
  ) {
    const validationError = validateImageFile(file);
    if (validationError) {
      throw new Error(validationError);
    }

    options?.onProgress?.(20);
    const body = new FormData();
    body.append('file', file);
    body.append('visibility', options?.visibility ?? 'public');

    options?.onProgress?.(55);
    const response = await apiRequest<UploadedFileDTO>('/files', {
      method: 'POST',
      token,
      headers: { 'X-Organization-ID': organizationId },
      body,
    });
    options?.onProgress?.(100);
    return response;
  },

  deleteFile(token: string, organizationId: string, fileId: string) {
    return apiRequest<{ status: string; id: string }>(`/files/${fileId}`, {
      method: 'DELETE',
      token,
      headers: { 'X-Organization-ID': organizationId },
    });
  },
};
