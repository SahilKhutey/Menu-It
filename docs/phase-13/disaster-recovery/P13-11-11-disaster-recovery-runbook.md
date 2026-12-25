# P13-11-11 Disaster Recovery Runbook

## Recovery Sequence
1. **Declare Incident**: assign incident ID, severity (`SEV-1`..`SEV-4`), and incident owner.
2. **Contain & Preserve**: halt unsafe deployments, isolate compromised host, preserve logs/manifests.
3. **Provision Clean Infrastructure**: bootstrap replacement host via `infrastructure/scripts/host-bootstrap.sh`.
4. **Recover Secrets & Config**: restore `/opt/menu-it/.env.production` from encrypted secret vault.
5. **Restore Database & Media**: run `restore-postgres-test.sh` / `restore-postgres.sh` and `restic restore`.
6. **Verify & Reconcile**: run `verify-restored-database.sql`, tenant isolation checks, and payment reconciliation.
7. **Approve & Cut Over**: obtain explicit recovery approval before switching DNS.
