#!/usr/bin/env bash
set -Eeuo pipefail

RESTORE_TARGET="${1:-/tmp/menu-it-media-restore}"
PASSWORD_FILE="${RESTIC_PASSWORD_FILE:?RESTIC_PASSWORD_FILE must be configured}"
REPOSITORY="${RESTIC_REPOSITORY:?RESTIC_REPOSITORY must be configured}"

export RESTIC_REPOSITORY="$REPOSITORY"
export RESTIC_PASSWORD_FILE="$PASSWORD_FILE"

rm -rf "$RESTORE_TARGET"
mkdir -p "$RESTORE_TARGET"

restic snapshots
restic check
restic restore latest \
  --target "$RESTORE_TARGET" \
  --tag menu-it-media

echo "[restore-media-test] Restored media preview:"
find "$RESTORE_TARGET" -type f | head -n 20
