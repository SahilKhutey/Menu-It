"""Phase 11 Customer Experience & Engagement API endpoints."""

from __future__ import annotations

from datetime import datetime
from typing import Annotated, Any
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query, Request, status
from pydantic import BaseModel, Field
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from menu_it.api.dependencies.authentication import get_authenticated_principal
from menu_it.api.dependencies.request_context import get_request_id
from menu_it.api.dependencies.tenant import TenantContext, get_tenant_context_from_request
from menu_it.api.exceptions.responses import success_response
from menu_it.api.schemas.common import APIResponse
from menu_it.auth.principal import AuthenticatedPrincipal
from menu_it.authorization.permissions import Permission
from menu_it.authorization.policies import ORGANIZATION_ROLE_PERMISSIONS
from menu_it.database.models.customer_experience import (
    LoyaltyAccount,
    LoyaltyTransaction,
    Promotion,
    RatingAggregate,
    Review,
    SupportTicket,
    SupportTicketMessage,
)
from menu_it.database.models.ordering import Order
from menu_it.database.models.restaurant import Restaurant
from menu_it.database.models.user import User
from menu_it.database.session import get_db_session
from menu_it.services.customer_experience import (
    CustomerExperienceError,
    CustomerOrderEngagementService,
    CustomerProfileService,
    LoyaltyService,
    PromotionService,
    ReviewService,
    SupportService,
)

router = APIRouter()


def _require_permission(tenant: TenantContext, permission: Permission) -> None:
    perms = ORGANIZATION_ROLE_PERMISSIONS.get(tenant.organization_role, set())
    if permission not in perms:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail=f"Missing permission: {permission.value}",
        )


def _handle_domain_error(exc: CustomerExperienceError) -> HTTPException:
    code_map = {
        "USER_NOT_FOUND": 404,
        "ADDRESS_NOT_FOUND": 404,
        "ORDER_NOT_FOUND": 404,
        "RESTAURANT_NOT_FOUND": 404,
        "FAVORITE_NOT_FOUND": 404,
        "REVIEW_NOT_FOUND": 404,
        "TICKET_NOT_FOUND": 404,
        "ORDER_ALREADY_CLAIMED": 409,
        "DUPLICATE_PROMO_CODE": 409,
    }
    return HTTPException(
        status_code=code_map.get(exc.code, 400),
        detail={"code": exc.code, "message": exc.message},
    )


class CustomerProfileUpdateIn(BaseModel):
    first_name: str | None = None
    last_name: str | None = None
    phone_number: str | None = None
    preferred_channel: str | None = None
    dietary_preferences: list[str] | None = None
    allergens: list[str] | None = None
    default_language: str | None = None
    default_currency: str | None = None
    birth_month: int | None = Field(default=None, ge=1, le=12)
    birth_day: int | None = Field(default=None, ge=1, le=31)


class CustomerAddressIn(BaseModel):
    label: str = "Home"
    recipient_name: str
    phone_number: str
    line1: str
    line2: str | None = None
    city: str
    state: str | None = None
    postal_code: str
    country_code: str = "IN"
    delivery_instructions: str | None = None
    is_default: bool = False


class ConsentUpdateIn(BaseModel):
    consent_type: str
    granted: bool
    organization_id: UUID | None = None
    source: str = "WEB"


class NotificationPrefsUpdateIn(BaseModel):
    order_updates_in_app: bool | None = None
    order_updates_email: bool | None = None
    order_updates_push: bool | None = None
    promotions_email: bool | None = None
    promotions_push: bool | None = None
    loyalty_updates_in_app: bool | None = None
    quiet_hours_start: str | None = None
    quiet_hours_end: str | None = None


class ClaimGuestOrderIn(BaseModel):
    tracking_token: str


class FavoriteIn(BaseModel):
    restaurant_id: UUID
    target_type: str = Field(pattern="^(RESTAURANT|PRODUCT)$")
    target_id: UUID
    notes: str | None = None


class ReviewSubmitIn(BaseModel):
    restaurant_id: UUID
    rating: int = Field(ge=1, le=5)
    title: str | None = None
    comment: str | None = None
    order_id: UUID | None = None
    product_id: UUID | None = None


class ReviewModerateIn(BaseModel):
    moderation_status: str = Field(pattern="^(PENDING|PUBLISHED|HIDDEN|FLAGGED)$")


class ReviewReplyIn(BaseModel):
    reply: str = Field(min_length=1)


class LoyaltyProgramUpdateIn(BaseModel):
    name: str | None = None
    is_active: bool | None = None
    points_per_currency_unit: float | None = None
    currency_unit_minor: int | None = None
    redemption_value_minor_per_point: int | None = None
    min_redeem_points: int | None = None
    expiry_days: int | None = None
    tiers_config: list[dict[str, Any]] | None = None


class LoyaltyAdjustIn(BaseModel):
    user_id: UUID
    points_delta: int
    description: str = Field(min_length=1)
    idempotency_key: str | None = None


class PromotionCreateIn(BaseModel):
    code: str = Field(min_length=2, max_length=40)
    title: str = Field(min_length=2, max_length=160)
    description: str | None = None
    discount_type: str = Field(pattern="^(PERCENTAGE|FIXED_MINOR|FREE_DELIVERY)$")
    discount_value: int = Field(ge=0)
    max_discount_minor: int | None = None
    min_order_minor: int = 0
    applicable_channels: list[str] = Field(default_factory=list)
    max_total_uses: int | None = None
    max_uses_per_customer: int = 1
    starts_at: datetime | None = None
    ends_at: datetime | None = None
    is_active: bool = True


class PromotionValidateIn(BaseModel):
    restaurant_id: UUID
    code: str
    order_subtotal_minor: int = Field(ge=0)
    order_channel: str = "DINE_IN"


class PromotionPatchIn(BaseModel):
    is_active: bool | None = None
    title: str | None = None
    ends_at: datetime | None = None


class SupportTicketCreateIn(BaseModel):
    restaurant_id: UUID
    subject: str = Field(min_length=3, max_length=200)
    body: str = Field(min_length=1)
    category: str = "GENERAL"
    priority: str = "NORMAL"
    order_id: UUID | None = None


class SupportMessageIn(BaseModel):
    body: str = Field(min_length=1)
    is_internal_note: bool = False


class SupportTicketPatchIn(BaseModel):
    status: str = Field(pattern="^(OPEN|IN_PROGRESS|WAITING_CUSTOMER|RESOLVED|CLOSED)$")
    priority: str | None = None
    assigned_staff_user_id: UUID | None = None


# ---------------------------------------------------------------------------
# Customer Self-Service Routes (/customer/*)
# ---------------------------------------------------------------------------


@router.get("/customer/profile", response_model=APIResponse[dict[str, Any]])
async def get_customer_profile(
    request: Request,
    principal: Annotated[AuthenticatedPrincipal, Depends(get_authenticated_principal)],
    session: Annotated[AsyncSession, Depends(get_db_session)],
) -> APIResponse[dict[str, Any]]:
    svc = CustomerProfileService(session)
    try:
        data = await svc.get_or_create_profile(principal.user_id)
        await session.commit()
    except CustomerExperienceError as exc:
        raise _handle_domain_error(exc) from exc
    return success_response(data=data, request_id=get_request_id(request))


@router.put("/customer/profile", response_model=APIResponse[dict[str, Any]])
async def update_customer_profile(
    payload: CustomerProfileUpdateIn,
    request: Request,
    principal: Annotated[AuthenticatedPrincipal, Depends(get_authenticated_principal)],
    session: Annotated[AsyncSession, Depends(get_db_session)],
) -> APIResponse[dict[str, Any]]:
    svc = CustomerProfileService(session)
    try:
        data = await svc.update_profile(principal.user_id, payload.model_dump(exclude_none=True))
    except CustomerExperienceError as exc:
        raise _handle_domain_error(exc) from exc
    return success_response(data=data, request_id=get_request_id(request))


@router.get("/customer/addresses", response_model=APIResponse[list[dict[str, Any]]])
async def list_customer_addresses(
    request: Request,
    principal: Annotated[AuthenticatedPrincipal, Depends(get_authenticated_principal)],
    session: Annotated[AsyncSession, Depends(get_db_session)],
) -> APIResponse[list[dict[str, Any]]]:
    rows = await CustomerProfileService(session).list_addresses(principal.user_id)
    return success_response(
        data=[
            {
                "id": str(r.id),
                "label": r.label,
                "recipient_name": r.recipient_name,
                "phone_number": r.phone_number,
                "line1": r.line1,
                "line2": r.line2,
                "city": r.city,
                "state": r.state,
                "postal_code": r.postal_code,
                "country_code": r.country_code,
                "delivery_instructions": r.delivery_instructions,
                "is_default": r.is_default,
            }
            for r in rows
        ],
        request_id=get_request_id(request),
    )


@router.post(
    "/customer/addresses",
    status_code=status.HTTP_201_CREATED,
    response_model=APIResponse[dict[str, Any]],
)
async def create_customer_address(
    payload: CustomerAddressIn,
    request: Request,
    principal: Annotated[AuthenticatedPrincipal, Depends(get_authenticated_principal)],
    session: Annotated[AsyncSession, Depends(get_db_session)],
) -> APIResponse[dict[str, Any]]:
    addr = await CustomerProfileService(session).add_address(
        principal.user_id, payload.model_dump()
    )
    return success_response(
        data={"id": str(addr.id), "label": addr.label, "is_default": addr.is_default},
        request_id=get_request_id(request),
    )


@router.delete("/customer/addresses/{address_id}", response_model=APIResponse[dict[str, str]])
async def delete_customer_address(
    address_id: UUID,
    request: Request,
    principal: Annotated[AuthenticatedPrincipal, Depends(get_authenticated_principal)],
    session: Annotated[AsyncSession, Depends(get_db_session)],
) -> APIResponse[dict[str, str]]:
    try:
        await CustomerProfileService(session).delete_address(principal.user_id, address_id)
    except CustomerExperienceError as exc:
        raise _handle_domain_error(exc) from exc
    return success_response(data={"status": "deleted"}, request_id=get_request_id(request))


@router.get("/customer/consents", response_model=APIResponse[list[dict[str, Any]]])
async def list_customer_consents(
    request: Request,
    principal: Annotated[AuthenticatedPrincipal, Depends(get_authenticated_principal)],
    session: Annotated[AsyncSession, Depends(get_db_session)],
) -> APIResponse[list[dict[str, Any]]]:
    rows = await CustomerProfileService(session).list_consents(principal.user_id)
    return success_response(
        data=[
            {
                "id": str(r.id),
                "consent_type": r.consent_type,
                "granted": r.granted,
                "organization_id": str(r.organization_id) if r.organization_id else None,
                "source": r.source,
            }
            for r in rows
        ],
        request_id=get_request_id(request),
    )


@router.put("/customer/consents", response_model=APIResponse[dict[str, Any]])
async def upsert_customer_consent(
    payload: ConsentUpdateIn,
    request: Request,
    principal: Annotated[AuthenticatedPrincipal, Depends(get_authenticated_principal)],
    session: Annotated[AsyncSession, Depends(get_db_session)],
) -> APIResponse[dict[str, Any]]:
    row = await CustomerProfileService(session).upsert_consent(
        user_id=principal.user_id,
        consent_type=payload.consent_type,
        granted=payload.granted,
        organization_id=payload.organization_id,
        source=payload.source,
    )
    return success_response(
        data={"id": str(row.id), "consent_type": row.consent_type, "granted": row.granted},
        request_id=get_request_id(request),
    )


@router.get("/customer/notification-preferences", response_model=APIResponse[dict[str, Any]])
async def get_notification_preferences(
    request: Request,
    principal: Annotated[AuthenticatedPrincipal, Depends(get_authenticated_principal)],
    session: Annotated[AsyncSession, Depends(get_db_session)],
) -> APIResponse[dict[str, Any]]:
    pref = await CustomerProfileService(session).get_or_create_notification_prefs(principal.user_id)
    return success_response(
        data={
            "order_updates_in_app": pref.order_updates_in_app,
            "order_updates_email": pref.order_updates_email,
            "order_updates_push": pref.order_updates_push,
            "promotions_email": pref.promotions_email,
            "promotions_push": pref.promotions_push,
            "loyalty_updates_in_app": pref.loyalty_updates_in_app,
            "quiet_hours_start": pref.quiet_hours_start,
            "quiet_hours_end": pref.quiet_hours_end,
        },
        request_id=get_request_id(request),
    )


@router.put("/customer/notification-preferences", response_model=APIResponse[dict[str, Any]])
async def update_notification_preferences(
    payload: NotificationPrefsUpdateIn,
    request: Request,
    principal: Annotated[AuthenticatedPrincipal, Depends(get_authenticated_principal)],
    session: Annotated[AsyncSession, Depends(get_db_session)],
) -> APIResponse[dict[str, Any]]:
    pref = await CustomerProfileService(session).update_notification_prefs(
        principal.user_id, payload.model_dump(exclude_none=True)
    )
    return success_response(
        data={
            "order_updates_in_app": pref.order_updates_in_app,
            "order_updates_email": pref.order_updates_email,
            "order_updates_push": pref.order_updates_push,
            "promotions_email": pref.promotions_email,
            "promotions_push": pref.promotions_push,
            "loyalty_updates_in_app": pref.loyalty_updates_in_app,
        },
        request_id=get_request_id(request),
    )


@router.get("/customer/orders", response_model=APIResponse[list[dict[str, Any]]])
async def list_customer_orders(
    request: Request,
    principal: Annotated[AuthenticatedPrincipal, Depends(get_authenticated_principal)],
    session: Annotated[AsyncSession, Depends(get_db_session)],
    restaurant_id: UUID | None = Query(default=None),
) -> APIResponse[list[dict[str, Any]]]:
    orders = await CustomerOrderEngagementService(session).list_customer_orders(
        principal.user_id, restaurant_id=restaurant_id
    )
    return success_response(
        data=[
            {
                "id": str(o.id),
                "order_number": o.order_number,
                "restaurant_id": str(o.restaurant_id),
                "branch_id": str(o.branch_id),
                "order_type": o.order_type,
                "order_status": o.order_status,
                "payment_status": o.payment_status,
                "currency_code": o.currency_code,
                "grand_total_minor": o.grand_total_minor,
                "submitted_at": o.submitted_at.isoformat() if o.submitted_at else None,
            }
            for o in orders
        ],
        request_id=get_request_id(request),
    )


@router.post("/customer/orders/claim-guest", response_model=APIResponse[dict[str, Any]])
async def claim_guest_order(
    payload: ClaimGuestOrderIn,
    request: Request,
    principal: Annotated[AuthenticatedPrincipal, Depends(get_authenticated_principal)],
    session: Annotated[AsyncSession, Depends(get_db_session)],
) -> APIResponse[dict[str, Any]]:
    try:
        order = await CustomerOrderEngagementService(session).claim_guest_order(
            user_id=principal.user_id, tracking_token=payload.tracking_token
        )
    except CustomerExperienceError as exc:
        raise _handle_domain_error(exc) from exc
    return success_response(
        data={"order_id": str(order.id), "order_number": order.order_number},
        request_id=get_request_id(request),
    )


@router.post("/customer/orders/{order_id}/reorder", response_model=APIResponse[dict[str, str]])
async def reorder_past_order(
    order_id: UUID,
    request: Request,
    principal: Annotated[AuthenticatedPrincipal, Depends(get_authenticated_principal)],
    session: Annotated[AsyncSession, Depends(get_db_session)],
) -> APIResponse[dict[str, str]]:
    try:
        cart_id = await CustomerOrderEngagementService(session).reorder_into_cart(
            user_id=principal.user_id, order_id=order_id
        )
    except CustomerExperienceError as exc:
        raise _handle_domain_error(exc) from exc
    return success_response(data={"cart_id": str(cart_id)}, request_id=get_request_id(request))


@router.get("/customer/favorites", response_model=APIResponse[list[dict[str, Any]]])
async def list_customer_favorites(
    request: Request,
    principal: Annotated[AuthenticatedPrincipal, Depends(get_authenticated_principal)],
    session: Annotated[AsyncSession, Depends(get_db_session)],
) -> APIResponse[list[dict[str, Any]]]:
    rows = await CustomerOrderEngagementService(session).list_favorites(principal.user_id)
    return success_response(
        data=[
            {
                "id": str(r.id),
                "restaurant_id": str(r.restaurant_id),
                "target_type": r.target_type,
                "target_id": str(r.target_id),
                "notes": r.notes,
            }
            for r in rows
        ],
        request_id=get_request_id(request),
    )


@router.post(
    "/customer/favorites",
    status_code=status.HTTP_201_CREATED,
    response_model=APIResponse[dict[str, Any]],
)
async def add_customer_favorite(
    payload: FavoriteIn,
    request: Request,
    principal: Annotated[AuthenticatedPrincipal, Depends(get_authenticated_principal)],
    session: Annotated[AsyncSession, Depends(get_db_session)],
) -> APIResponse[dict[str, Any]]:
    try:
        fav = await CustomerOrderEngagementService(session).add_favorite(
            user_id=principal.user_id,
            restaurant_id=payload.restaurant_id,
            target_type=payload.target_type,
            target_id=payload.target_id,
            notes=payload.notes,
        )
    except CustomerExperienceError as exc:
        raise _handle_domain_error(exc) from exc
    return success_response(
        data={"id": str(fav.id), "target_type": fav.target_type, "target_id": str(fav.target_id)},
        request_id=get_request_id(request),
    )


@router.delete(
    "/customer/favorites/{target_type}/{target_id}", response_model=APIResponse[dict[str, str]]
)
async def remove_customer_favorite(
    target_type: str,
    target_id: UUID,
    request: Request,
    principal: Annotated[AuthenticatedPrincipal, Depends(get_authenticated_principal)],
    session: Annotated[AsyncSession, Depends(get_db_session)],
) -> APIResponse[dict[str, str]]:
    try:
        await CustomerOrderEngagementService(session).remove_favorite(
            user_id=principal.user_id, target_type=target_type, target_id=target_id
        )
    except CustomerExperienceError as exc:
        raise _handle_domain_error(exc) from exc
    return success_response(data={"status": "removed"}, request_id=get_request_id(request))


@router.get("/customer/reviews", response_model=APIResponse[list[dict[str, Any]]])
async def list_my_reviews(
    request: Request,
    principal: Annotated[AuthenticatedPrincipal, Depends(get_authenticated_principal)],
    session: Annotated[AsyncSession, Depends(get_db_session)],
) -> APIResponse[list[dict[str, Any]]]:
    rows = list(
        (
            await session.execute(
                select(Review)
                .where(Review.user_id == principal.user_id)
                .order_by(Review.created_at.desc())
            )
        )
        .scalars()
        .all()
    )
    return success_response(
        data=[
            {
                "id": str(r.id),
                "restaurant_id": str(r.restaurant_id),
                "rating": r.rating,
                "title": r.title,
                "comment": r.comment,
                "is_verified_purchase": r.is_verified_purchase,
                "moderation_status": r.moderation_status,
                "staff_reply": r.staff_reply,
                "created_at": r.created_at.isoformat(),
            }
            for r in rows
        ],
        request_id=get_request_id(request),
    )


@router.post(
    "/customer/reviews",
    status_code=status.HTTP_201_CREATED,
    response_model=APIResponse[dict[str, Any]],
)
async def submit_customer_review(
    payload: ReviewSubmitIn,
    request: Request,
    principal: Annotated[AuthenticatedPrincipal, Depends(get_authenticated_principal)],
    session: Annotated[AsyncSession, Depends(get_db_session)],
) -> APIResponse[dict[str, Any]]:
    try:
        r = await ReviewService(session).submit_review(
            user_id=principal.user_id,
            restaurant_id=payload.restaurant_id,
            rating=payload.rating,
            title=payload.title,
            comment=payload.comment,
            order_id=payload.order_id,
            product_id=payload.product_id,
        )
    except CustomerExperienceError as exc:
        raise _handle_domain_error(exc) from exc
    return success_response(
        data={
            "id": str(r.id),
            "rating": r.rating,
            "is_verified_purchase": r.is_verified_purchase,
            "moderation_status": r.moderation_status,
        },
        request_id=get_request_id(request),
    )


@router.get("/customer/loyalty", response_model=APIResponse[list[dict[str, Any]]])
async def get_customer_loyalty(
    request: Request,
    principal: Annotated[AuthenticatedPrincipal, Depends(get_authenticated_principal)],
    session: Annotated[AsyncSession, Depends(get_db_session)],
) -> APIResponse[list[dict[str, Any]]]:
    accounts = list(
        (
            await session.execute(
                select(LoyaltyAccount).where(LoyaltyAccount.user_id == principal.user_id)
            )
        )
        .scalars()
        .all()
    )
    results = []
    for acct in accounts:
        txs = list(
            (
                await session.execute(
                    select(LoyaltyTransaction)
                    .where(LoyaltyTransaction.account_id == acct.id)
                    .order_by(LoyaltyTransaction.created_at.desc())
                    .limit(20)
                )
            )
            .scalars()
            .all()
        )
        results.append(
            {
                "account_id": str(acct.id),
                "restaurant_id": str(acct.restaurant_id),
                "points_balance": acct.points_balance,
                "lifetime_points_earned": acct.lifetime_points_earned,
                "tier_name": acct.tier_name,
                "recent_transactions": [
                    {
                        "id": str(t.id),
                        "transaction_type": t.transaction_type,
                        "points_delta": t.points_delta,
                        "balance_after": t.balance_after,
                        "description": t.description,
                        "created_at": t.created_at.isoformat(),
                    }
                    for t in txs
                ],
            }
        )
    return success_response(data=results, request_id=get_request_id(request))


@router.post("/customer/promotions/validate", response_model=APIResponse[dict[str, Any]])
async def validate_promotion_code(
    payload: PromotionValidateIn,
    request: Request,
    principal: Annotated[AuthenticatedPrincipal, Depends(get_authenticated_principal)],
    session: Annotated[AsyncSession, Depends(get_db_session)],
) -> APIResponse[dict[str, Any]]:
    try:
        res = await PromotionService(session).validate_promotion(
            restaurant_id=payload.restaurant_id,
            code=payload.code,
            order_subtotal_minor=payload.order_subtotal_minor,
            order_channel=payload.order_channel,
            user_id=principal.user_id,
        )
    except CustomerExperienceError as exc:
        raise _handle_domain_error(exc) from exc
    return success_response(
        data={
            "promotion_id": str(res["promotion_id"]),
            "code": res["code"],
            "title": res["title"],
            "discount_type": res["discount_type"],
            "discount_minor": res["discount_minor"],
        },
        request_id=get_request_id(request),
    )


@router.get("/customer/support/tickets", response_model=APIResponse[list[dict[str, Any]]])
async def list_my_support_tickets(
    request: Request,
    principal: Annotated[AuthenticatedPrincipal, Depends(get_authenticated_principal)],
    session: Annotated[AsyncSession, Depends(get_db_session)],
) -> APIResponse[list[dict[str, Any]]]:
    tickets = list(
        (
            await session.execute(
                select(SupportTicket)
                .where(SupportTicket.user_id == principal.user_id)
                .order_by(SupportTicket.created_at.desc())
            )
        )
        .scalars()
        .all()
    )
    return success_response(
        data=[
            {
                "id": str(t.id),
                "ticket_number": t.ticket_number,
                "restaurant_id": str(t.restaurant_id),
                "category": t.category,
                "priority": t.priority,
                "status": t.status,
                "subject": t.subject,
                "created_at": t.created_at.isoformat(),
            }
            for t in tickets
        ],
        request_id=get_request_id(request),
    )


@router.post(
    "/customer/support/tickets",
    status_code=status.HTTP_201_CREATED,
    response_model=APIResponse[dict[str, Any]],
)
async def create_support_ticket(
    payload: SupportTicketCreateIn,
    request: Request,
    principal: Annotated[AuthenticatedPrincipal, Depends(get_authenticated_principal)],
    session: Annotated[AsyncSession, Depends(get_db_session)],
) -> APIResponse[dict[str, Any]]:
    try:
        t = await SupportService(session).create_ticket(
            user_id=principal.user_id,
            restaurant_id=payload.restaurant_id,
            subject=payload.subject,
            body=payload.body,
            category=payload.category,
            priority=payload.priority,
            order_id=payload.order_id,
        )
    except CustomerExperienceError as exc:
        raise _handle_domain_error(exc) from exc
    return success_response(
        data={"id": str(t.id), "ticket_number": t.ticket_number, "status": t.status},
        request_id=get_request_id(request),
    )


@router.get(
    "/customer/support/tickets/{ticket_id}/messages",
    response_model=APIResponse[list[dict[str, Any]]],
)
async def list_customer_ticket_messages(
    ticket_id: UUID,
    request: Request,
    principal: Annotated[AuthenticatedPrincipal, Depends(get_authenticated_principal)],
    session: Annotated[AsyncSession, Depends(get_db_session)],
) -> APIResponse[list[dict[str, Any]]]:
    ticket = await session.get(SupportTicket, ticket_id)
    if not ticket or ticket.user_id != principal.user_id:
        raise HTTPException(status_code=404, detail="Support ticket not found.")
    rows = list(
        (
            await session.execute(
                select(SupportTicketMessage)
                .where(
                    SupportTicketMessage.ticket_id == ticket_id,
                    SupportTicketMessage.is_internal_note.is_(False),
                )
                .order_by(SupportTicketMessage.created_at.asc())
            )
        )
        .scalars()
        .all()
    )
    return success_response(
        data=[
            {
                "id": str(m.id),
                "sender_role": m.sender_role,
                "body": m.body,
                "is_internal_note": m.is_internal_note,
                "created_at": m.created_at.isoformat(),
            }
            for m in rows
        ],
        request_id=get_request_id(request),
    )


@router.post(
    "/customer/support/tickets/{ticket_id}/messages",
    status_code=status.HTTP_201_CREATED,
    response_model=APIResponse[dict[str, Any]],
)
async def post_customer_ticket_message(
    ticket_id: UUID,
    payload: SupportMessageIn,
    request: Request,
    principal: Annotated[AuthenticatedPrincipal, Depends(get_authenticated_principal)],
    session: Annotated[AsyncSession, Depends(get_db_session)],
) -> APIResponse[dict[str, Any]]:
    ticket = await session.get(SupportTicket, ticket_id)
    if not ticket or ticket.user_id != principal.user_id:
        raise HTTPException(status_code=404, detail="Support ticket not found.")
    msg = await SupportService(session).add_message(
        ticket_id=ticket_id,
        sender_user_id=principal.user_id,
        sender_role="CUSTOMER",
        body=payload.body,
        is_internal_note=False,
    )
    return success_response(
        data={
            "id": str(msg.id),
            "sender_role": msg.sender_role,
            "body": msg.body,
            "is_internal_note": msg.is_internal_note,
            "created_at": msg.created_at.isoformat(),
        },
        request_id=get_request_id(request),
    )


# ---------------------------------------------------------------------------
# Public Restaurant Reviews & Promotions (/public/restaurants/{slug}/*)
# ---------------------------------------------------------------------------


@router.get("/public/restaurants/{slug}/reviews", response_model=APIResponse[dict[str, Any]])
async def get_public_restaurant_reviews(
    slug: str,
    request: Request,
    session: Annotated[AsyncSession, Depends(get_db_session)],
) -> APIResponse[dict[str, Any]]:
    rest = (
        await session.execute(select(Restaurant).where(Restaurant.slug == slug))
    ).scalar_one_or_none()
    if not rest:
        raise HTTPException(status_code=404, detail="Restaurant not found.")
    agg = (
        await session.execute(
            select(RatingAggregate).where(
                RatingAggregate.target_type == "RESTAURANT",
                RatingAggregate.target_id == rest.id,
            )
        )
    ).scalar_one_or_none()
    reviews = list(
        (
            await session.execute(
                select(Review)
                .where(Review.restaurant_id == rest.id, Review.moderation_status == "PUBLISHED")
                .order_by(Review.created_at.desc())
                .limit(30)
            )
        )
        .scalars()
        .all()
    )
    return success_response(
        data={
            "restaurant_id": str(rest.id),
            "summary": {
                "review_count": agg.review_count if agg else 0,
                "average_rating": str(agg.average_rating) if agg else "0.00",
            },
            "reviews": [
                {
                    "id": str(r.id),
                    "rating": r.rating,
                    "title": r.title,
                    "comment": r.comment,
                    "is_verified_purchase": r.is_verified_purchase,
                    "staff_reply": r.staff_reply,
                    "created_at": r.created_at.isoformat(),
                }
                for r in reviews
            ],
        },
        request_id=get_request_id(request),
    )


@router.get(
    "/public/restaurants/{slug}/promotions", response_model=APIResponse[list[dict[str, Any]]]
)
async def get_public_restaurant_promotions(
    slug: str,
    request: Request,
    session: Annotated[AsyncSession, Depends(get_db_session)],
) -> APIResponse[list[dict[str, Any]]]:
    rest = (
        await session.execute(select(Restaurant).where(Restaurant.slug == slug))
    ).scalar_one_or_none()
    if not rest:
        raise HTTPException(status_code=404, detail="Restaurant not found.")
    promos = list(
        (
            await session.execute(
                select(Promotion).where(
                    Promotion.restaurant_id == rest.id, Promotion.is_active.is_(True)
                )
            )
        )
        .scalars()
        .all()
    )
    return success_response(
        data=[
            {
                "id": str(p.id),
                "code": p.code,
                "title": p.title,
                "description": p.description,
                "discount_type": p.discount_type,
                "discount_value": p.discount_value,
                "min_order_minor": p.min_order_minor,
            }
            for p in promos
        ],
        request_id=get_request_id(request),
    )


class PublicPromotionValidateIn(BaseModel):
    code: str
    order_subtotal_minor: int = Field(ge=0)
    order_channel: str = "TAKEAWAY"


@router.post(
    "/public/restaurants/{slug}/promotions/validate",
    response_model=APIResponse[dict[str, Any]],
)
async def validate_public_promotion_code(
    slug: str,
    payload: PublicPromotionValidateIn,
    request: Request,
    session: Annotated[AsyncSession, Depends(get_db_session)],
) -> APIResponse[dict[str, Any]]:
    rest = (
        await session.execute(select(Restaurant).where(Restaurant.slug == slug))
    ).scalar_one_or_none()
    if not rest:
        raise HTTPException(status_code=404, detail="Restaurant not found.")
    try:
        res = await PromotionService(session).validate_promotion(
            restaurant_id=rest.id,
            code=payload.code,
            order_subtotal_minor=payload.order_subtotal_minor,
            order_channel=payload.order_channel,
            user_id=None,
        )
    except CustomerExperienceError as exc:
        raise _handle_domain_error(exc) from exc
    return success_response(
        data={
            "promotion_id": str(res["promotion_id"]),
            "code": res["code"],
            "title": res["title"],
            "discount_type": res["discount_type"],
            "discount_minor": res["discount_minor"],
        },
        request_id=get_request_id(request),
    )


# ---------------------------------------------------------------------------
# Merchant Engagement Management (/engagement/*)
# ---------------------------------------------------------------------------


@router.get(
    "/engagement/restaurants/{restaurant_id}/customers",
    response_model=APIResponse[list[dict[str, Any]]],
)
async def list_merchant_customers(
    restaurant_id: UUID,
    request: Request,
    tenant: Annotated[TenantContext, Depends(get_tenant_context_from_request)],
    session: Annotated[AsyncSession, Depends(get_db_session)],
) -> APIResponse[list[dict[str, Any]]]:
    _require_permission(tenant, Permission.CUSTOMERS_READ)
    rows = (
        await session.execute(
            select(
                Order.customer_id,
                func.count(Order.id).label("order_count"),
                func.coalesce(func.sum(Order.grand_total_minor), 0).label("total_spend_minor"),
                func.max(Order.submitted_at).label("last_order_at"),
            )
            .where(
                Order.organization_id == tenant.organization_id,
                Order.restaurant_id == restaurant_id,
                Order.customer_id.is_not(None),
            )
            .group_by(Order.customer_id)
            .limit(100)
        )
    ).all()
    result = []
    for row in rows:
        user = await session.get(User, row.customer_id)
        acct = (
            await session.execute(
                select(LoyaltyAccount).where(
                    LoyaltyAccount.restaurant_id == restaurant_id,
                    LoyaltyAccount.user_id == row.customer_id,
                )
            )
        ).scalar_one_or_none()
        result.append(
            {
                "user_id": str(row.customer_id),
                "display_name": user.display_name if user else "Customer",
                "email": user.email if user else None,
                "order_count": int(row.order_count),
                "total_spend_minor": int(row.total_spend_minor or 0),
                "last_order_at": row.last_order_at.isoformat() if row.last_order_at else None,
                "loyalty_points": acct.points_balance if acct else 0,
                "loyalty_tier": acct.tier_name if acct else "BRONZE",
            }
        )
    return success_response(data=result, request_id=get_request_id(request))


@router.get(
    "/engagement/restaurants/{restaurant_id}/reviews",
    response_model=APIResponse[list[dict[str, Any]]],
)
async def list_merchant_reviews(
    restaurant_id: UUID,
    request: Request,
    tenant: Annotated[TenantContext, Depends(get_tenant_context_from_request)],
    session: Annotated[AsyncSession, Depends(get_db_session)],
) -> APIResponse[list[dict[str, Any]]]:
    _require_permission(tenant, Permission.CUSTOMERS_READ)
    rows = list(
        (
            await session.execute(
                select(Review)
                .where(
                    Review.organization_id == tenant.organization_id,
                    Review.restaurant_id == restaurant_id,
                )
                .order_by(Review.created_at.desc())
            )
        )
        .scalars()
        .all()
    )
    return success_response(
        data=[
            {
                "id": str(r.id),
                "user_id": str(r.user_id),
                "rating": r.rating,
                "title": r.title,
                "comment": r.comment,
                "is_verified_purchase": r.is_verified_purchase,
                "moderation_status": r.moderation_status,
                "staff_reply": r.staff_reply,
                "created_at": r.created_at.isoformat(),
            }
            for r in rows
        ],
        request_id=get_request_id(request),
    )


@router.patch(
    "/engagement/reviews/{review_id}/moderate", response_model=APIResponse[dict[str, Any]]
)
async def moderate_merchant_review(
    review_id: UUID,
    payload: ReviewModerateIn,
    request: Request,
    tenant: Annotated[TenantContext, Depends(get_tenant_context_from_request)],
    session: Annotated[AsyncSession, Depends(get_db_session)],
) -> APIResponse[dict[str, Any]]:
    _require_permission(tenant, Permission.REVIEWS_MODERATE)
    try:
        r = await ReviewService(session).moderate_review(
            organization_id=tenant.organization_id,
            review_id=review_id,
            moderation_status=payload.moderation_status,
            staff_user_id=tenant.user_id,
        )
    except CustomerExperienceError as exc:
        raise _handle_domain_error(exc) from exc
    return success_response(
        data={"id": str(r.id), "moderation_status": r.moderation_status},
        request_id=get_request_id(request),
    )


@router.post("/engagement/reviews/{review_id}/reply", response_model=APIResponse[dict[str, Any]])
async def reply_merchant_review(
    review_id: UUID,
    payload: ReviewReplyIn,
    request: Request,
    tenant: Annotated[TenantContext, Depends(get_tenant_context_from_request)],
    session: Annotated[AsyncSession, Depends(get_db_session)],
) -> APIResponse[dict[str, Any]]:
    _require_permission(tenant, Permission.REVIEWS_MODERATE)
    try:
        r = await ReviewService(session).reply_to_review(
            organization_id=tenant.organization_id,
            review_id=review_id,
            reply=payload.reply,
            staff_user_id=tenant.user_id,
        )
    except CustomerExperienceError as exc:
        raise _handle_domain_error(exc) from exc
    return success_response(
        data={"id": str(r.id), "staff_reply": r.staff_reply},
        request_id=get_request_id(request),
    )


@router.get(
    "/engagement/restaurants/{restaurant_id}/loyalty/program",
    response_model=APIResponse[dict[str, Any]],
)
async def get_merchant_loyalty_program(
    restaurant_id: UUID,
    request: Request,
    tenant: Annotated[TenantContext, Depends(get_tenant_context_from_request)],
    session: Annotated[AsyncSession, Depends(get_db_session)],
) -> APIResponse[dict[str, Any]]:
    _require_permission(tenant, Permission.CUSTOMERS_READ)
    prog = await LoyaltyService(session).get_or_create_program(
        organization_id=tenant.organization_id, restaurant_id=restaurant_id
    )
    return success_response(
        data={
            "id": str(prog.id),
            "name": prog.name,
            "is_active": prog.is_active,
            "points_per_currency_unit": str(prog.points_per_currency_unit),
            "currency_unit_minor": prog.currency_unit_minor,
            "redemption_value_minor_per_point": prog.redemption_value_minor_per_point,
            "min_redeem_points": prog.min_redeem_points,
            "expiry_days": prog.expiry_days,
            "tiers_config": prog.tiers_config,
        },
        request_id=get_request_id(request),
    )


@router.put(
    "/engagement/restaurants/{restaurant_id}/loyalty/program",
    response_model=APIResponse[dict[str, Any]],
)
async def update_merchant_loyalty_program(
    restaurant_id: UUID,
    payload: LoyaltyProgramUpdateIn,
    request: Request,
    tenant: Annotated[TenantContext, Depends(get_tenant_context_from_request)],
    session: Annotated[AsyncSession, Depends(get_db_session)],
) -> APIResponse[dict[str, Any]]:
    _require_permission(tenant, Permission.LOYALTY_MANAGE)
    prog = await LoyaltyService(session).update_program(
        organization_id=tenant.organization_id,
        restaurant_id=restaurant_id,
        updates=payload.model_dump(exclude_none=True),
    )
    return success_response(
        data={"id": str(prog.id), "name": prog.name, "is_active": prog.is_active},
        request_id=get_request_id(request),
    )


@router.post(
    "/engagement/restaurants/{restaurant_id}/loyalty/adjust",
    response_model=APIResponse[dict[str, Any]],
)
async def adjust_customer_loyalty_points(
    restaurant_id: UUID,
    payload: LoyaltyAdjustIn,
    request: Request,
    tenant: Annotated[TenantContext, Depends(get_tenant_context_from_request)],
    session: Annotated[AsyncSession, Depends(get_db_session)],
) -> APIResponse[dict[str, Any]]:
    _require_permission(tenant, Permission.LOYALTY_MANAGE)
    try:
        tx = await LoyaltyService(session).record_points(
            organization_id=tenant.organization_id,
            restaurant_id=restaurant_id,
            user_id=payload.user_id,
            transaction_type="ADJUST",
            points_delta=payload.points_delta,
            description=payload.description,
            idempotency_key=payload.idempotency_key,
        )
    except CustomerExperienceError as exc:
        raise _handle_domain_error(exc) from exc
    return success_response(
        data={
            "id": str(tx.id),
            "points_delta": tx.points_delta,
            "balance_after": tx.balance_after,
        },
        request_id=get_request_id(request),
    )


@router.get(
    "/engagement/restaurants/{restaurant_id}/promotions",
    response_model=APIResponse[list[dict[str, Any]]],
)
async def list_merchant_promotions(
    restaurant_id: UUID,
    request: Request,
    tenant: Annotated[TenantContext, Depends(get_tenant_context_from_request)],
    session: Annotated[AsyncSession, Depends(get_db_session)],
) -> APIResponse[list[dict[str, Any]]]:
    _require_permission(tenant, Permission.CUSTOMERS_READ)
    rows = list(
        (
            await session.execute(
                select(Promotion)
                .where(
                    Promotion.organization_id == tenant.organization_id,
                    Promotion.restaurant_id == restaurant_id,
                )
                .order_by(Promotion.created_at.desc())
            )
        )
        .scalars()
        .all()
    )
    return success_response(
        data=[
            {
                "id": str(p.id),
                "code": p.code,
                "title": p.title,
                "discount_type": p.discount_type,
                "discount_value": p.discount_value,
                "min_order_minor": p.min_order_minor,
                "current_uses": p.current_uses,
                "max_total_uses": p.max_total_uses,
                "is_active": p.is_active,
            }
            for p in rows
        ],
        request_id=get_request_id(request),
    )


@router.post(
    "/engagement/restaurants/{restaurant_id}/promotions",
    status_code=status.HTTP_201_CREATED,
    response_model=APIResponse[dict[str, Any]],
)
async def create_merchant_promotion(
    restaurant_id: UUID,
    payload: PromotionCreateIn,
    request: Request,
    tenant: Annotated[TenantContext, Depends(get_tenant_context_from_request)],
    session: Annotated[AsyncSession, Depends(get_db_session)],
) -> APIResponse[dict[str, Any]]:
    _require_permission(tenant, Permission.PROMOTIONS_MANAGE)
    try:
        p = await PromotionService(session).create_promotion(
            organization_id=tenant.organization_id,
            restaurant_id=restaurant_id,
            data=payload.model_dump(),
        )
    except CustomerExperienceError as exc:
        raise _handle_domain_error(exc) from exc
    return success_response(
        data={"id": str(p.id), "code": p.code, "title": p.title, "is_active": p.is_active},
        request_id=get_request_id(request),
    )


@router.patch("/engagement/promotions/{promotion_id}", response_model=APIResponse[dict[str, Any]])
async def patch_merchant_promotion(
    promotion_id: UUID,
    payload: PromotionPatchIn,
    request: Request,
    tenant: Annotated[TenantContext, Depends(get_tenant_context_from_request)],
    session: Annotated[AsyncSession, Depends(get_db_session)],
) -> APIResponse[dict[str, Any]]:
    _require_permission(tenant, Permission.PROMOTIONS_MANAGE)
    promo = await session.get(Promotion, promotion_id)
    if not promo or promo.organization_id != tenant.organization_id:
        raise HTTPException(status_code=404, detail="Promotion not found.")
    for field, val in payload.model_dump(exclude_none=True).items():
        setattr(promo, field, val)
    await session.commit()
    return success_response(
        data={"id": str(promo.id), "is_active": promo.is_active},
        request_id=get_request_id(request),
    )


@router.get(
    "/engagement/restaurants/{restaurant_id}/support/tickets",
    response_model=APIResponse[list[dict[str, Any]]],
)
async def list_merchant_support_tickets(
    restaurant_id: UUID,
    request: Request,
    tenant: Annotated[TenantContext, Depends(get_tenant_context_from_request)],
    session: Annotated[AsyncSession, Depends(get_db_session)],
) -> APIResponse[list[dict[str, Any]]]:
    _require_permission(tenant, Permission.SUPPORT_MANAGE)
    rows = list(
        (
            await session.execute(
                select(SupportTicket)
                .where(
                    SupportTicket.organization_id == tenant.organization_id,
                    SupportTicket.restaurant_id == restaurant_id,
                )
                .order_by(SupportTicket.created_at.desc())
            )
        )
        .scalars()
        .all()
    )
    return success_response(
        data=[
            {
                "id": str(t.id),
                "ticket_number": t.ticket_number,
                "user_id": str(t.user_id),
                "category": t.category,
                "priority": t.priority,
                "status": t.status,
                "subject": t.subject,
                "created_at": t.created_at.isoformat(),
            }
            for t in rows
        ],
        request_id=get_request_id(request),
    )


@router.patch("/engagement/support/tickets/{ticket_id}", response_model=APIResponse[dict[str, Any]])
async def update_merchant_support_ticket(
    ticket_id: UUID,
    payload: SupportTicketPatchIn,
    request: Request,
    tenant: Annotated[TenantContext, Depends(get_tenant_context_from_request)],
    session: Annotated[AsyncSession, Depends(get_db_session)],
) -> APIResponse[dict[str, Any]]:
    _require_permission(tenant, Permission.SUPPORT_MANAGE)
    try:
        t = await SupportService(session).update_ticket_status(
            organization_id=tenant.organization_id,
            ticket_id=ticket_id,
            status=payload.status,
            priority=payload.priority,
            assigned_staff_user_id=payload.assigned_staff_user_id,
            actor_user_id=tenant.user_id,
        )
    except CustomerExperienceError as exc:
        raise _handle_domain_error(exc) from exc
    return success_response(
        data={"id": str(t.id), "status": t.status, "priority": t.priority},
        request_id=get_request_id(request),
    )


@router.get(
    "/engagement/support/tickets/{ticket_id}/messages",
    response_model=APIResponse[list[dict[str, Any]]],
)
async def list_merchant_ticket_messages(
    ticket_id: UUID,
    request: Request,
    tenant: Annotated[TenantContext, Depends(get_tenant_context_from_request)],
    session: Annotated[AsyncSession, Depends(get_db_session)],
) -> APIResponse[list[dict[str, Any]]]:
    _require_permission(tenant, Permission.SUPPORT_MANAGE)
    ticket = await session.get(SupportTicket, ticket_id)
    if not ticket or ticket.organization_id != tenant.organization_id:
        raise HTTPException(status_code=404, detail="Support ticket not found.")
    rows = list(
        (
            await session.execute(
                select(SupportTicketMessage)
                .where(SupportTicketMessage.ticket_id == ticket_id)
                .order_by(SupportTicketMessage.created_at.asc())
            )
        )
        .scalars()
        .all()
    )
    return success_response(
        data=[
            {
                "id": str(m.id),
                "sender_role": m.sender_role,
                "body": m.body,
                "is_internal_note": m.is_internal_note,
                "created_at": m.created_at.isoformat(),
            }
            for m in rows
        ],
        request_id=get_request_id(request),
    )


@router.post(
    "/engagement/support/tickets/{ticket_id}/messages",
    status_code=status.HTTP_201_CREATED,
    response_model=APIResponse[dict[str, Any]],
)
async def post_merchant_ticket_message(
    ticket_id: UUID,
    payload: SupportMessageIn,
    request: Request,
    tenant: Annotated[TenantContext, Depends(get_tenant_context_from_request)],
    session: Annotated[AsyncSession, Depends(get_db_session)],
) -> APIResponse[dict[str, Any]]:
    _require_permission(tenant, Permission.SUPPORT_MANAGE)
    ticket = await session.get(SupportTicket, ticket_id)
    if not ticket or ticket.organization_id != tenant.organization_id:
        raise HTTPException(status_code=404, detail="Support ticket not found.")
    msg = await SupportService(session).add_message(
        ticket_id=ticket_id,
        sender_user_id=tenant.user_id,
        sender_role="STAFF",
        body=payload.body,
        is_internal_note=payload.is_internal_note,
    )
    return success_response(
        data={
            "id": str(msg.id),
            "sender_role": msg.sender_role,
            "body": msg.body,
            "is_internal_note": msg.is_internal_note,
            "created_at": msg.created_at.isoformat(),
        },
        request_id=get_request_id(request),
    )


@router.get(
    "/engagement/restaurants/{restaurant_id}/analytics",
    response_model=APIResponse[dict[str, Any]],
)
async def get_merchant_engagement_analytics(
    restaurant_id: UUID,
    request: Request,
    tenant: Annotated[TenantContext, Depends(get_tenant_context_from_request)],
    session: Annotated[AsyncSession, Depends(get_db_session)],
) -> APIResponse[dict[str, Any]]:
    _require_permission(tenant, Permission.ANALYTICS_READ)
    unique_customers = (
        await session.execute(
            select(func.count(func.distinct(Order.customer_id))).where(
                Order.organization_id == tenant.organization_id,
                Order.restaurant_id == restaurant_id,
                Order.customer_id.is_not(None),
            )
        )
    ).scalar_one()
    agg = (
        await session.execute(
            select(RatingAggregate).where(
                RatingAggregate.organization_id == tenant.organization_id,
                RatingAggregate.target_type == "RESTAURANT",
                RatingAggregate.target_id == restaurant_id,
            )
        )
    ).scalar_one_or_none()
    loyalty_members = (
        await session.execute(
            select(func.count(LoyaltyAccount.id)).where(
                LoyaltyAccount.organization_id == tenant.organization_id,
                LoyaltyAccount.restaurant_id == restaurant_id,
            )
        )
    ).scalar_one()
    open_tickets = (
        await session.execute(
            select(func.count(SupportTicket.id)).where(
                SupportTicket.organization_id == tenant.organization_id,
                SupportTicket.restaurant_id == restaurant_id,
                SupportTicket.status.in_(["OPEN", "IN_PROGRESS", "WAITING_CUSTOMER"]),
            )
        )
    ).scalar_one()
    return success_response(
        data={
            "unique_customers": int(unique_customers or 0),
            "review_count": agg.review_count if agg else 0,
            "average_rating": str(agg.average_rating) if agg else "0.00",
            "loyalty_members": int(loyalty_members or 0),
            "open_support_tickets": int(open_tickets or 0),
        },
        request_id=get_request_id(request),
    )
