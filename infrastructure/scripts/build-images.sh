#!/usr/bin/env bash
# Menu-It — Immutable Container Image Builder (Authoritative apps/* Runtime)
set -euo pipefail

RELEASE="${1:-1.0.0}"
GIT_COMMIT="${2:-$(git rev-parse HEAD 2>/dev/null || echo 'unknown')}"
REGISTRY="${REGISTRY:-ghcr.io/menu-it}"
PUBLIC_API_BASE_URL="${PUBLIC_API_BASE_URL:-https://api.example.com/api/v1}"
PUBLIC_WEB_BASE_URL="${PUBLIC_WEB_BASE_URL:-https://menu.example.com}"

echo "=== Building Immutable Images for Release: $RELEASE (Commit: $GIT_COMMIT) ==="

echo "--> Building Web Image (apps/web)..."
docker build \
    --file apps/web/Dockerfile \
    --build-arg "NEXT_PUBLIC_API_BASE_URL=$PUBLIC_API_BASE_URL" \
    --build-arg "NEXT_PUBLIC_SITE_URL=$PUBLIC_WEB_BASE_URL" \
    --tag "$REGISTRY/menu-it-web:$RELEASE" \
    --tag "$REGISTRY/menu-it-web:$GIT_COMMIT" \
    .

echo "--> Building Admin Image (apps/admin)..."
docker build \
    --file apps/admin/Dockerfile \
    --build-arg "NEXT_PUBLIC_API_BASE_URL=$PUBLIC_API_BASE_URL" \
    --tag "$REGISTRY/menu-it-admin:$RELEASE" \
    --tag "$REGISTRY/menu-it-admin:$GIT_COMMIT" \
    .

echo "--> Building API & Worker Image (apps/api)..."
docker build \
    --file apps/api/Dockerfile \
    --tag "$REGISTRY/menu-it-api:$RELEASE" \
    --tag "$REGISTRY/menu-it-api:$GIT_COMMIT" \
    apps/api

echo "=== Images Built Successfully ==="
docker images | grep "$REGISTRY" || true
