#!/usr/bin/env bash
set -Eeuo pipefail

APP_DIR="${APP_DIR:-/opt/menu-it}"
COMPOSE_FILE="${COMPOSE_FILE:-infrastructure/compose/compose.menu-it.production.yaml}"
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

: "${IMAGE_TAG:?IMAGE_TAG is required}"

if [[ ! "$IMAGE_TAG" =~ ^[a-f0-9]{40}$ ]]; then
  echo "[deploy] Invalid IMAGE_TAG (expected 40-char commit SHA): $IMAGE_TAG" >&2
  exit 1
fi

cd "$APP_DIR"

compose() {
  IMAGE_TAG="$IMAGE_TAG" \
    docker compose -f "$COMPOSE_FILE" "$@"
}

OLD_TAG=""
if [[ -f current-release ]]; then
  OLD_TAG="$(cat current-release)"
fi

echo "[deploy] Previous release: ${OLD_TAG:-none}"
echo "[deploy] Candidate release: $IMAGE_TAG"

# Ensure backing database and cache are running before backup & migration
compose up -d --wait postgres redis

# Fail-closed pre-deployment backup
"$SCRIPT_DIR/pre-deploy-backup.sh"

# Pull candidate images before mutating running containers
compose pull

# Run schema migration as a controlled one-off job
compose run --rm --no-deps api alembic upgrade head

# Start or update services
compose up -d --remove-orphans

# Verify endpoints before recording release
COMPOSE_FILE="$COMPOSE_FILE" "$SCRIPT_DIR/smoke.sh"

if [[ -n "$OLD_TAG" && "$OLD_TAG" != "$IMAGE_TAG" ]]; then
  printf '%s\n' "$OLD_TAG" > previous-release
fi

printf '%s\n' "$IMAGE_TAG" > current-release

echo "[deploy] Release verified and recorded: $IMAGE_TAG"
