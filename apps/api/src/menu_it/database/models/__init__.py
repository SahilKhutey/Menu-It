"""Database models registry (FCD-04 §7.3)."""

from menu_it.database.models.audit import OrganizationAuditEvent
from menu_it.database.models.background_job import BackgroundJobModel
from menu_it.database.models.branch import Branch, BranchStatus
from menu_it.database.models.branch_assignment import BranchAssignment, BranchRole
from menu_it.database.models.credential import UserCredential
from menu_it.database.models.dead_letter_job import DeadLetterJobModel
from menu_it.database.models.event_outbox import EventOutboxModel
from menu_it.database.models.file import FileModel
from menu_it.database.models.idempotency import IdempotencyRecord
from menu_it.database.models.kitchen import (
    KitchenConfiguration,
    KitchenEventInbox,
    KitchenFulfillmentRecord,
    KitchenStaffAssignment,
    KitchenStation,
    KitchenStationRoute,
    KitchenStatusHistory,
    KitchenTicket,
    KitchenTicketItem,
)
from menu_it.database.models.menu import (
    Menu,
    MenuCategory,
    MenuImportJob,
    MenuProduct,
    MenuProductMedia,
    MenuScheduleException,
    MenuSchedulePeriod,
    MenuVersion,
    ProductAddonGroup,
    ProductAddonOption,
    ProductVariantGroup,
    ProductVariantOption,
)
from menu_it.database.models.notification import (
    NotificationDeliveryModel,
    NotificationModel,
)
from menu_it.database.models.organization import (
    Organization,
    OrganizationStatus,
    Tenant,
    TenantStatus,
)
from menu_it.database.models.ordering import (
    CartItem,
    CartItemCustomization,
    CustomerCart,
    Order,
    OrderDeliveryAddress,
    OrderFulfillmentDetail,
    OrderIdempotencyRecord,
    OrderItem,
    OrderItemCustomization,
    OrderModification,
    OrderPriceBreakdown,
    OrderStatusHistory,
)
from menu_it.database.models.organization_invitation import OrganizationInvitation
from menu_it.database.models.organization_membership import (
    MembershipStatus,
    OrganizationMembership,
    OrganizationRole,
)
from menu_it.database.models.organization_profile import (
    OrganizationProfile,
    OrganizationVerificationStatus,
)
from menu_it.database.models.payments import (
    CashCollection,
    Invoice,
    LedgerAccount,
    LedgerEntry,
    LedgerTransaction,
    PaymentAttempt,
    PaymentEvent,
    PaymentIdempotencyRecord,
    PaymentIntent,
    PaymentTransaction,
    ReconciliationItem,
    ReconciliationRun,
    Refund,
    Subscription,
    SubscriptionInvoice,
    SubscriptionPlan,
    TaxRule,
)
from menu_it.database.models.platform import (
    PlatformMembership,
    PlatformMembershipStatus,
    PlatformRole,
)
from menu_it.database.models.processed_event import ProcessedEventModel
from menu_it.database.models.publishing import (
    MenuAnalyticsDaily,
    RestaurantCustomDomain,
    RestaurantQRCode,
)
from menu_it.database.models.rbac import (
    PermissionRecord,
    Role,
    RolePermission,
    RoleScope,
    UserRoleAssignment,
)
from menu_it.database.models.user_profile import UserProfile
from menu_it.database.models.recovery import PasswordResetToken
from menu_it.database.models.restaurant import (
    Restaurant,
    RestaurantStatus,
)
from menu_it.database.models.restaurant_configuration import (
    BranchConfiguration,
    BranchServiceConfiguration,
    BranchWeeklyHour,
    RestaurantBranding,
    RestaurantConfigurationRevision,
    RestaurantOperationalSetting,
    RestaurantPublication,
    RestaurantScheduleException,
    RestaurantServiceConfiguration,
    RestaurantWeeklyHour,
)
from menu_it.database.models.restaurant_membership import (
    RestaurantMembership,
    RestaurantRole,
)
from menu_it.database.models.restaurant_profile import RestaurantProfileRecord
from menu_it.database.models.scheduled_job import (
    ScheduledJobModel,
    ScheduledJobRunModel,
)
from menu_it.database.models.security_audit import SecurityAuditEventModel
from menu_it.database.models.session import (
    RefreshTokenRecord,
    SessionStatus,
    UserSession,
)
from menu_it.database.models.settings import OrganizationSettings, RestaurantSettings
from menu_it.database.models.table_operations import (
    DiningSession,
    DiningSessionTable,
    DiningTable,
    Reservation,
    ReservationTableAssignment,
    RestaurantFloor,
    RestaurantSection,
    TableQRAssignment,
    TableStaffAssignment,
    TableStatusHistory,
    TableTransfer,
)
from menu_it.database.models.user import (
    User,
    UserStatus,
    normalize_email,
)
from menu_it.database.models.verification import EmailVerificationToken

__all__ = [
    "BackgroundJobModel",
    "CartItem",
    "CartItemCustomization",
    "CustomerCart",
    "Branch",
    "BranchAssignment",
    "BranchConfiguration",
    "BranchRole",
    "BranchServiceConfiguration",
    "BranchStatus",
    "BranchWeeklyHour",
    "CashCollection",
    "DeadLetterJobModel",
    "DiningSession",
    "DiningSessionTable",
    "DiningTable",
    "EmailVerificationToken",
    "EventOutboxModel",
    "FileModel",
    "IdempotencyRecord",
    "Invoice",
    "KitchenConfiguration",
    "KitchenEventInbox",
    "KitchenFulfillmentRecord",
    "KitchenStaffAssignment",
    "KitchenStation",
    "KitchenStationRoute",
    "KitchenStatusHistory",
    "KitchenTicket",
    "KitchenTicketItem",
    "LedgerAccount",
    "LedgerEntry",
    "LedgerTransaction",
    "Menu",
    "MenuAnalyticsDaily",
    "MenuCategory",
    "MenuImportJob",
    "MenuProduct",
    "MenuProductMedia",
    "MenuScheduleException",
    "MenuSchedulePeriod",
    "MenuVersion",
    "MembershipStatus",
    "ProductAddonGroup",
    "ProductAddonOption",
    "ProductVariantGroup",
    "ProductVariantOption",
    "NotificationDeliveryModel",
    "NotificationModel",
    "Order",
    "OrderDeliveryAddress",
    "OrderFulfillmentDetail",
    "OrderIdempotencyRecord",
    "OrderItem",
    "OrderItemCustomization",
    "OrderModification",
    "OrderPriceBreakdown",
    "OrderStatusHistory",
    "Organization",
    "OrganizationAuditEvent",
    "OrganizationInvitation",
    "OrganizationMembership",
    "OrganizationProfile",
    "OrganizationRole",
    "OrganizationSettings",
    "OrganizationStatus",
    "OrganizationVerificationStatus",
    "PasswordResetToken",
    "PaymentAttempt",
    "PaymentEvent",
    "PaymentIdempotencyRecord",
    "PaymentIntent",
    "PaymentTransaction",
    "PermissionRecord",
    "PlatformMembership",
    "PlatformMembershipStatus",
    "PlatformRole",
    "ProcessedEventModel",
    "ReconciliationItem",
    "ReconciliationRun",
    "RefreshTokenRecord",
    "Refund",
    "Reservation",
    "ReservationTableAssignment",
    "Role",
    "RolePermission",
    "RoleScope",
    "Restaurant",
    "RestaurantBranding",
    "RestaurantConfigurationRevision",
    "RestaurantCustomDomain",
    "RestaurantFloor",
    "RestaurantMembership",
    "RestaurantOperationalSetting",
    "RestaurantProfileRecord",
    "RestaurantPublication",
    "RestaurantQRCode",
    "RestaurantRole",
    "RestaurantScheduleException",
    "RestaurantSection",
    "RestaurantServiceConfiguration",
    "RestaurantSettings",
    "RestaurantStatus",
    "RestaurantWeeklyHour",
    "ScheduledJobModel",
    "ScheduledJobRunModel",
    "SecurityAuditEventModel",
    "SessionStatus",
    "Subscription",
    "SubscriptionInvoice",
    "SubscriptionPlan",
    "TableQRAssignment",
    "TableStaffAssignment",
    "TableStatusHistory",
    "TableTransfer",
    "TaxRule",
    "Tenant",
    "TenantStatus",
    "User",
    "UserCredential",
    "UserProfile",
    "UserRoleAssignment",
    "UserSession",
    "UserStatus",
    "normalize_email",
]
