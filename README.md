# Menu-It (ModularMenu™)

### Enterprise-Grade Configurable Multi-Tenant Digital Restaurant Menu Platform

[![Version](https://img.shields.io/badge/version-1.0.0--arc11-blue.svg?style=for-the-badge)](https://github.com/SahilKhutey/Menu-It/releases/tag/v1.0.0-arc11)
[![Architecture](https://img.shields.io/badge/Architecture-ARC--01%20to%20ARC--11%20Approved-success.svg?style=for-the-badge)](ARCHITECTURE.md)
[![Tests](https://img.shields.io/badge/Quality%20Gates-Verified-brightgreen.svg?style=for-the-badge)](docs/mvp/phase-00-mvp-baseline.md)
[![Devlogs](https://img.shields.io/badge/Devlogs-13%20Chronicles-orange.svg?style=for-the-badge)](docs/devlogs/README.md)
[![Tasklogs](https://img.shields.io/badge/Tasklogs-11%20Milestones-blueviolet.svg?style=for-the-badge)](docs/tasklogs/README.md)
[![Python](https://img.shields.io/badge/Python-3.12%20FastAPI-005571.svg?style=for-the-badge&logo=python)](apps/api/)
[![Next.js](https://img.shields.io/badge/Next.js%2015-App%20Router-black.svg?style=for-the-badge&logo=next.js)](apps/web/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.x-3178C6.svg?style=for-the-badge&logo=typescript)](apps/web/)
[![License](https://img.shields.io/badge/License-Commercial%20Proprietary-red.svg?style=for-the-badge)](LICENSE)

---

## 🍽️ Overview

**Menu-It** (system identifier `ModularMenu`) is a high-performance, multi-tenant digital restaurant menu platform with a hybrid delivery model (**Managed Multi-Tenant Cloud SaaS** and **Customer-Hosted Dedicated Appliance**). Built **India-First** and **Web-First**, it empowers restaurants to craft, customize, version, and publish ultra-responsive digital dining experiences without engineering custom code forks or managing separate branches.

```
+----------------------------------------------------------------------------------------------------+
|                                    MENU-IT APPLICATION ECOSYSTEM                                   |
+----------------------------------------------------------------------------------------------------+
|                                                                                                    |
|   [ Table QR Code ] ──▶ [ Diner Mobile Webview ]          [ Visual Studio (3-Panel Editor) ]       |
|    - Zero App Download        - Zero Login Friction         - Real-time CSS token preview (60fps)   |
|    - Live Cart & Promos       - FSSAI Dietary Tags          - Category tree & dietary badge editor  |
|    - Dynamic QR Table Modal   - Order Tracking & Reviews    - Multi-branch brand governance         |
|                                     │                                      │                       |
|                                     ▼                                      ▼                       |
|                         [ Read Path (CQRS-Lite) ]              [ Write Path (Relational) ]         |
|                         - Immutable SHA-256 Snapshots          - SQLAlchemy 2.0 Async ORM          |
|                         - Zero DB Joins at table scan          - Strict `lazy="raise"` loading     |
|                         - Edge-Cacheable JSON Payload          - Fixed-precision Decimal Currency  |
|                                     │                                      │                       |
|                                     └──────────────────┬───────────────────┘                       |
|                                                        │                                           |
|                                                        ▼                                           |
|                                          [ FastAPI Application Core ]                              |
|                                          - Multi-tenant boundary middleware                        |
|                                          - RFC 7807 problem details error format                   |
|                                          - OpenAPI 3.1 contract generation                         |
|                                                        │                                           |
|                                                        ▼                                           |
|                                    [ PostgreSQL 16 + Row-Level Security ]                         |
|                                    - Multi-tenant shared relational database                       |
|                                    - WORM (Write-Once, Read-Many) menu_versions                    |
|                                                                                                    |
+----------------------------------------------------------------------------------------------------+
```

---

## ✨ Key Platform Features

### 🎨 1. Configuration-Driven Theme & Layout Engine (Zero-Fork Invariant)

- **Zero Bespoke Code:** Visual styling (color palettes, typography pairings, spacing density, card styles) is 100% driven by JSON design token configurations validated via JSON Schema (`packages/contracts/theme_schema.json`).
- **6 Pre-Built Visual Presets:**
  - **Luxury:** Dark obsidian surface (`#0D0E12`), Cinzel serif typography, gold accents (`#D4AF37`), elevated card styling.
  - **Minimal:** Stark monochrome, ultra-clean Inter typography, high-contrast flat styling.
  - **Rustic:** Earthy terracotta hues (`#8B4513`, `#E6D5B8`), warm amber highlights, comfortable spacing.
  - **Vibrant:** Playful crimson & mango tones, rounded borders (`borderRadius: "lg"`), dynamic food photography.
  - **Contemporary:** Slate-charcoal palette, compact density, modern geometric sans typography.
  - **Editorial:** Serif headlines, spacious magazine-style layouts, elegant high-end tasting presentation.
- **Instant 60fps Preview:** Design tokens compile directly to CSS Custom Properties (`--theme-*`) on the preview container without expensive React DOM re-renders.

### 🛡️ 2. Defense-in-Depth Multi-Tenancy

- **Perimeter 1 (Ingress Gateway):** JWT session validation and bearer signature checks.
- **Perimeter 2 (Application Boundary):** `verify_restaurant_access` dependency ensures callers hold active administrative membership for the targeted tenant before any action.
- **Perimeter 3 (Kernel Persistence):** PostgreSQL Row-Level Security (RLS) policies prevent data leakage across restaurants coexisting within a shared database.

### ⚡ 3. CQRS-Lite Immutable Snapshot Publishing

- **Extreme Read/Write Asymmetry:** Dining guests scanning QR codes at tables demand instant load times. Administrative relational tables (`menus`, `categories`, `menu_items`) are separated from the public read path.
- **Atomic Compilation:** Publishing serializes active dishes, variants, allergens, theme tokens, and layouts into a frozen JSON snapshot stamped with a cryptographic **SHA-256 checksum** and incrementing version integer (`v1`, `v2`, ...).
- **Zero Relational Joins:** Public diners read pre-compiled snapshot payloads directly in <5ms.
- **Instant Rollback:** Reverting to a previous menu version merely updates the active publication pointer.

### 📱 4. Diner-First Mobile Ergonomics (India-First & Web-First)

- **Zero App Download & Zero Login:** Dining guests access the menu, promos, verified reviews, and live order tracking immediately upon scanning a table QR code.
- **Responsive Mobile Layout:** Verified across desktop and 360px mobile viewports with WCAG 2.2 AA accessibility scans (`@menu-it/ui` + CSS design tokens; no Tailwind dependency).
- **FSSAI Dietary Classification:** High-contrast, standardized badges for **Veg** (green dot in green square), **Non-Veg** (red dot in red square), **Egg** (amber dot in amber square), **Vegan**, and **Jain**.
- **Allergen Matrix:** Clear warnings for Dairy, Gluten, Nuts, Soy, Crustaceans, and Shellfish.
- **Integrated Table QR Sharing:** On-the-fly QR code generation (`image/png`) for table card printing and instant diner sharing.

### 🐳 5. Dual-Model Binary Portability

- **Profile A (Managed Multi-Tenant Cloud SaaS):** Centralized cloud infrastructure managed for onboarded restaurants.
- **Profile B (Customer-Hosted Appliance):** Single-tenant / dedicated container appliance running on customer-owned on-premises servers.
- **Invariant:** Both profiles compile from the **identical codebase and container image**; deployment modes are activated via pluggable environment variable adapters.

---

## 🏛️ System Architecture Series

The engineering specifications of ModularMenu are formally documented in the 12-part architecture series located in [`documentation/03_System_Architecture/`](documentation/03_System_Architecture/):

| Architecture Doc | Title                                                                                                                                | Status                     | Scope                                                                                                              |
| :--------------- | :----------------------------------------------------------------------------------------------------------------------------------- | :------------------------- | :----------------------------------------------------------------------------------------------------------------- |
| **ARC-01**       | [System Architecture Overview](documentation/03_System_Architecture/ARC-01_System_Architecture_Overview.md)                          | **Approved**               | 7-layer architecture, 7 external actors, system boundaries, and 10 non-negotiables.                                |
| **ARC-02**       | [Principles, Standards & Constraints](documentation/03_System_Architecture/ARC-02_Architectural_Principles_Standards_Constraints.md) | **Approved & Implemented** | Principles P-01 to P-10, Constraints CON-01 to CON-16, 10 Work Packages, and 32 tests.                             |
| **ARC-03**       | [Application Architecture](documentation/03_System_Architecture/ARC-03_Application_Architecture.md)                                  | **Approved & Implemented** | Modular monolith, Next.js 15 + FastAPI, Layered boundaries, Repository & UoW, 46 tests.                            |
| **ARC-04**       | [Modular Domain Architecture](documentation/03_System_Architecture/ARC-04_Modular_Domain_Architecture.md)                            | **Approved & Implemented** | 16 discrete domain modules, 18 domain events, pure domain entities, AST checks, 94 tests.                          |
| **ARC-05**       | [Multi-Tenant Architecture](documentation/03_System_Architecture/ARC-05_Multi_Tenant_Architecture.md)                                | **Approved & Implemented** | Organization primary tenancy, 8-layer defense in depth, PostgreSQL RLS, storage/cache isolation, 144 tests.        |
| **ARC-06**       | [Data Architecture](documentation/03_System_Architecture/ARC-06_Data_Architecture.md)                                                | **Approved & Implemented** | Relational schema, composite FKs, 30+ SQLAlchemy models, immutable published snapshots, 199 tests.                 |
| **ARC-07**       | [API & Integration Architecture](documentation/03_System_Architecture/ARC-07_API_Integration_Architecture.md)                        | **Approved & Implemented** | REST API (/api/v1), 66 endpoints, OpenAPI 3.1, TypeScript SDK, server-derived tenancy, outbox webhooks, 274 tests. |
| **ARC-08**       | [Theme & Customization Architecture](documentation/03_System_Architecture/ARC-08_Theme_Customization_Architecture.md)                | **Approved & Implemented** | Configuration-driven, token taxonomy, 6 themes, 4 layouts, 13 components, dual-editor parity, 378 tests.           |
| **ARC-09**       | Menu Rendering Architecture                                                                                                          | **Approved & Implemented** | Mobile webview optimization, category navigation, theme tokens, and SSR storefront fetching.                       |
| **ARC-10**       | Publishing & Versioning Lifecycle                                                                                                    | **Approved & Implemented** | Snapshot compiling, SHA-256 digest validation, QR PNG/SVG distribution, and zero-downtime rollback.                |
| **ARC-11**       | Infrastructure & Deployment                                                                                                          | **Approved & Implemented** | Docker compose (`compose.yaml`), multi-profile environment config, and backup/smoke scripts.                       |
| **ARC-12**       | Security, Scalability & Reliability                                                                                                  | **Approved & Implemented** | Cross-tenant isolation, RBAC, asset visibility scoping, rate limiting, and health probes.                          |

---

## 📁 Repository Structure

See [`docs/mvp/phase-00-mvp-baseline.md`](docs/mvp/phase-00-mvp-baseline.md) for the authoritative MVP baseline audit and defect register across the active monorepo packages:

```text
Menu-it/
├── apps/
│   ├── api/                                 # FastAPI Backend Service (Python 3.12+, SQLAlchemy 2.0 Async, Pydantic v2)
│   │   ├── alembic/                         # Database migrations
│   │   └── src/menu_it/
│   │       ├── api/v1/endpoints/            # REST API v1 routes (auth, menus, ordering, kitchen, publishing, files, etc.)
│   │       ├── core/                        # Settings, database sessions, security, errors, media storage
│   │       ├── domain/                      # Pure domain entities and business rules
│   │       ├── models/                      # SQLAlchemy ORM models
│   │       ├── schemas/                     # Pydantic v2 request/response schemas
│   │       ├── scripts/seed_mvp.py          # Deterministic MVP database seeding CLI
│   │       └── services/                    # Application services & snapshot compiler
│   ├── web/                                 # Next.js App Router Restaurant Portal & Public Diner Storefront (:3000)
│   │   └── src/
│   │       ├── app/
│   │       │   ├── (public)/                # Customer storefront routes (/restaurants, /r/[slug], /r/[slug]/t/[token])
│   │       │   ├── (dashboard)/             # Operator workspace (/menus, /products, /orders, /kitchen, /publishing, /operations)
│   │       │   └── dashboard/               # Workspace overview (/dashboard), organizations, & restaurant settings studio
│   │       ├── components/                  # Storefront, menu editor, media uploader, visual studio preview components
│   │       └── services/                    # Typed API clients
│   └── admin/                               # Next.js App Router Platform Administration Portal (:3001)
├── packages/
│   ├── api-client/                          # Shared typed API client utilities
│   ├── shared-types/                        # Shared TypeScript DTO contracts
│   ├── theme-engine/                        # Theme presets, design tokens & WCAG contrast helpers
│   ├── ui/                                  # Accessible component library (@menu-it/ui)
│   └── validation/                          # Shared Zod schemas
├── tests/e2e/                               # Playwright E2E, WCAG 2.2 AA accessibility, and mobile viewport tests
├── docs/                                    # Architecture series, MVP baseline, devlogs, tasklogs & ADRs
├── package.json                             # Root pnpm workspace scripts
└── playwright.config.ts                     # Cross-browser & mobile Playwright configuration
```

---

## 🚀 Quickstart & Local Setup

### Prerequisites

- **Python:** 3.12+
- **Node.js:** 20+ with **`pnpm`** (`pnpm@11.11.0` via Corepack or `npm i -g pnpm`)
- **Docker & Docker Compose:** Optional for Postgres/Redis/containerized runs

### 1. Install Dependencies & Seed Demo Data

```bash
# Install monorepo JS/TS dependencies
pnpm install

# Install backend package in editable/dev mode (inside apps/api)
cd apps/api
pip install -e ".[dev]"
cd ../..

# Seed demo organizations, restaurants, published menus, QR codes, and sample storefront
pnpm seed:mvp
```

### 2. Start Local Development Servers

```bash
# Run API (:8000), Restaurant/Public Web (:3000), and Platform Admin (:3001) concurrently
pnpm dev

# Or run individual services:
pnpm dev:api
pnpm dev:web
pnpm dev:admin
```

- **Public Restaurant Directory:** [http://localhost:3000/restaurants](http://localhost:3000/restaurants)
- **Customer Digital Menu & Ordering (seeded demo):** [http://localhost:3000/r/pilot-bistro](http://localhost:3000/r/pilot-bistro)
- **Restaurant Operator Dashboard:** [http://localhost:3000/dashboard](http://localhost:3000/dashboard)
- **Platform Admin Portal:** [http://localhost:3001](http://localhost:3001)
- **FastAPI OpenAPI Docs:** [http://localhost:8000/api/v1/docs](http://localhost:8000/api/v1/docs)
- **Health Probe:** [http://localhost:8000/api/v1/health/platform](http://localhost:8000/api/v1/health/platform)

#### Local Demo Accounts (`pnpm seed:mvp`, local dev/test only)

`seed_mvp` refuses to run when `APP_ENV=production` unless `ALLOW_DEMO_SEED=1` is set, and requires explicit `MVP_OWNER_PASSWORD` / `MVP_ADMIN_PASSWORD` outside local development/test environments. In local dev, it creates:

- **Restaurant Owner:** `pilot-owner@menuit.dev` (override with `MVP_OWNER_EMAIL` / `MVP_OWNER_PASSWORD`)
- **Platform Admin:** `platform-admin@menuit.dev` (override with `MVP_ADMIN_EMAIL` / `MVP_ADMIN_PASSWORD`)

### 3. Production Docker Deployment & Smoke Test

```bash
cp deployment/.env.example .env
# Populate DATABASE_URL/POSTGRES_*, AUTH_SECRET_KEY, INTEGRATION_ENCRYPTION_KEY,
# PAYMENT_WEBHOOK_SECRET, PUBLIC_WEB_BASE_URL, PUBLIC_API_BASE_URL, CORS_ORIGINS,
# and optional SMTP / S3 / Razorpay credentials.
docker compose -f deployment/docker-compose.yml up -d --build
API_BASE_URL=https://api.your-domain.com python tests/deployment/smoke.py
```

For production Caddy TLS reverse-proxy deployments, use `infrastructure/compose/compose.menu-it.production.yaml`.

### 4. Pilot & Launch Checklist

- Provision PostgreSQL 16+, Redis 7+, SMTP, persistent object storage (S3/R2), and HTTPS domains.
- Run `alembic upgrade head` inside `apps/api` and verify `GET /api/v1/health/platform`.
- Confirm `outbox-worker` is running (`python -m menu_it.worker`) for outbox publishing and webhook fanout.
- Onboard 3–5 pilot restaurants: configure profile, hours, branding, menus, dishes, QR print cards, orders, and KDS stations.

---

## 🧪 Automated Quality Gates & Verification

See [`docs/mvp/phase-08-verification-report.md`](docs/mvp/phase-08-verification-report.md) for the verified MVP Phase 00–09 test, Playwright E2E, and security audit results.

### 1. Database Migrations & Backend Quality Checks (`apps/api`)

```bash
cd apps/api
alembic upgrade head
ruff format --check src tests
ruff check src tests
python -m pytest tests -v
```

### 2. Frontend & Workspace Validation

```bash
pnpm format:check
pnpm lint
pnpm typecheck
pnpm test
pnpm build
```

### 3. End-to-End, Accessibility & Mobile Viewport Checks

```bash
pnpm test:e2e:chromium
pnpm test:e2e:a11y
pnpm exec playwright test tests/e2e/mobile --project=mobile-chrome
```

---

## 📚 Engineering Chronicles: Devlogs & Tasklogs

Detailed milestone execution and developer journals are documented in dedicated archives:

- **[Developer Logs (Devlogs)](docs/devlogs/README.md):** 13 comprehensive engineering chronicles:
  - [Devlog-001: Project Initialization & Blueprint Baseline](docs/devlogs/devlog-001-project-initialization-and-blueprint.md)
  - [Devlog-002: ARC-01 System Architecture Overview](docs/devlogs/devlog-002-arc01-system-architecture-overview.md)
  - [Devlog-003: ARC-02 Principles, Standards & Constraints](docs/devlogs/devlog-003-arc02-architectural-principles-and-standards.md)
  - [Devlog-004: ARC-03 Application Architecture](docs/devlogs/devlog-004-arc03-application-architecture.md)
  - [Devlog-005: ARC-04 Modular Domain Architecture](docs/devlogs/devlog-005-arc04-modular-domain-architecture.md)
  - [Devlog-006: ARC-05 Multi-Tenant Architecture](docs/devlogs/devlog-006-arc05-multi-tenant-architecture.md)
  - [Devlog-007: ARC-06 Data Architecture & Persistence](docs/devlogs/devlog-007-arc06-data-architecture-and-persistence.md)
  - [Devlog-008: ARC-07 API & Integration Architecture](docs/devlogs/devlog-008-arc07-api-and-integration-architecture.md)
  - [Devlog-009: ARC-08 Theme & Customization Architecture](docs/devlogs/devlog-009-arc08-theme-and-customization-architecture.md)
  - [Devlog-010: ARC-09 Menu Rendering Architecture](docs/devlogs/devlog-010-arc09-menu-rendering-architecture.md)
  - [Devlog-011: ARC-10 Publishing & Versioning Architecture](docs/devlogs/devlog-011-arc10-publishing-versioning-architecture.md)
  - [Devlog-012: CI/CD Quality Gates & Jobs Remediation](docs/devlogs/devlog-012-ci-cd-quality-gates-and-jobs-remediation.md)
  - [Devlog-013: ARC-11 Infrastructure & Deployment Architecture](docs/devlogs/devlog-013-arc11-infrastructure-deployment.md)
  - [Devlog-014: ARC-12 Security, Scalability & Reliability Architecture](docs/devlogs/devlog-014-arc12-security-scalability-reliability.md)
- **[Task Execution Logs (Tasklogs)](docs/tasklogs/README.md):** Task verification logs and work package breakdowns:
  - [Tasklog-ARC01: System Overview Tasks](docs/tasklogs/tasklog-arc01-overview.md)
  - [Tasklog-ARC02: Engineering Standards (WP-01 to WP-10)](docs/tasklogs/tasklog-arc02-principles.md)
  - [Tasklog-ARC03: Application Architecture (WP-01 to WP-10)](docs/tasklogs/tasklog-arc03-application.md)
  - [Tasklog-ARC04: Modular Domain Architecture (WP-01 to WP-10)](docs/tasklogs/tasklog-arc04-domain.md)
  - [Tasklog-ARC05: Multi-Tenant Architecture (WP-01 to WP-12)](docs/tasklogs/tasklog-arc05-multitenant.md)
  - [Tasklog-ARC06: Data Architecture & Persistence (WP-01 to WP-12)](docs/tasklogs/tasklog-arc06-data.md)
  - [Tasklog-ARC07: API & Integration Architecture (WP-01 to WP-12)](docs/tasklogs/tasklog-arc07-api.md)
  - [Tasklog-ARC08: Theme & Customization Architecture (WP-01 to WP-13)](docs/tasklogs/tasklog-arc08-customization.md)
  - [Tasklog-ARC09: Menu Rendering Architecture (WP-01 to WP-15)](docs/tasklogs/tasklog-arc09-rendering.md)
  - [Tasklog-ARC10: Publishing & Versioning Architecture (WP-01 to WP-15)](docs/tasklogs/tasklog-arc10-publishing.md)
  - [Tasklog-ARC11: Infrastructure & Deployment Architecture (WP-01 to WP-14)](docs/tasklogs/tasklog-arc11-infrastructure.md)
  - [Tasklog-ARC12: Security, Scalability & Reliability (WP-01 to WP-15)](docs/tasklogs/tasklog-arc12-security.md)

---

## 📜 Architectural Decision Records (ADRs)

All core engineering choices are tracked in [`docs/decisions/decision-register.md`](docs/decisions/decision-register.md) (256 decisions recorded):

- **ADR-0001 to ADR-0012:** System Architecture Principles & Non-Negotiable Standards (ARC-01 / ARC-02)
- **ADR-0013 to ADR-0027:** Application Architecture, Layering & Monolith Boundaries (ARC-03)
- **ADR-0028 to ADR-0043:** Modular Domain Architecture, 16 Discrete Modules & Domain Events (ARC-04)
- **ADR-0044 to ADR-0063:** Multi-Tenant Architecture, 8-Layer Defense in Depth & Fail-Closed RLS (ARC-05)
- **ADR-0064 to ADR-0088:** Data Architecture, Composite Foreign Keys & Immutable Snapshot Persistence (ARC-06)
- **ADR-0089 to ADR-0113:** API & Integration Architecture, Contract-First OpenAPI & Webhooks (ARC-07)
- **ADR-0114 to ADR-0140:** Theme & Customization Architecture, Design Tokens & Component Slots (ARC-08)
- **ADR-0141 to ADR-0167:** Menu Rendering Architecture, Pure Engine, Snapshots & High-Concurrency Caching (ARC-09)
- **ADR-0168 to ADR-0191:** Publishing & Versioning Architecture, Atomic Activation, Rollback & Outbox (ARC-10)
- **ADR-0192 to ADR-0221:** Infrastructure & Deployment Architecture, Dual Profiles, Non-Root Containers, HMAC Local Storage & DR (ARC-11)
- **ADR-0222 to ADR-0256:** Security, Scalability & Reliability Architecture, Argon2id, RBAC, RLS Defense, Circuit Breakers & DLQ (ARC-12)

---

## 📄 License & Commercial Rights

Copyright © 2026 Sahil Khutey. All Rights Reserved.

This software is released under a **Commercial Software License Agreement**. Unauthorized copying, modification, distribution, public hosting as a competing SaaS offering, or sublicensing of this software, via any medium, is strictly prohibited.

For commercial licensing, enterprise self-hosted appliances, or white-label partnerships, please refer to [LICENSE](LICENSE) or contact:

- **Author & Copyright Holder:** Sahil Khutey
- **Repository:** [https://github.com/SahilKhutey/Menu-It.git](https://github.com/SahilKhutey/Menu-It.git)

---

## 🏷️ Tags & Keywords

`restaurant-menu` · `digital-menu` · `qr-code-menu` · `multi-tenant` · `fastapi` · `nextjs15` · `design-tokens` · `postgresql-rls` · `sqlalchemy-async` · `pydantic-v2` · `fssai-dietary-badges` · `saas-architecture` · `zero-fork` · `kitchen-display`
