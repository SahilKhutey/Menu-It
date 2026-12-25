#!/usr/bin/env bash
set -euo pipefail

API_URL="${API_URL:-http://127.0.0.1:8000}"
WEB_URL="${WEB_URL:-http://127.0.0.1:3000}"
ADMIN_URL="${ADMIN_URL:-http://127.0.0.1:3001}"

echo "=== Menu-It System Health Inspection ==="

API_STATUS=$(curl -s -o /dev/null -w "%{http_code}" "$API_URL/api/v1/health/live" || echo "DOWN")
if [ "$API_STATUS" = "200" ]; then
  echo "Backend API liveness: Healthy (HTTP 200)"
  curl -sf "$API_URL/api/v1/health/platform"
  echo ""
else
  echo "Backend API: Unreachable or unhealthy (Status: $API_STATUS)" >&2
  exit 1
fi

WEB_STATUS=$(curl -s -o /dev/null -w "%{http_code}" "$WEB_URL/" || echo "DOWN")
echo "Web App ($WEB_URL): HTTP $WEB_STATUS"
if [ "$WEB_STATUS" != "200" ]; then
  exit 1
fi

ADMIN_STATUS=$(curl -s -o /dev/null -w "%{http_code}" "$ADMIN_URL/" || echo "DOWN")
echo "Admin Console ($ADMIN_URL): HTTP $ADMIN_STATUS"
if [ "$ADMIN_STATUS" != "200" ]; then
  exit 1
fi
