# Menu-It Incident Response Runbook

## Severity Definitions
- **SEV-1**: Complete outage, data loss, suspected compromise, or financial integrity issue.
- **SEV-2**: Major functionality unavailable or substantial restaurant impact.
- **SEV-3**: Limited functionality or isolated tenant impact.
- **SEV-4**: Minor operational issue without material customer impact.

## Incident Report Template
- **Incident ID / Detected (UTC) / Owner / Severity**:
- **Affected Environment / Services / Tenants**:
- **Timeline**: Detection -> Containment -> Recovery Started -> Verification -> Restored
- **Recovery Metadata**: Backup ID, Target Timestamp, `alembic_version`, RPO achieved, RTO achieved
- **Verification**: API health, Web/Admin, DB integrity, Tenant isolation, Orders/Payments reconciled, Media, Jobs, Monitoring
- **Post-Incident Review**: Root cause, preventive actions, follow-up owner, due date
