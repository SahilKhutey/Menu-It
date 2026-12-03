# P13-09-05 GHCR Publishing

`.github/workflows/build-images.yml` publishes immutable images only after `CI Quality Orchestrator` succeeds (`workflow_run`):
- `ghcr.io/sahilkhutey/menu-it-api:<40-char-sha>`
- `ghcr.io/sahilkhutey/menu-it-web:<40-char-sha>`
- `ghcr.io/sahilkhutey/menu-it-admin:<40-char-sha>`

Each build attaches BuildKit provenance and SBOM metadata and must pass Trivy `HIGH,CRITICAL` scanning.
