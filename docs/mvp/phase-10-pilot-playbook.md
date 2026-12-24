# Phase 10 & 11 — Restaurant Pilot Playbook & MVP Launch Guide

**Product:** Menu-It (`apps/api`, `apps/web`, `apps/admin`)  
**Prerequisite:** Staging/production stack deployed and passing `tests/deployment/smoke.py` and `GET /api/v1/health/platform` (`200`).  
**Verification Reference:** [`phase-08-verification-report.md`](./phase-08-verification-report.md)

---

## 1. Pilot Cohort & Pre-Flight Checklist

Recruit **3–5 pilot restaurants** (mix of single-venue cafe/bistro and at least one multi-branch operator if available).

Before handing over accounts:

- [ ] Confirm production HTTPS domains are live (`WEB_DOMAIN`, `ADMIN_DOMAIN`, `API_DOMAIN`) with valid TLS certificates.
- [ ] Confirm persistent media storage (`FILE_STORAGE_BACKEND=s3` for multi-replica, or backed-up local volume for single-host pilot) and SMTP notifications are configured.
- [ ] Confirm `worker` and `outbox-worker` services are running cleanly and automated backups (`deployment/scripts/backup.sh` or `infrastructure/scripts/backup-postgres.sh`) have passed one restore drill (`CONFIRM_RESTORE=YES` / `restore-postgres-test.sh`).
- [ ] Confirm demo storefront `/restaurants/pilot-bistro` loads cleanly on iOS Safari and Android Chrome.
- [ ] Confirm `PAYMENT_GATEWAY_MODE=disabled` (cash / menu-only pilot) unless Razorpay live credentials and `PAYMENT_WEBHOOK_SECRET` are verified end-to-end.
- [ ] Share a single support contact channel (email/WhatsApp/ticket intake) for operators to report issues during service hours.

---

## 2. Independent Operator Onboarding Journey (12-Step Pilot Script)

Observe each restaurant owner completing these steps **without developer intervention, manual SQL, or API calls**:

1. **Register & sign in:** `/register` → `/login`.
2. **Create organization & restaurant:** `/onboarding/organization` → create first restaurant.
3. **Configure profile, hours & branding:** `/dashboard` → restaurant settings (`profile`, `hours`, `branding`, `public-profile`).
4. **Create menu:** `/menus` → create menu (or import dishes via CSV).
5. **Add categories & food items:** `/menus/[menuId]` / `/products` → categories, descriptions, dietary tags (Veg/Non-Veg/Egg/Vegan/Jain), allergens, variants/add-ons, and dish images.
6. **Set prices & availability:** Toggle live availability and verify prices/currencies.
7. **Customize menu appearance:** `settings/menu-appearance` → choose preset theme, colors, fonts, logo, cover image, layout density, and verify WCAG contrast warning behavior.
8. **Preview customer menu:** Open draft preview inside the editor across desktop and mobile widths.
9. **Publish menu & storefront:** Publish menu snapshot and storefront from `/menus/[menuId]` and `/publishing`.
10. **Generate & download QR code:** `/publishing/qr-codes` → create restaurant/branch/table QR, download SVG and PNG, print one physical table card.
11. **Scan QR on a real phone:** Scan printed card on both Android Chrome and iOS Safari in realistic dining-room lighting; verify `/r/[slug]` (or `/r/[slug]/t/[token]`) loads without login.
12. **Live update without reprinting:** Change a dish price or mark an item out of stock from `/dashboard` or `/products`, refresh the scanned phone menu, and confirm the change appears immediately while the printed QR code continues working.

Optional pilot checks (for venues testing ordering/operations):

- [ ] Place a dine-in order → accept in `/orders` → verify ticket appears on `/kitchen` (KDS) and advances through Ready/Served.
- [ ] Test floor table QR link and reservation seating in `/operations` and `/operations/reservations`.
- [ ] Export analytics CSV/XLSX/PDF from `/analytics` and closeout CSV from `/finance`.

---

## 3. Pilot Measurement Log

Record one row per pilot restaurant:

| Restaurant | Onboarding Completed Independently? | Time to First Published Menu (min) | Time to Update Item Price/Stock (sec) | QR Scan Success (Android / iOS) | Mobile Load Feeling / LCP Notes | Support Interventions (#) | Critical / High Defects (#) |
| :--------- | :---------------------------------- | :--------------------------------- | :------------------------------------ | :------------------------------ | :------------------------------ | :------------------------ | :-------------------------- |
| Pilot 1    |                                     |                                    |                                       |                                 |                                 |                           |                             |
| Pilot 2    |                                     |                                    |                                       |                                 |                                 |                           |                             |
| Pilot 3    |                                     |                                    |                                       |                                 |                                 |                           |                             |
| Pilot 4    |                                     |                                    |                                       |                                 |                                 |                           |                             |
| Pilot 5    |                                     |                                    |                                       |                                 |                                 |                           |                             |

---

## 4. Feedback & Issue Triage Template

For each reported friction point or defect:

- **Venue / Role:** (e.g., Owner / Cashier / Kitchen / Diner)
- **Route / Device:** (e.g., `/menus/[menuId]` desktop, `/r/[slug]` iOS Safari)
- **Severity:** `Critical` (blocks menu/QR/orders), `High` (wrong price/stock/auth/data), `Medium` (confusing workflow with workaround), `Low` (visual polish)
- **Observed vs. Expected:**
- **Resolution / Follow-up Backlog ID:**

---

## 5. Pilot Exit & MVP Launch Gate (Phase 11)

Proceed to public MVP launch when:

- [ ] At least 3 pilot restaurants run normal menu updates for 1–2 weeks without developer/DB intervention.
- [ ] Zero unresolved `Critical` or `High` defects in auth, tenant isolation, menu editing, image upload, publishing, QR resolution, or public menu browsing.
- [ ] Printed QR cards scan reliably on both Android and iOS devices and survive menu republishing and rollbacks.
- [ ] Landing page (`/`), live demo (`/restaurants/pilot-bistro`), about/self-hosting page (`/about`), and operator onboarding docs are verified against the live deployment.
- [ ] Support intake, incident response runbooks (`docs/runbooks/`), and backup/restore schedules are active.
