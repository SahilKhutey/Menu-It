#!/usr/bin/env bash
set -Eeuo pipefail

APP_DIR="${APP_DIR:-/opt/menu-it}"
BACKUP_DIR="${BACKUP_DIR:-$APP_DIR/backups}"
COMPOSE_FILE="${COMPOSE_FILE:-infrastructure/compose/compose.menu-it.production.yaml}"

mkdir -p "$BACKUP_DIR"
chmod 700 "$BACKUP_DIR"

STAMP="$(date -u +%Y%m%dT%H%M%SZ)"
BACKUP_FILE="$BACKUP_DIR/menu-it-$STAMP.dump"

cd "$APP_DIR"

docker compose -f "$COMPOSE_FILE" exec -T postgres \
  sh -c 'pg_dump -U "${POSTGRES_USER:-menu_it}" -d "${POSTGRES_DB:-menu_it}" -Fc' \
  > "$BACKUP_FILE"

test -s "$BACKUP_FILE"

docker compose -f "$COMPOSE_FILE" exec -T postgres \
  pg_restore --list < "$BACKUP_FILE" >/dev/null

chmod 600 "$BACKUP_FILE"

echo "[backup] Backup created and archive listing validated: $BACKUP_FILE"
