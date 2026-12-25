"""Permission vocabulary definitions (FCD-05 §13.1, §13.2)."""

import enum


class Permission(enum.StrEnum):
    """Fine-grained permission tokens following resource:action naming standard."""

    # Organization resources
    ORGANIZATION_READ = "organization:read"
    ORGANIZATION_UPDATE = "organization:update"
    ORGANIZATION_SUSPEND = "organization:suspend"
    ORGANIZATION_TRANSFER_OWNERSHIP = "organization:transfer_ownership"
    ORGANIZATION_MANAGE_MEMBERS = "organization:manage_members"

    # Restaurant resources
    RESTAURANT_READ = "restaurant:read"
    RESTAURANT_CREATE = "restaurant:create"
    RESTAURANT_UPDATE = "restaurant:update"
    RESTAURANT_ARCHIVE = "restaurant:archive"

    # Branch resources
    BRANCH_READ = "branch:read"
    BRANCH_CREATE = "branch:create"
    BRANCH_UPDATE = "branch:update"
    BRANCH_MANAGE_ASSIGNMENTS = "branch:manage_assignments"

    # Menu resources
    MENU_READ = "menu:read"
    MENU_CREATE = "menu:create"
    MENU_UPDATE = "menu:update"
    MENU_PUBLISH = "menu:publish"

    # Order resources
    ORDER_READ = "order:read"
    ORDER_CREATE = "order:create"
    ORDER_UPDATE = "order:update"
    ORDER_CANCEL = "order:cancel"
    ORDER_ACCEPT = "order:accept"
    ORDER_REJECT = "order:reject"
    ORDER_PREPARE = "order:prepare"
    ORDER_READY = "order:ready"
    ORDER_SERVE = "order:serve"
    ORDER_DISPATCH = "order:dispatch"
    ORDER_COMPLETE = "order:complete"
    ORDER_MODIFY = "order:modify"
    ORDER_HISTORY_READ = "order:history_read"

    # Staff resources
    STAFF_READ = "staff:read"
    STAFF_INVITE = "staff:invite"
    STAFF_UPDATE = "staff:update"
    STAFF_REVOKE = "staff:revoke"

    # Billing resources
    BILLING_READ = "billing:read"
    BILLING_MANAGE = "billing:manage"

    # Payment & Financial Operations resources (Phase 09)
    PAYMENT_READ = "payment:read"
    PAYMENT_CREATE = "payment:create"
    PAYMENT_VERIFY = "payment:verify"
    PAYMENT_CASH_COLLECT = "payment:cash_collect"
    PAYMENT_CASH_READ = "payment:cash_read"
    PAYMENT_CASH_RECONCILE = "payment:cash_reconcile"
    REFUND_READ = "refund:read"
    REFUND_REQUEST = "refund:request"
    REFUND_APPROVE = "refund:approve"
    INVOICE_READ = "invoice:read"
    INVOICE_CREATE = "invoice:create"
    FINANCE_READ = "finance:read"
    FINANCE_RECONCILE = "finance:reconcile"

    # Kitchen & Order Fulfillment resources (Phase 10)
    KITCHEN_DASHBOARD_READ = "kitchen:dashboard_read"
    KITCHEN_TICKET_READ = "kitchen:ticket_read"
    KITCHEN_TICKET_ACKNOWLEDGE = "kitchen:ticket_acknowledge"
    KITCHEN_TICKET_PREPARE = "kitchen:ticket_prepare"
    KITCHEN_TICKET_HOLD = "kitchen:ticket_hold"
    KITCHEN_TICKET_CANCEL = "kitchen:ticket_cancel"
    KITCHEN_PRIORITY_MANAGE = "kitchen:priority_manage"
    KITCHEN_STATION_MANAGE = "kitchen:station_manage"
    KITCHEN_STAFF_ASSIGN = "kitchen:staff_assign"
    KITCHEN_FULFILLMENT_SERVE = "kitchen:fulfillment_serve"
    KITCHEN_FULFILLMENT_DISPATCH = "kitchen:fulfillment_dispatch"
    KITCHEN_HISTORY_READ = "kitchen:history_read"

    # Analytics resources
    ANALYTICS_READ = "analytics:read"

    # Table & Dining Operations resources (Phase 07)
    FLOOR_READ = "floor:read"
    FLOOR_MANAGE = "floor:manage"
    TABLE_READ = "table:read"
    TABLE_CREATE = "table:create"
    TABLE_UPDATE = "table:update"
    TABLE_DEACTIVATE = "table:deactivate"
    TABLE_STATUS_MANAGE = "table:status_manage"
    TABLE_QR_MANAGE = "table:qr_manage"
    SEATING_MANAGE = "seating:manage"
    RESERVATION_READ = "reservation:read"
    RESERVATION_CREATE = "reservation:create"
    RESERVATION_UPDATE = "reservation:update"
    RESERVATION_CANCEL = "reservation:cancel"
    RESERVATION_ASSIGN_TABLE = "reservation:assign_table"
    SESSION_READ = "session:read"
    SESSION_OPEN = "session:open"
    SESSION_COMPLETE = "session:complete"
    SESSION_TRANSFER = "session:transfer"
    STAFF_ASSIGNMENT_MANAGE = "staff_assignment:manage"

    # Platform administrative resources
    PLATFORM_MANAGE_ORGANIZATIONS = "platform:manage_organizations"
    PLATFORM_MANAGE_USERS = "platform:manage_users"
    PLATFORM_MANAGE_SUPPORT_ACCESS = "platform:manage_support_access"
    PLATFORM_VIEW_AUDIT_LOGS = "platform:view_audit_logs"

    # Phase 11: Customer Experience & Engagement
    CUSTOMERS_READ = "customers:read"
    CUSTOMERS_MANAGE = "customers:manage"
    REVIEWS_MODERATE = "reviews:moderate"
    LOYALTY_MANAGE = "loyalty:manage"
    PROMOTIONS_MANAGE = "promotions:manage"
    SUPPORT_MANAGE = "support:manage"

    # Phase 12: Analytics, Administration & Integrations
    ANALYTICS_EXPORT = "analytics:export"
    INTEGRATIONS_MANAGE = "integrations:manage"
    WEBHOOKS_MANAGE = "webhooks:manage"
    AUDIT_READ = "audit:read"
