# P13-11-16 DR Test Cases

| Test ID | Scenario | Expected Result |
|---|---|---|
| DR-001..004 | Logical backup, `age` decrypt, corrupted dump rejection, missing key block | Integrity enforced fail-closed |
| DR-005..006 | Isolated PostgreSQL restore + `verify-restored-database.sql` | DB starts and matches `alembic_version` |
| DR-007 | Media restore via `restore-media-test.sh` | Files restored to `/tmp/menu-it-media-restore` |
| DR-008..010 | Redis loss, job replay idempotency, payment reconciliation | Zero duplicate orders/charges |
| DR-011..015 | Tenant dry-run, host rebuild, secret/DNS recovery, full E2E | Services restored within RPO/RTO |
