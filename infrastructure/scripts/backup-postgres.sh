#!/usr/bin/env bash
set -Eeuo pipefail

APP_DIR="${APP_DIR:-/opt/menu-it}"
COMPOSE_FILE="${COMPOSE_FILE:-infrastructure/compose/compose.menu-it.production.yaml}"
ENV_FILE="${RUNTIME_ENV_FILE:-$APP_DIR/.env.production}"
BACKUP_DIR="${BACKUP_DIR:-$APP_DIR/backups/postgres}"
TIMESTAMP="$(date -u +%Y%m%dT%H%M%SZ)"
AGE_RECIPIENT="${AGE_RECIPIENT:-}"
REMOTE="${BACKUP_REMOTE:-}"

mkdir -p "$BACKUP_DIR"
chmod 700 "$BACKUP_DIR"
cd "$APP_DIR"

RAW="$BACKUP_DIR/menu-it-$TIMESTAMP.dump"
ENCRYPTED="$RAW.age"

cleanup() {
  if [[ -n "$AGE_RECIPIENT" && -f "$ENCRYPTED" ]]; then
    rm -f "$RAW"
  fi
}
trap cleanup EXIT

echo "[1/6] Creating PostgreSQL logical backup..."
docker compose \
  --env-file "$ENV_FILE" \
  -f "$COMPOSE_FILE" \
  exec -T postgres \
  sh -c 'pg_dump -U "${POSTGRES_USER:-menu_it}" -d "${POSTGRES_DB:-menu_it}" -Fc' \
  > "$RAW"

test -s "$RAW"

echo "[2/6] Validating PostgreSQL archive..."
docker compose \
  --env-file "$ENV_FILE" \
  -f "$COMPOSE_FILE" \
  exec -T postgres \
  sh -c 'pg_restore --list' \
  < "$RAW" >/dev/null

ARTIFACT="$RAW"
if [[ -n "$AGE_RECIPIENT" ]]; then
  echo "[3/6] Encrypting backup with age..."
  age -r "$AGE_RECIPIENT" -o "$ENCRYPTED" "$RAW"
  test -s "$ENCRYPTED"
  ARTIFACT="$ENCRYPTED"
else
  echo "[3/6] AGE_RECIPIENT not set; skipping age encryption (local/rehearsal mode)."
fi

echo "[4/6] Creating SHA-256 checksum..."
sha256sum "$ARTIFACT" > "$ARTIFACT.sha256"
chmod 600 "$ARTIFACT" "$ARTIFACT.sha256"

if [[ -n "$REMOTE" ]]; then
  echo "[5/6] Uploading to independent backup storage ($REMOTE)..."
  rclone copy "$ARTIFACT" "$REMOTE/postgres/"
  rclone copy "$ARTIFACT.sha256" "$REMOTE/postgres/"

  echo "[6/6] Verifying remote artifact..."
  rclone check "$BACKUP_DIR" "$REMOTE/postgres/" \
    --include "$(basename "$ARTIFACT")" \
    --include "$(basename "$ARTIFACT").sha256" \
    --one-way
else
  echo "[5/6] BACKUP_REMOTE not set; skipping off-host upload."
fi

echo "[backup] PostgreSQL backup completed: $ARTIFACT"
