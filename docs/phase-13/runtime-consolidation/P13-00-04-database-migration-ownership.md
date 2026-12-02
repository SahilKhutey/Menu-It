# P13-00-04 — Database Migration Ownership

- **Authoritative Migration History**: `apps/api/alembic/versions/` (`0001` through `0020_phase12_analytics_admin_integrations.py`).
- **Deprecated Legacy Migrations**: `backend/migrations/` (not executed by active CI, Dockerfiles, or deployment workflows).
- **Revision Chain Summary**:
  - `0001`–`0010`: Tenant, Organization, Identity, Profiles, Idempotency, Files/Notifications, Jobs/Outbox, Security Audit, FCD-14/FCD-15 Config
  - `0011`–`0014`: Phase 04 Studio & Phase 05–06 Menu + Publishing
  - `0015`–`0018`: Phase 07 Tables, Phase 08 Ordering, Phase 09 Payments/Billing, Phase 10 Kitchen
  - `0019`–`0020`: Phase 11 Customer Experience & Phase 12 Analytics/Admin/Integrations
