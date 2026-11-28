"""Version 1 API router."""

from fastapi import APIRouter

from menu_it.api.v1.endpoints import (
    analytics_admin,
    auth,
    billing,
    branches,
    business_context,
    customer_experience,
    database_health,
    files,
    health,
    identity,
    internal_jobs,
    kitchen,
    menus,
    metrics,
    notifications,
    ordering,
    organization_extras,
    organizations,
    payments,
    publishing,
    restaurant_configuration,
    restaurant_studio,
    roles,
    security,
    sessions,
    system,
    table_operations,
)
from menu_it.api.v1.modules.restaurants.router import router as restaurants_router

api_router = APIRouter()
api_router.include_router(health.router, tags=["Health"])
api_router.include_router(metrics.router, tags=["Observability"])
api_router.include_router(system.router, tags=["System"])
api_router.include_router(database_health.router, tags=["Database"])
api_router.include_router(files.router, tags=["Files"])
api_router.include_router(notifications.router, tags=["Notifications"])
api_router.include_router(internal_jobs.router, tags=["Internal Jobs & DLQ"])
api_router.include_router(auth.router, tags=["Authentication"])
api_router.include_router(identity.router, tags=["Identity"])
api_router.include_router(sessions.router, tags=["Sessions"])
api_router.include_router(security.router, tags=["Account Security"])
api_router.include_router(roles.router, tags=["Roles & Permissions"])
api_router.include_router(organizations.router, tags=["Organizations"])
api_router.include_router(organization_extras.router)
api_router.include_router(business_context.router)
api_router.include_router(restaurants_router, prefix="/restaurants", tags=["Restaurants"])
api_router.include_router(branches.router, tags=["Branches"])
api_router.include_router(restaurant_configuration.router)
api_router.include_router(restaurant_studio.router)
api_router.include_router(menus.router)
api_router.include_router(publishing.router)
api_router.include_router(table_operations.router)
api_router.include_router(ordering.router)
api_router.include_router(payments.router)
api_router.include_router(billing.router)
api_router.include_router(kitchen.router)
api_router.include_router(customer_experience.router, tags=["Customer Experience"])
api_router.include_router(analytics_admin.router, tags=["Analytics, Admin & Integrations"])
