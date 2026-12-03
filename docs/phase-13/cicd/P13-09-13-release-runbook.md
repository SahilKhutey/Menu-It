# P13-09-13 Release Runbook

## Standard Release
1. Merge PR to `main` after `CI Quality Orchestrator` and `Security Scans & Quality Gates` pass.
2. `Build & Publish Container Artifacts` builds, scans (Trivy), and pushes `api`, `web`, and `admin` images tagged with the 40-char SHA.
3. `Deploy to Staging` automatically deploys to `/opt/menu-it-staging` and runs smoke tests.
4. Trigger `Deploy to Production` (`workflow_dispatch`) with the staging-verified 40-char SHA and `YES_DEPLOY_PROD`.

## Emergency Rollback
```bash
ssh "$PROD_USER@$PROD_HOST" "cd /opt/menu-it && ./infrastructure/scripts/rollback.sh"
```
