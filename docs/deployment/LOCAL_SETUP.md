# Local Development Setup Guide

**Menu-It Operational Documentation**

## 1. Prerequisites

- Python 3.12+
- Node.js 20+ (CI uses Node.js 22) and `pnpm` (`pnpm@11.11.0`)
- Docker Engine >= 24.0 and Docker Compose >= 2.20 (optional for containerized runs or PostgreSQL/Redis)

## 2. Initial Setup

```bash
# Clone the repository
git clone https://github.com/SahilKhutey/Menu-It.git
cd Menu-It

# Install monorepo JS/TS dependencies
pnpm install

# Install API dependencies in editable/dev mode
cd apps/api
pip install -e ".[dev]"
cd ../..

# Seed demo organizations, restaurants, menus, QR codes, and storefront data
pnpm seed:mvp
```

## 3. Running Locally (Host Processes)

```bash
# Run API (:8000), Web (:3000), and Platform Admin (:3001) concurrently
pnpm dev
```

Or run individually with `pnpm dev:api`, `pnpm dev:web`, and `pnpm dev:admin`.

- Public Restaurant Directory: `http://localhost:3000/restaurants`
- Seeded Customer Menu: `http://localhost:3000/r/pilot-bistro`
- Restaurant Operator Dashboard: `http://localhost:3000/dashboard`
- Platform Admin Portal: `http://localhost:3001`
- FastAPI OpenAPI Docs: `http://localhost:8000/api/v1/docs`
- Liveness Probe: `http://localhost:8000/api/v1/health/live`
- Platform Health Probe: `http://localhost:8000/api/v1/health/platform`

Seeded local accounts from `pnpm seed:mvp`:

- Restaurant Owner: `pilot-owner@menuit.dev` / `PilotPass123!`
- Platform Admin: `platform-admin@menuit.dev` / `AdminPass123!`

## 4. Running via Docker Compose

```bash
# Authoritative local development stack (PostgreSQL 17, API, worker, web, admin)
docker compose -f compose.yaml up -d --build

# Include Redis when exercising Redis-backed cache/workers locally
docker compose -f compose.yaml --profile redis up -d --build
```
