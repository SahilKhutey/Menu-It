# P13-09-01 Branch and Release Policy

## Branch Topology
- `main`: protected release branch.
- `develop`: integration branch.
- `feature/*`, `fix/*`, `phase-13/*`: short-lived working branches merged via pull requests.
- `vX.Y.Z`: immutable release tags.

## GitHub Repository Settings (Manual Configuration Checklist)
1. Protect `main` from direct pushes and force pushes.
2. Require pull requests with passing `CI Quality Orchestrator` and `Security Scans & Quality Gates` checks.
3. Configure GitHub Environments `staging` and `production`, with required reviewers on `production`.
