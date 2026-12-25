# P13-10-09 File & Object Storage

- Active API (`apps/api/src/menu_it/core/config.py`) uses `LocalFileStorage(root=settings.file_storage_root)` when `FILE_STORAGE_BACKEND=local`.
- Production Compose mounts `menu_it_storage:/app/storage` on both `api` and `worker` with `FILE_STORAGE_ROOT=/app/storage`.
- Upload constraints enforced in `Settings`: `FILE_MAX_UPLOAD_BYTES=10485760` (10 MB) and `FILE_ALLOWED_MIME_TYPES=image/jpeg,image/png,image/webp,application/pdf`.
