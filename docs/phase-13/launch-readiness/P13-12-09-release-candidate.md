# P13-12-09 Release Candidate Engineering

- **Release Metadata**: `docs/phase-13/launch-readiness/release-candidate.yaml` (`0.1.0-rc.1`).
- **Build & Test Gates**: `pnpm validate`, `ruff`, `bandit`, `pytest`, `alembic heads`.
- **Immutable Promotion**: Build once in `Build & Publish Container Artifacts`, scan with Trivy, deploy by commit SHA to staging, and promote the identical staging-verified SHA to production.
