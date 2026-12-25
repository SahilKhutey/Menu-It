#!/usr/bin/env bash
set -euo pipefail

COMPOSE_FILE="${COMPOSE_FILE:-deployment/docker-compose.yml}"
POSTGRES_USER="${POSTGRES_USER:-menu_it}"
POSTGRES_DB="${POSTGRES_DB:-menu_it}"
TIMESTAMP=$(date +"%Y%m%d_%H%M%S")
BACKUP_DIR="./backups/$TIMESTAMP"
mkdir -p "$BACKUP_DIR"
chmod 700 "$BACKUP_DIR"
ABS_BACKUP_DIR="$(cd "$BACKUP_DIR" && pwd)"

echo "=== Creating Menu-It Snapshot Backup ($TIMESTAMP) ==="

docker compose -f "$COMPOSE_FILE" exec -T postgres \
  pg_dump -U "$POSTGRES_USER" -d "$POSTGRES_DB" --clean --if-exists > "$ABS_BACKUP_DIR/database.sql"
test -s "$ABS_BACKUP_DIR/database.sql"
chmod 600 "$ABS_BACKUP_DIR/database.sql"
echo "Database dump saved to $ABS_BACKUP_DIR/database.sql"

if docker ps --format '{{.Names}}' | grep -q '^menu-it-api$'; then
  docker run --rm \
    --volumes-from menu-it-api \
    -v "$ABS_BACKUP_DIR":/backup \
    alpine tar czf /backup/media.tar.gz -C /app/storage .
  chmod 600 "$ABS_BACKUP_DIR/media.tar.gz"
  echo "Media storage archived to $ABS_BACKUP_DIR/media.tar.gz"
else
  echo "Warning: menu-it-api container is not running; skipped local /app/storage archive."
fi

echo "=== Backup Completed Successfully ==="
