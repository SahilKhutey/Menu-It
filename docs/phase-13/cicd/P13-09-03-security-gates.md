# P13-09-03 Security Gates

`.github/workflows/security.yml` and `.github/workflows/build-images.yml` enforce:
- **Python SAST**: `bandit -r apps/api/src -ll -i` (fail-closed)
- **Python Dependencies**: `pip-audit --desc on`
- **Node Production Dependencies**: `pnpm audit --prod --audit-level high`
- **Secret Scanning**: `gitleaks/gitleaks-action@v2` (`fetch-depth: 0`)
- **Container Image Scanning**: `aquasecurity/trivy-action@0.28.0` (`severity: HIGH,CRITICAL`, `exit-code: "1"`)
- **SBOM & Provenance**: enabled on all three GHCR images (`provenance: true`, `sbom: true`).
