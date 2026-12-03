#!/usr/bin/env bash
set -Eeuo pipefail

APP_DIR="${APP_DIR:-/opt/menu-it}"
COMPOSE_FILE="${COMPOSE_FILE:-infrastructure/compose/compose.menu-it.production.yaml}"
ENV_FILE="${RUNTIME_ENV_FILE:-$APP_DIR/.env.production}"
BACKUP_FILE="${1:-}"
CONFIRM_RESTORE="${CONFIRM_RESTORE:-}"

if [[ -z "$BACKUP_FILE" || ! -s "$BACKUP_FILE" ]]; then
  echo "Usage: CONFIRM_RESTORE=YES_RESTORE_DB $0 /path/to/menu-it-TIMESTAMP.dump" >&2
  exit 1
fi

if [[ "$CONFIRM_RESTORE" != "YES_RESTORE_DB" ]]; then
  echo "[restore] Refusing restore without CONFIRM_RESTORE=YES_RESTORE_DB." >&2
  exit 1
fi

if [[ -f "$BACKUP_FILE.sha256" ]]; then
  sha256sum -c "$BACKUP_FILE.sha256"
fi

cd "$APP_DIR"

docker compose \
  --env-file "$ENV_FILE" \
  -f "$COMPOSE_FILE" \
  exec -T postgres \
  sh -c 'pg_restore --clean --if-exists --no-owner -U "${POSTGRES_USER:-menu_it}" -d "${POSTGRES_DB:-menu_it}"' \
  < "$BACKUP_FILE"

echo "[restore] Database restored from: $BACKUP_FILE"
