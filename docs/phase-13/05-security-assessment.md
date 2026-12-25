# Phase 13 — Security Assessment (`P13-03`)

- **Authentication & Sessions**: Argon2id password hashing, rate-limited auth endpoints, short-lived reset tokens, HttpOnly/SameSite session cookies.
- **Tenant & Branch Isolation**: Enforced at service boundaries (`tenant.organization_id`, `validate_branch_scope`), verified by `test_phase03_services.py`, `test_phase12_analytics_admin.py`, and `test_phase13_production_readiness.py`.
- **Platform Admin Isolation**: `/platform-admin/*` requires active `PlatformMembership` (`PlatformRole`).
- **Webhook & Integration Security**: SSRF guard (`validate_webhook_target_url` enforces HTTPS and blocks localhost/private/link-local IPs), HMAC-SHA256 `v1=` signatures with timestamp tolerance, allowlisted `AdapterRegistry`, credential vault references only (never returned in API JSON).
- **Export & Audit Security**: CSV formula injection neutralization (`sanitize_csv_cell` escapes `= + - @ \t \r`), 24h expiring export downloads, append-only audit logs with `redact_sensitive_dict`.
