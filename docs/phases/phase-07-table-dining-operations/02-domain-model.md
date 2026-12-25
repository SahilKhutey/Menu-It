# Phase 07 Domain Model & State Machines

## 1. Core Ownership Boundaries
- **Physical Asset**: `RestaurantFloor` -> `RestaurantSection` -> `DiningTable` (branch-scoped, optimistic `version`).
- **Planned Booking**: `Reservation` <-> `ReservationTableAssignment` <-> `DiningTable` (independent lifecycle + time-window overlap detection).
- **Actual Visit**: `DiningSession` <-> `DiningSessionTable` <-> `DiningTable` (supports multi-table seating, atomic transfers via `TableTransfer`, and future order/billing `dining_session_id` FK).
- **Controlled Entry**: `TableQRAssignment` links a `DiningTable` to a Phase 06 `RestaurantQRCode` with an opaque `public_table_token` (`/r/{slug}/t/{token}`). Scanning a QR code **never** opens a dining session.

## 2. State Transition Policies

### 2.1 Table Operational Status
- `AVAILABLE` -> `RESERVED`, `HELD`, `OCCUPIED`, `OUT_OF_SERVICE`
- `RESERVED` -> `OCCUPIED`, `AVAILABLE`, `OUT_OF_SERVICE`
- `HELD` -> `OCCUPIED`, `AVAILABLE`, `OUT_OF_SERVICE`
- `OCCUPIED` -> `CLEANING` (only via session release/completion or transfer)
- `CLEANING` -> `AVAILABLE`, `OUT_OF_SERVICE`
- `OUT_OF_SERVICE` -> `AVAILABLE`

### 2.2 Reservation Status
- `PENDING` -> `CONFIRMED`, `CANCELLED`, `CHECKED_IN`
- `CONFIRMED` -> `CHECKED_IN`, `CANCELLED`, `NO_SHOW`
- `CHECKED_IN` -> `SEATED`, `CANCELLED`
- `SEATED` -> `COMPLETED`

### 2.3 Dining Session Status
- `OPEN` -> `ACTIVE`, `CANCELLED`
- `ACTIVE` -> `BILLING`, `COMPLETED`, `CANCELLED`
- `BILLING` -> `ACTIVE`, `COMPLETED`
