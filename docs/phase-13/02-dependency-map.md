# Phase 13 — Cross-Module Dependency & Ownership Map (`P13-00`)

| Domain Data | Authoritative Owner | Downstream Consumers |
| :--- | :--- | :--- |
| **User Identity & Platform Roles** | Phase 02 (`users`, `platform_memberships`, `roles`) | All tenant & platform modules |
| **Tenant, Restaurant & Branch** | Phase 03/04 (`organizations`, `restaurants`, `branches`, `restaurant_configurations`) | Menus, Publishing, Tables, Ordering, Payments, Kitchen, Analytics |
| **Menu, Pricing & Published Snapshot** | Phase 05/06 (`menus`, `menu_products`, `menu_versions`, `published_menus`) | Public Storefront, Cart/Ordering, Product Analytics |
| **Tables, Reservations & Dining Sessions** | Phase 07 (`tables`, `reservations`, `dining_sessions`) | QR Menu (`/r/[slug]/t/[token]`), Dine-in Ordering |
| **Cart & Order Lifecycle** | Phase 08 (`customer_carts`, `orders`, `order_items`) | Payments, Kitchen, Customer Engagement, Sales/Order Analytics |
| **Payments, Refunds, Ledger & Subscriptions** | Phase 09 (`payment_transactions`, `refunds`, `ledger_entries`, `subscriptions`) | Orders, Finance/Billing UI, Sales Analytics, Platform Subscription Admin |
| **Kitchen Queue & Fulfillment** | Phase 10 (`kitchen_tickets`, `kitchen_ticket_items`) | Order Fulfillment Status, Preparation-Time Analytics |
| **Events, Jobs & Notifications** | FCD-09 / FCD-10 (`event_outbox`, `background_jobs`, `notifications`) | Kitchen dispatch, Analytics projections, Webhooks, Exports |
