# P13-11-04 Media Backups

Implemented in `infrastructure/scripts/backup-media.sh` and `infrastructure/scripts/restore-media-test.sh`:
- Uses `restic` against `MEDIA_DIR` (`/opt/menu-it/storage`).
- Retention: `--keep-hourly 48 --keep-daily 30 --keep-weekly 8 --keep-monthly 12 --prune`.
- Verifies repository integrity with `restic check`.
- Restores into `/tmp/menu-it-media-restore` during drills without overwriting live media.
