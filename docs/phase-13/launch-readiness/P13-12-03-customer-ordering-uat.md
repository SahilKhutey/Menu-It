# P13-12-03 Customer Ordering UAT

- **Test Coverage (`apps/api/tests/unit/test_phase13_production_readiness.py`, `test_phase08_ordering.py`)**:
  - Verifies Catalog -> Cart -> Checkout -> Order lifecycle with server-side price/total calculation and idempotency keys.
- **Staging UAT Scenarios (`UAT-ORD-001`..`010`)**: Published menu discovery, unpublished menu denial, unavailable product rejection, quantity recalculation, duplicate submission idempotency, and order tracking token authorization.
