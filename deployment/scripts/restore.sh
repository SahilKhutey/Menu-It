#!/usr/bin/env bash
set -euo pipefail

COMPOSE_FILE="${COMPOSE_FILE:-deployment/docker-compose.yml}"
POSTGRES_USER="${POSTGRES_USER:-menu_it}"
POSTGRES_DB="${POSTGRES_DB:-menu_it}"

if [ $# -lt 1 ]; then
  echo "Usage: $0 <backup_folder_path>" >&2
  exit 1
fi

if [ "${CONFIRM_RESTORE:-}" != "YES" ]; then
  echo "Refusing destructive restore without CONFIRM_RESTORE=YES" >&2
  echo "Usage: CONFIRM_RESTORE=YES $0 <backup_folder_path>" >&2
  exit 1
fi

BACKUP_DIR="$1"
if [ ! -f "$BACKUP_DIR/database.sql" ]; then
  echo "Error: $BACKUP_DIR/database.sql not found." >&2
  exit 1
fi
ABS_BACKUP_DIR="$(cd "$BACKUP_DIR" && pwd)"

echo "=== Restoring Menu-It from $ABS_BACKUP_DIR ==="

docker compose -f "$COMPOSE_FILE" stop api worker || true
docker compose -f "$COMPOSE_FILE" up -d --wait postgres

docker compose -f "$COMPOSE_FILE" exec -T postgres \
  psql -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" -d "$POSTGRES_DB" < "$ABS_BACKUP_DIR/database.sql"
echo "Database restored."

if [ -f "$BACKUP_DIR/media.tar.gz" ]; then
  docker compose -f "$COMPOSE_FILE" create --no-recreate api
  API_CONTAINER_ID="$(docker compose -f "$COMPOSE_FILE" ps -aq api)"
  if [ -z "$API_CONTAINER_ID" ]; then
    echo "Error: Could not resolve api container to mount /app/storage volume." >&2
    exit 1
  fi
  docker run --rm \
    --volumes-from "$API_CONTAINER_ID" \
    -v "$ABS_BACKUP_DIR":/backup \
    alpine tar xzf /backup/media.tar.gz -C /app/storage
  echo "Media storage restored."
fi

docker compose -f "$COMPOSE_FILE" run --rm --no-deps api alembic upgrade head
echo "=== Restoration Complete ==="
