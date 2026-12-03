#!/usr/bin/env bash
set -Eeuo pipefail

API_URL="${API_SMOKE_URL:-http://127.0.0.1:8000/api/v1/health}"
WEB_URL="${WEB_SMOKE_URL:-http://127.0.0.1:3000/}"
ADMIN_URL="${ADMIN_SMOKE_URL:-http://127.0.0.1:3001/}"

check_url() {
  local name="$1"
  local url="$2"

  echo "[smoke] Checking $name ($url)"

  curl --fail --silent --show-error \
    --retry 10 \
    --retry-delay 3 \
    --retry-connrefused \
    --max-time 10 \
    "$url" >/dev/null
}

check_url "API" "$API_URL"
check_url "Customer web" "$WEB_URL"
check_url "Admin web" "$ADMIN_URL"

echo "[smoke] All configured endpoints responded successfully."
