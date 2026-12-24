#!/usr/bin/env bash
set -Eeuo pipefail

APP_DIR="${APP_DIR:-/opt/menu-it}"
COMPOSE_FILE="${COMPOSE_FILE:-infrastructure/compose/compose.menu-it.production.yaml}"
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

cd "$APP_DIR"

if [[ ! -s previous-release ]]; then
  echo "[rollback] No previous release is recorded." >&2
  exit 1
fi

OLD_TAG="$(cat previous-release)"
CURRENT_TAG="$(cat current-release 2>/dev/null || true)"

if [[ ! "$OLD_TAG" =~ ^[a-f0-9]{40}$ ]]; then
  echo "[rollback] Invalid previous release identifier: $OLD_TAG" >&2
  exit 1
fi

echo "[rollback] Restoring application images: $OLD_TAG"

IMAGE_TAG="$OLD_TAG" \
  docker compose -f "$COMPOSE_FILE" pull

IMAGE_TAG="$OLD_TAG" \
  docker compose -f "$COMPOSE_FILE" up -d --remove-orphans

COMPOSE_FILE="$COMPOSE_FILE" "$SCRIPT_DIR/smoke.sh"

if [[ -n "$CURRENT_TAG" && "$CURRENT_TAG" != "$OLD_TAG" ]]; then
  printf '%s\n' "$CURRENT_TAG" > previous-release
fi

printf '%s\n' "$OLD_TAG" > current-release

echo "[rollback] Previous application release restored: $OLD_TAG"
