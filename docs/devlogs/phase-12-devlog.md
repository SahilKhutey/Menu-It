# Phase 12 Devlog — Analytics, Administration & Integrations

Built Menu-It's operational intelligence, isolated platform super-admin control center, allowlisted integration framework, SSRF-safe signed webhook subsystem, and CSV export pipeline.

Key architectural invariants:
- Multi-currency reporting: `RestaurantAnalyticsService` always groups gross sales, discounts, tax, confirmed refunds, captured payments, and net sales by `currency_code`.
- Strict scope isolation: `validate_branch_scope` rejects unauthorized branch IDs; `/platform-admin/*` endpoints require an active `PlatformMembership`.
- Security controls: `validate_webhook_target_url` enforces HTTPS and blocks localhost/private/link-local IPs; `create_webhook_signature` / `verify_webhook_signature` use HMAC-SHA256 `v1=` with constant-time comparison and replay tolerance; `sanitize_csv_cell` neutralizes spreadsheet formula injection (`=`, `+`, `-`, `@`, `\t`, `\r`).
