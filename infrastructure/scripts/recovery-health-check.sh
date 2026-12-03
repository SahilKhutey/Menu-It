#!/usr/bin/env bash
set -Eeuo pipefail

TEST_CONTAINER="${1:-menu-it-restore-test}"
TEST_DB="${2:-menu_it_restore_test}"
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

docker exec -i "$TEST_CONTAINER" \
  psql -U postgres -d "$TEST_DB" \
  -v ON_ERROR_STOP=1 \
  < "$SCRIPT_DIR/verify-restored-database.sql"

echo "[recovery-health] Restored database verification queries succeeded."
