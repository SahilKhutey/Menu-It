# P13-11-12 Tenant-Level Recovery

- Full database restore and single-tenant recovery are distinct operations.
- Never run blanket `DELETE` statements or copy raw rows directly into production without FK and unique-constraint conflict analysis.
- Required workflow: restore backup to isolated DB -> export tenant graph using dependency-aware manifest (`organization_id` -> `restaurants` -> `branches` -> `menus` -> `orders`/`payments`) -> dry-run conflict check -> idempotent import with audit event and explicit approval.
