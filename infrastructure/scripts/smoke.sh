#!/usr/bin/env bash
set -Eeuo pipefail

COMPOSE_FILE="${COMPOSE_FILE:-infrastructure/compose/compose.menu-it.production.yaml}"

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

check_container_http() {
  local name="$1"
  local service="$2"
  local cmd="$3"

  echo "[smoke] Checking $name via container '$service'"

  for attempt in $(seq 1 10); do
    if docker compose -f "$COMPOSE_FILE" exec -T "$service" sh -c "$cmd" >/dev/null 2>&1; then
      return 0
    fi
    sleep 3
  done

  echo "[smoke] Failed health check for $name ($service)" >&2
  return 1
}

if [[ -n "${API_SMOKE_URL:-}" ]]; then
  check_url "API" "$API_SMOKE_URL"
else
  check_container_http "API" "api" "python -c \"import urllib.request; urllib.request.urlopen('http://127.0.0.1:8000/api/v1/health', timeout=5)\""
fi

if [[ -n "${WEB_SMOKE_URL:-}" ]]; then
  check_url "Customer web" "$WEB_SMOKE_URL"
else
  check_container_http "Customer web" "web" "wget -q --spider http://127.0.0.1:3000/"
fi

if [[ -n "${ADMIN_SMOKE_URL:-}" ]]; then
  check_url "Admin web" "$ADMIN_SMOKE_URL"
else
  check_container_http "Admin web" "admin" "wget -q --spider http://127.0.0.1:3001/"
fi

echo "[smoke] All configured endpoints responded successfully."
