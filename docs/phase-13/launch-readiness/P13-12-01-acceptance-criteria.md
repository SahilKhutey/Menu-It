# P13-12-01 Product Acceptance Criteria

| ID | Requirement | Acceptance Condition |
|---|---|---|
| ACC-001..002 | User login & invalid login | Valid credentials establish session; invalid credentials return 401 |
| ACC-003..006 | Organization, membership, restaurant & branch setup | Authorized members manage scoped entities; unauthorized roles rejected |
| ACC-007 | Tenant isolation | Tenant A cannot read/mutate Tenant B resources (403/404) |
| ACC-008..010 | Session expiry, audit logging & health endpoints | Protected routes enforce active sessions; `/api/v1/health` reports status |
| ACC-011..014 | Catalog, ordering, payments & kitchen | Server calculates totals, idempotency prevents duplicate orders/charges |
