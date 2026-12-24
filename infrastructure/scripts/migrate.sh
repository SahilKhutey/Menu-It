#!/usr/bin/env bash
# Menu-It — Controlled Database Migration Runner (ARC-11 §9.4)
set -euo pipefail

echo "=== Menu-It Database Migration Runner ==="

# Check database connectivity
python - <<'PY'
import sys, os
from sqlalchemy import create_engine, text

db_url = os.environ.get("DATABASE_URL", "postgresql+asyncpg://menu_it:change_this_local_password@localhost:5432/menu_it")
# Use sync driver for alembic migration check
sync_url = db_url.replace("+asyncpg", "").replace("+aiosqlite", "")
if "sqlite" in sync_url:
    print("Using SQLite for migration check.")
    sys.exit(0)

try:
    engine = create_engine(sync_url)
    with engine.connect() as conn:
        conn.execute(text("SELECT 1"))
    print("✓ Database connection verified.")
except Exception as e:
    print(f"ERROR: Cannot connect to database: {e}")
    sys.exit(1)
PY

echo "Applying Alembic migrations to head..."
(cd apps/api && alembic upgrade head)
echo "✓ Alembic migrations successfully applied."
