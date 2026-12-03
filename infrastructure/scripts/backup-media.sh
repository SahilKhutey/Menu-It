#!/usr/bin/env bash
set -Eeuo pipefail

SOURCE="${MEDIA_DIR:-/opt/menu-it/storage}"
BACKUP_DIR="${BACKUP_DIR:-/opt/menu-it/backups/media}"
PASSWORD_FILE="${RESTIC_PASSWORD_FILE:?RESTIC_PASSWORD_FILE must be configured}"
REPOSITORY="${RESTIC_REPOSITORY:?RESTIC_REPOSITORY must be configured}"

export RESTIC_REPOSITORY="$REPOSITORY"
export RESTIC_PASSWORD_FILE="$PASSWORD_FILE"

test -d "$SOURCE"
test -r "$SOURCE"
mkdir -p "$BACKUP_DIR"
chmod 700 "$BACKUP_DIR"

echo "[1/4] Initializing Restic repository if needed..."
restic snapshots >/dev/null 2>&1 || restic init

echo "[2/4] Backing up media directory ($SOURCE)..."
restic backup "$SOURCE" \
  --tag menu-it-media \
  --host menu-it-production

echo "[3/4] Applying retention policy..."
restic forget \
  --tag menu-it-media \
  --keep-hourly 48 \
  --keep-daily 30 \
  --keep-weekly 8 \
  --keep-monthly 12 \
  --prune

echo "[4/4] Verifying repository integrity..."
restic check

echo "[backup-media] Media backup completed."
