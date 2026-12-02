# P13-02 — Data Ownership, API Contracts & Schema Register

1. **Authoritative Application Entry**: `menu_it.application.create_application()`, centralized router `menu_it.api.v1.router.api_router` (28 routers), centralized `menu_it.database.models` registry, single Alembic history (`0001`–`0020`).
2. **Domain Boundaries**:
   - **Catalog**: `Menu`, `MenuCategory`, `MenuProduct`, `ProductVariantGroup/Option`, `ProductAddonGroup/Option`, `MenuVersion` (`0013`–`0014`).
   - **Tables**: `RestaurantFloor`, `RestaurantSection`, `DiningTable`, `Reservation`, `DiningSession` (`0015`).
   - **Ordering**: `CustomerCart`, `Order`, `OrderItem`, `OrderPriceBreakdown`, `OrderStatusHistory`, `OrderIdempotencyRecord` (`0016`).
   - **Payments & SaaS**: `PaymentIntent`, `PaymentTransaction`, `CashCollection`, `Refund`, `Invoice`, `LedgerEntry`, `ReconciliationRun`, `SubscriptionPlan`, `Subscription` (`0017`).
   - **Kitchen**: `KitchenStation`, `KitchenTicket`, `KitchenTicketItem`, `KitchenFulfillmentRecord` (`0018`).
   - **Engagement**: `CustomerProfile`, `CustomerAddress`, `CustomerConsent`, `CustomerFavorite`, `Review`, `RatingAggregate`, `LoyaltyProgram/Account/Transaction`, `Promotion/Redemption`, `SupportTicket` (`0019`).
   - **BI, Admin & Integrations**: `Fact*`, `TenantUsageRecord`, `PlatformIncident`, `IntegrationProvider`, `TenantIntegration`, `WebhookEndpoint/Delivery`, `ReportExportJob`, `ComplianceDataRequest` (`0020`).
