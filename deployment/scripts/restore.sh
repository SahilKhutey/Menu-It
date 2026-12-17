#!/usr/bin/env bash
set -euo pipefail

COMPOSE_FILE="${COMPOSE_FILE:-deployment/docker-compose.yml}"
POSTGRES_USER="${POSTGRES_USER:-menu_it}"
POSTGRES_DB="${POSTGRES_DB:-menu_it}"

if [ $# -lt 1 ]; then
  echo "Usage: $0 <backup_folder_path>" >&2
  exit 1
fi

BACKUP_DIR="$1"
if [ ! -f "$BACKUP_DIR/database.sql" ]; then
  echo "Error: $BACKUP_DIR/database.sql not found." >&2
  exit 1
fi

echo "=== Restoring Menu-It from $BACKUP_DIR ==="

docker compose -f "$COMPOSE_FILE" exec -T postgres \
  psql -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" -d "$POSTGRES_DB" < "$BACKUP_DIR/database.sql"
echo "Database restored."

if [ -f "$BACKUP_DIR/media.tar.gz" ]; then
  docker run --rm \
    --volumes-from menu-it-api \
    -v "$(pwd)/$BACKUP_DIR":/backup \
    alpine tar xzf /backup/media.tar.gz -C /app/storage
  echo "Media storage restored."
fi

docker compose -f "$COMPOSE_FILE" exec -T api alembic upgrade head
echo "=== Restoration Complete ==="
