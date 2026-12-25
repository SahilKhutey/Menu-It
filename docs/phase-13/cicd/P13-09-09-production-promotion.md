# P13-09-09 Production Promotion

`.github/workflows/deploy-production.yml`:
- Triggered manually via `workflow_dispatch` with `commit_sha` (40-char SHA verified in staging) and `confirm_production == 'YES_DEPLOY_PROD'`.
- Protected by GitHub Environment `production` (required reviewers + secrets `PROD_DEPLOY_HOST`, `PROD_DEPLOY_USER`, `PROD_SSH_KEY`, `PROD_KNOWN_HOSTS`, `PROD_API_URL`).
- Executes `infrastructure/scripts/deploy.sh` on `/opt/menu-it` using the exact staging-tested SHA, followed by `python tests/deployment/smoke.py`.
