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
  AUTH_SECRET=$(openssl rand -hex 32)
  ENC_KEY=$(openssl rand -hex 32)
  WEBHOOK_SECRET=$(openssl rand -hex 32)
  DB_PASS=$(openssl rand -hex 24)
  sed -i "s|replace_with_random_64_char_hex_secret|$AUTH_SECRET|" .env
  sed -i "s|replace_with_random_64_char_hex_secret|$ENC_KEY|" .env
  sed -i "s|replace_with_random_64_char_hex_secret|$WEBHOOK_SECRET|" .env
  sed -i "s|replace_with_strong_database_password|$DB_PASS|" .env
  echo "Generated .env with random secrets. Update URLs, CORS_ORIGINS, SMTP, and S3 settings before going live."
fi

echo "Building and starting Menu-It services..."
docker compose -f "$COMPOSE_FILE" up -d --build

echo "Running database schema migrations..."
docker compose -f "$COMPOSE_FILE" exec -T api alembic upgrade head

echo "=== Installation Complete ==="
echo "Web storefront & dashboard: http://127.0.0.1:3000"
echo "Platform admin console:     http://127.0.0.1:3001"
echo "API platform health:        http://127.0.0.1:8000/api/v1/health/platform"
