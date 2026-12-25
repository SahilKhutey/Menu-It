#!/usr/bin/env bash
set -euo pipefail

COMPOSE_FILE="${COMPOSE_FILE:-deployment/docker-compose.yml}"

echo "=== Menu-It Production Installation ==="

if ! command -v docker &> /dev/null; then
  echo "Error: Docker is required but not installed." >&2
  exit 1
fi

if [ ! -f .env ]; then
  echo "Creating .env from deployment/.env.example..."
  cp deployment/.env.example .env
  chmod 600 .env
  AUTH_SECRET=$(openssl rand -hex 32)
  ENC_KEY=$(openssl rand -hex 32)
  WEBHOOK_SECRET=$(openssl rand -hex 32)
  DB_PASS=$(openssl rand -hex 24)
  sed -i "s|^AUTH_SECRET_KEY=.*|AUTH_SECRET_KEY=$AUTH_SECRET|" .env
  sed -i "s|^INTEGRATION_ENCRYPTION_KEY=.*|INTEGRATION_ENCRYPTION_KEY=$ENC_KEY|" .env
  sed -i "s|^PAYMENT_WEBHOOK_SECRET=.*|PAYMENT_WEBHOOK_SECRET=$WEBHOOK_SECRET|" .env
  sed -i "s|^POSTGRES_PASSWORD=.*|POSTGRES_PASSWORD=$DB_PASS|" .env
  if [ "$AUTH_SECRET" = "$ENC_KEY" ] || [ "$AUTH_SECRET" = "$WEBHOOK_SECRET" ] || [ "$ENC_KEY" = "$WEBHOOK_SECRET" ]; then
    echo "Error: Generated secrets must be distinct." >&2
    rm -f .env
    exit 1
  fi
  echo "Generated .env (chmod 600) with random secrets."
  echo "ACTION REQUIRED: Edit .env to replace example.com URLs, CORS_ORIGINS, storage (S3 or local), and SMTP settings, then re-run this script."
  exit 0
fi

if [ "${ALLOW_PLACEHOLDER_ENV:-0}" != "1" ] && grep -Eq 'replace_with_|example\.com' .env; then
  echo "Error: .env still contains placeholder values (replace_with_* or example.com)." >&2
  echo "Update .env before starting, or set ALLOW_PLACEHOLDER_ENV=1 for local testing." >&2
  exit 1
fi

echo "Building Menu-It images and starting PostgreSQL & Redis..."
docker compose -f "$COMPOSE_FILE" build
docker compose -f "$COMPOSE_FILE" up -d --wait postgres redis

echo "Running database schema migrations..."
docker compose -f "$COMPOSE_FILE" run --rm --no-deps api alembic upgrade head

echo "Starting Menu-It application services..."
docker compose -f "$COMPOSE_FILE" up -d

echo "=== Installation Complete ==="
echo "Web storefront & dashboard: http://127.0.0.1:3000"
echo "Platform admin console:     http://127.0.0.1:3001"
echo "API platform health:        http://127.0.0.1:8000/api/v1/health/platform"
