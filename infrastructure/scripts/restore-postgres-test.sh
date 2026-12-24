#!/usr/bin/env bash
set -Eeuo pipefail

BACKUP_FILE="${1:?Usage: restore-postgres-test.sh backup.dump[.age]}"
IDENTITY_FILE="${AGE_IDENTITY_FILE:-}"
TEST_CONTAINER="menu-it-restore-test"
TEST_DB="menu_it_restore_test"
TEST_PASSWORD="$(openssl rand -hex 24)"
TEMP_DUMP="$(mktemp)"

cleanup() {
  rm -f "$TEMP_DUMP"
}
trap cleanup EXIT

echo "[1/6] Verifying backup file..."
test -s "$BACKUP_FILE"

if [[ "$BACKUP_FILE" == *.age ]]; then
  : "${IDENTITY_FILE:?AGE_IDENTITY_FILE must be set for .age backups}"
  echo "[2/6] Decrypting backup..."
  age -d -i "$IDENTITY_FILE" "$BACKUP_FILE" > "$TEMP_DUMP"
else
  echo "[2/6] Using unencrypted dump..."
  cp "$BACKUP_FILE" "$TEMP_DUMP"
fi
test -s "$TEMP_DUMP"

echo "[3/6] Starting isolated PostgreSQL container..."
docker rm -f "$TEST_CONTAINER" >/dev/null 2>&1 || true
docker run -d \
  --name "$TEST_CONTAINER" \
  -e POSTGRES_PASSWORD="$TEST_PASSWORD" \
  -e POSTGRES_DB="$TEST_DB" \
  postgres:17-alpine

echo "[4/6] Waiting for PostgreSQL readiness..."
for _attempt in $(seq 1 40); do
  if docker exec "$TEST_CONTAINER" pg_isready -U postgres -d "$TEST_DB" >/dev/null 2>&1; then
    break
  fi
  sleep 2
done
docker exec "$TEST_CONTAINER" pg_isready -U postgres -d "$TEST_DB"

echo "[5/6] Restoring into isolated database..."
docker exec -i "$TEST_CONTAINER" \
  pg_restore \
  -U postgres \
  -d "$TEST_DB" \
  --no-owner \
  --no-privileges \
  --exit-on-error \
  < "$TEMP_DUMP"

echo "[6/6] Checking restored database..."
docker exec "$TEST_CONTAINER" \
  psql -U postgres -d "$TEST_DB" \
  -c "SELECT current_database(), current_timestamp;"

echo "[restore-test] Isolated restore completed in container: $TEST_CONTAINER"
