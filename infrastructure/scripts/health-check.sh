#!/usr/bin/env bash
set -Eeuo pipefail

APP_DIR="${APP_DIR:-/opt/menu-it}"
COMPOSE_FILE="${COMPOSE_FILE:-infrastructure/compose/compose.menu-it.production.yaml}"

cd "$APP_DIR"

docker compose -f "$COMPOSE_FILE" ps

curl --fail --silent --show-error --max-time 5 "${API_HEALTH_URL:-http://127.0.0.1:8000/api/v1/health}" >/dev/null
curl --fail --silent --show-error --max-time 5 "${WEB_HEALTH_URL:-http://127.0.0.1:3000/}" >/dev/null
curl --fail --silent --show-error --max-time 5 "${ADMIN_HEALTH_URL:-http://127.0.0.1:3001/}" >/dev/null

echo "[health] Compose services and HTTP probes passed."
