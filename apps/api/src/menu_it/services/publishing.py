"""Phase 06 Digital Menu & Publishing Engine service layer."""

from __future__ import annotations

import asyncio
from collections.abc import Callable
from datetime import UTC, date, datetime, timedelta
from typing import Any
from uuid import UUID

import dns.resolver
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from menu_it.core.config import settings
from menu_it.database.models.branch import Branch, BranchStatus
from menu_it.database.models.menu import Menu
from menu_it.database.models.publishing import (
    MenuAnalyticsDaily,
    RestaurantCustomDomain,
    RestaurantQRCode,
)
from menu_it.database.models.restaurant import Restaurant, RestaurantStatus
from menu_it.database.models.restaurant_configuration import (
    BranchConfiguration,
    BranchServiceConfiguration,
    BranchWeeklyHour,
    RestaurantPublication,
)
from menu_it.database.models.table_operations import DiningTable
from menu_it.domain.base.errors import BusinessRuleViolationError, EntityNotFoundError
from menu_it.domain.publishing.rules import (
    AnalyticsEventType,
    CustomDomainStatus,
    PublishingDomainError,
    QRTargetType,
    build_canonical_public_url,
    generate_qr_code_token,
    generate_qr_png,
    generate_qr_svg,
    generate_verification_token,
    normalize_domain,
    validate_table_number,
)
from menu_it.domain.restaurant_configuration import PublicationStatus
from menu_it.platform.cache.keys import public_key
from menu_it.platform.cache.service import CacheService
from menu_it.platform.files.urls import public_file_content_url
from menu_it.services.menu_management import MenuManagementService, MenuNotFoundError
from menu_it.services.restaurant_configuration import RestaurantConfigurationService


def _build_public_payment_options() -> dict[str, Any]:
    """Return non-secret payment capability flags for public storefront checkout."""
    online_enabled = (
        bool(settings.payments_enabled)
        and settings.payment_gateway_mode != "disabled"
        and (
            settings.payment_gateway_mode == "sandbox"
            or bool(settings.razorpay_key_id and settings.razorpay_key_secret)
        )
    )
    return {
        "cash_enabled": True,
        "online_payments_enabled": online_enabled,
        "payment_gateway_mode": settings.payment_gateway_mode,
        "online_provider": "razorpay" if online_enabled else None,
    }


async def invalidate_public_storefront_cache(
    cache: CacheService | None,
    public_slug: str | None,
) -> None:
    """Invalidate public storefront cache entries for a restaurant slug."""
    if cache is None or not public_slug:
        return
    clean_slug = public_slug.strip().lower()
    await cache.delete_pattern(f"menu-it:v1:public:storefront:{clean_slug}_*")
    await cache.delete(public_key("storefront", clean_slug))


async def invalidate_restaurant_storefront(
    session: AsyncSession,
    cache: CacheService | None,
    organization_id: UUID,
    restaurant_id: UUID,
) -> None:
    """Resolve effective public slug for a restaurant and clear storefront cache entries."""
    if cache is None:
        return
    slug = await PublishingService(session, cache=cache)._get_effective_public_slug(
        organization_id, restaurant_id
    )
    await invalidate_public_storefront_cache(cache, slug)


def _lookup_dns_txt_records(fqdn: str, timeout: float = 5.0) -> list[str]:
    """Perform a real DNS TXT lookup for domain ownership verification."""
    resolver = dns.resolver.Resolver()
    resolver.lifetime = timeout
    resolver.timeout = timeout
    try:
        answers = resolver.resolve(fqdn, "TXT")
    except (
        dns.resolver.NXDOMAIN,
        dns.resolver.NoAnswer,
        dns.resolver.NoNameservers,
        dns.resolver.Timeout,
        dns.exception.DNSException,
    ):
        return []
    records: list[str] = []
    for rdata in answers:
        chunks = [part.decode("utf-8", errors="ignore") for part in getattr(rdata, "strings", ())]
        records.append("".join(chunks) if chunks else str(rdata).strip('"'))
    return records


class PublishingService:
    """Orchestrates public storefront resolution, QR codes, custom domains, and analytics."""

    def __init__(self, session: AsyncSession, cache: CacheService | None = None) -> None:
        self.session = session
        self.cache = cache
        self.config_service = RestaurantConfigurationService(session, cache=cache)
        self.menu_service = MenuManagementService(session)

    async def _require_restaurant(self, organization_id: UUID, restaurant_id: UUID) -> Restaurant:
        _, rest = await self.config_service._require_restaurant(organization_id, restaurant_id)
        return rest

    async def _get_effective_public_slug(self, organization_id: UUID, restaurant_id: UUID) -> str:
        pub_res = await self.session.execute(
            select(RestaurantPublication).where(
                RestaurantPublication.organization_id == organization_id,
                RestaurantPublication.restaurant_id == restaurant_id,
            )
        )
        pub = pub_res.scalar_one_or_none()
        if pub is not None and pub.public_slug:
            return pub.public_slug
        rest = await self._require_restaurant(organization_id, restaurant_id)
        return rest.slug

    # ------------------------------------------------------------------
    # Unified Public Storefront Resolution (P06-01, P06-02, P06-11)
    # ------------------------------------------------------------------

    async def get_public_storefront(
        self,
        slug: str,
        *,
        branch_slug: str | None = None,
    ) -> dict[str, Any]:
        clean_slug = slug.strip().lower()
        clean_branch = branch_slug.strip().lower() if branch_slug else None
        cache_id = f"{clean_slug}_{clean_branch or 'default'}"
        cache_key = public_key("storefront", cache_id)

        if self.cache is not None:
            cached = await self.cache.get_json(cache_key)
            if isinstance(cached, dict):
                return {**cached, "payment_options": _build_public_payment_options()}

        pub_res = await self.session.execute(
            select(RestaurantPublication).where(
                RestaurantPublication.public_slug == clean_slug,
                RestaurantPublication.status == PublicationStatus.PUBLISHED.value,
            )
        )
        pub = pub_res.scalar_one_or_none()
        if pub is None or pub.published_snapshot is None:
            raise EntityNotFoundError(f"Public restaurant '{slug}' is not published.")

        rest_res = await self.session.execute(
            select(Restaurant).where(
                Restaurant.id == pub.restaurant_id,
                Restaurant.organization_id == pub.organization_id,
                Restaurant.status == RestaurantStatus.ACTIVE,
            )
        )
        rest = rest_res.scalar_one_or_none()
        if rest is None:
            raise EntityNotFoundError(f"Public restaurant '{slug}' is unavailable.")

        snapshot = dict(pub.published_snapshot)
        branding_snap = snapshot.get("branding")
        if isinstance(branding_snap, dict):
            snapshot["branding"] = {
                **branding_snap,
                "logo_url": branding_snap.get("logo_url")
                or public_file_content_url(branding_snap.get("logo_asset_id"), variant="display"),
                "cover_image_url": branding_snap.get("cover_image_url")
                or public_file_content_url(branding_snap.get("cover_asset_id"), variant="display"),
            }
        appearance = await self.config_service.get_menu_appearance(
            pub.organization_id, pub.restaurant_id
        )
        localization = await self.config_service.get_localization_config(
            pub.organization_id, pub.restaurant_id
        )

        # Active branches for branch selector & optional branch overrides
        branch_res = await self.session.execute(
            select(Branch)
            .where(
                Branch.organization_id == pub.organization_id,
                Branch.restaurant_id == pub.restaurant_id,
                Branch.status == BranchStatus.ACTIVE,
            )
            .order_by(Branch.name.asc())
        )
        branches = list(branch_res.scalars().all())
        branch_items = [
            {
                "id": str(b.id),
                "name": b.name,
                "slug": b.slug,
                "city": getattr(b, "city", None),
                "country": getattr(b, "country_code", None) or getattr(b, "country", None),
            }
            for b in branches
        ]

        base_enabled_services = list(snapshot.get("enabled_services") or [])
        active_branch_payload: dict[str, Any] | None = None
        selected_menu_ids: list[str] | None = None
        default_menu_id: str | None = None

        if clean_branch:
            matched_branch = next((b for b in branches if b.slug.lower() == clean_branch), None)
            if matched_branch is not None:
                bc_res = await self.session.execute(
                    select(BranchConfiguration).where(
                        BranchConfiguration.organization_id == pub.organization_id,
                        BranchConfiguration.branch_id == matched_branch.id,
                    )
                )
                bc = bc_res.scalar_one_or_none()
                bs_res = await self.session.execute(
                    select(BranchServiceConfiguration).where(
                        BranchServiceConfiguration.organization_id == pub.organization_id,
                        BranchServiceConfiguration.branch_id == matched_branch.id,
                    )
                )
                bs_rows = list(bs_res.scalars().all())
                branch_settings = dict((bc.settings if bc else None) or {})
                raw_menu_ids = branch_settings.get("menu_ids")
                if isinstance(raw_menu_ids, list):
                    selected_menu_ids = [str(mid) for mid in raw_menu_ids if mid]
                raw_default_menu_id = branch_settings.get("default_menu_id")
                if raw_default_menu_id:
                    default_menu_id = str(raw_default_menu_id)

                effective_branch_services = base_enabled_services
                if bc is not None and bc.service_override_enabled:
                    svc_set = set(base_enabled_services)
                    for row in bs_rows:
                        if row.enabled:
                            svc_set.add(row.service_type)
                        else:
                            svc_set.discard(row.service_type)
                    effective_branch_services = sorted(svc_set)

                branch_weekly_hours: dict[str, list[dict[str, Any]]] | None = None
                if bc is not None and bc.schedule_override_enabled:
                    b_hr_res = await self.session.execute(
                        select(BranchWeeklyHour)
                        .where(
                            BranchWeeklyHour.organization_id == pub.organization_id,
                            BranchWeeklyHour.branch_id == matched_branch.id,
                        )
                        .order_by(
                            BranchWeeklyHour.day_of_week.asc(), BranchWeeklyHour.opens_at.asc()
                        )
                    )
                    branch_weekly_hours = {}
                    for h_row in b_hr_res.scalars().all():
                        if not h_row.is_closed and h_row.opens_at and h_row.closes_at:
                            branch_weekly_hours.setdefault(str(h_row.day_of_week), []).append(
                                {
                                    "opens_at": h_row.opens_at.strftime("%H:%M"),
                                    "closes_at": h_row.closes_at.strftime("%H:%M"),
                                    "closes_next_day": h_row.closes_next_day,
                                }
                            )

                active_branch_payload = {
                    "id": str(matched_branch.id),
                    "name": matched_branch.name,
                    "slug": matched_branch.slug,
                    "display_name_override": bc.display_name_override if bc else None,
                    "public_phone_override": (
                        bc.public_phone_override
                        if bc and bc.public_phone_override
                        else matched_branch.phone
                    ),
                    "address_line_1": matched_branch.address_line_1,
                    "city": matched_branch.city,
                    "service_override_enabled": bc.service_override_enabled if bc else False,
                    "schedule_override_enabled": bc.schedule_override_enabled if bc else False,
                    "enabled_services": effective_branch_services,
                    "settings": branch_settings,
                    "weekly_hours": branch_weekly_hours,
                    "services": [
                        {"service_type": row.service_type, "enabled": row.enabled}
                        for row in bs_rows
                    ],
                }

        # Published Phase 05 menus
        try:
            menus = await self.menu_service.get_public_menus_by_restaurant_slug(rest.slug)
        except MenuNotFoundError:
            menus = []

        if active_branch_payload is not None:
            if selected_menu_ids is not None:
                allowed_ids = set(selected_menu_ids)
                menus = [
                    m
                    for m in menus
                    if str(m.get("menu_id") or (m.get("snapshot") or {}).get("id") or "")
                    in allowed_ids
                ]
            if default_menu_id and len(menus) > 1:
                primary = [
                    m
                    for m in menus
                    if str(m.get("menu_id") or (m.get("snapshot") or {}).get("id") or "")
                    == default_menu_id
                ]
                secondary = [
                    m
                    for m in menus
                    if str(m.get("menu_id") or (m.get("snapshot") or {}).get("id") or "")
                    != default_menu_id
                ]
                if primary:
                    menus = primary + secondary

        payload: dict[str, Any] = {
            **snapshot,
            "published_revision": pub.published_revision,
            "published_at": pub.published_at.isoformat() if pub.published_at else None,
            "appearance": appearance.model_dump(),
            "localization": localization.model_dump(),
            "branches": branch_items,
            "active_branch": active_branch_payload,
            "menus": menus,
        }
        if active_branch_payload is not None and active_branch_payload.get(
            "service_override_enabled"
        ):
            payload["enabled_services"] = active_branch_payload["enabled_services"]
        if (
            active_branch_payload is not None
            and active_branch_payload.get("schedule_override_enabled")
            and active_branch_payload.get("weekly_hours") is not None
        ):
            payload["weekly_hours"] = active_branch_payload["weekly_hours"]

        if self.cache is not None:
            await self.cache.set_json(cache_key, payload, ttl_seconds=300)
        return {**payload, "payment_options": _build_public_payment_options()}

    async def list_published_slugs(self) -> list[dict[str, Any]]:
        """Return all currently published restaurant slugs and directory metadata."""
        res = await self.session.execute(
            select(
                RestaurantPublication.public_slug,
                RestaurantPublication.published_at,
                RestaurantPublication.published_snapshot,
                Restaurant.name,
            )
            .join(
                Restaurant,
                Restaurant.id == RestaurantPublication.restaurant_id,
            )
            .where(
                RestaurantPublication.status == PublicationStatus.PUBLISHED.value,
                Restaurant.status == RestaurantStatus.ACTIVE,
            )
            .order_by(RestaurantPublication.public_slug.asc())
        )
        items: list[dict[str, Any]] = []
        for row in res.all():
            snapshot = row.published_snapshot if isinstance(row.published_snapshot, dict) else {}
            items.append(
                {
                    "public_slug": row.public_slug,
                    "published_at": row.published_at.isoformat() if row.published_at else None,
                    "display_name": snapshot.get("display_name") or row.name,
                    "short_description": snapshot.get("short_description")
                    or snapshot.get("description"),
                    "cuisine_type": snapshot.get("cuisine_type"),
                    "price_range": snapshot.get("price_range"),
                    "enabled_services": list(snapshot.get("enabled_services") or []),
                }
            )
        return items

    # ------------------------------------------------------------------
    # Publishing Control Center Overview (P06-05)
    # ------------------------------------------------------------------

    async def get_publishing_overview(
        self,
        organization_id: UUID,
        restaurant_id: UUID,
    ) -> dict[str, Any]:
        rest = await self._require_restaurant(organization_id, restaurant_id)
        effective = await self.config_service.resolve_effective_configuration(
            organization_id=organization_id,
            restaurant_id=restaurant_id,
        )
        pub_res = await self.session.execute(
            select(RestaurantPublication).where(
                RestaurantPublication.organization_id == organization_id,
                RestaurantPublication.restaurant_id == restaurant_id,
            )
        )
        pub = pub_res.scalar_one_or_none()
        public_slug = pub.public_slug if pub and pub.public_slug else rest.slug

        menu_total_res = await self.session.execute(
            select(func.count(Menu.id)).where(
                Menu.organization_id == organization_id,
                Menu.restaurant_id == restaurant_id,
            )
        )
        menu_pub_res = await self.session.execute(
            select(func.count(Menu.id)).where(
                Menu.organization_id == organization_id,
                Menu.restaurant_id == restaurant_id,
                Menu.published_version_id.is_not(None),
            )
        )
        qr_count_res = await self.session.execute(
            select(func.count(RestaurantQRCode.id)).where(
                RestaurantQRCode.organization_id == organization_id,
                RestaurantQRCode.restaurant_id == restaurant_id,
                RestaurantQRCode.is_active.is_(True),
            )
        )
        domain_count_res = await self.session.execute(
            select(func.count(RestaurantCustomDomain.id)).where(
                RestaurantCustomDomain.organization_id == organization_id,
                RestaurantCustomDomain.restaurant_id == restaurant_id,
                RestaurantCustomDomain.status == CustomDomainStatus.ACTIVE.value,
            )
        )

        total_menus = int(menu_total_res.scalar_one() or 0)
        published_menus = int(menu_pub_res.scalar_one() or 0)
        is_profile_published = pub is not None and pub.status == PublicationStatus.PUBLISHED.value

        checks = [
            {
                "key": "restaurant_active",
                "label": "Restaurant is active",
                "passed": rest.status == RestaurantStatus.ACTIVE,
            },
            {
                "key": "display_name",
                "label": "Display name configured",
                "passed": bool(effective.display_name),
            },
            {
                "key": "enabled_services",
                "label": "At least one service enabled",
                "passed": bool(effective.enabled_services),
            },
            {
                "key": "profile_published",
                "label": "Restaurant profile & branding published",
                "passed": is_profile_published,
            },
            {
                "key": "menus_published",
                "label": "At least one menu published",
                "passed": published_menus > 0,
            },
        ]

        base = settings.public_web_base_url.rstrip("/")
        return {
            "restaurant_id": str(restaurant_id),
            "public_slug": public_slug,
            "public_url": f"{base}/restaurants/{public_slug}",
            "short_url": f"{base}/r/{public_slug}",
            "publication_status": pub.status if pub else PublicationStatus.DRAFT.value,
            "published_revision": pub.published_revision if pub else None,
            "published_at": pub.published_at.isoformat() if pub and pub.published_at else None,
            "total_menus": total_menus,
            "published_menus": published_menus,
            "active_qr_codes": int(qr_count_res.scalar_one() or 0),
            "active_custom_domains": int(domain_count_res.scalar_one() or 0),
            "readiness_checks": checks,
        }

    # ------------------------------------------------------------------
    # QR Code Management (P06-04)
    # ------------------------------------------------------------------

    async def list_qr_codes(
        self,
        organization_id: UUID,
        restaurant_id: UUID,
    ) -> list[RestaurantQRCode]:
        await self._require_restaurant(organization_id, restaurant_id)
        res = await self.session.execute(
            select(RestaurantQRCode)
            .where(
                RestaurantQRCode.organization_id == organization_id,
                RestaurantQRCode.restaurant_id == restaurant_id,
            )
            .order_by(RestaurantQRCode.created_at.desc())
        )
        return list(res.scalars().all())

    async def create_qr_code(
        self,
        *,
        organization_id: UUID,
        restaurant_id: UUID,
        actor_user_id: UUID,
        label: str,
        target_type: str = QRTargetType.RESTAURANT.value,
        branch_id: UUID | None = None,
        table_number: str | None = None,
    ) -> RestaurantQRCode:
        clean_label = label.strip()
        if not clean_label:
            raise BusinessRuleViolationError("QR code label is required.")
        if target_type not in {t.value for t in QRTargetType}:
            raise BusinessRuleViolationError(f"Unsupported QR target_type '{target_type}'.")

        public_slug = await self._get_effective_public_slug(organization_id, restaurant_id)
        branch_slug: str | None = None
        if branch_id is not None:
            b_res = await self.session.execute(
                select(Branch).where(
                    Branch.id == branch_id,
                    Branch.organization_id == organization_id,
                    Branch.restaurant_id == restaurant_id,
                )
            )
            branch = b_res.scalar_one_or_none()
            if branch is None:
                raise EntityNotFoundError("Branch not found for this restaurant.")
            branch_slug = branch.slug
        elif target_type in {QRTargetType.BRANCH.value, QRTargetType.TABLE.value}:
            # Allow table QR without branch_id, but branch target requires branch_id
            if target_type == QRTargetType.BRANCH.value:
                raise BusinessRuleViolationError("branch_id is required for branch QR codes.")

        try:
            clean_table = validate_table_number(table_number)
        except PublishingDomainError as exc:
            raise BusinessRuleViolationError(str(exc)) from exc

        if target_type == QRTargetType.TABLE.value and not clean_table:
            raise BusinessRuleViolationError("table_number is required for table QR codes.")

        code = generate_qr_code_token()
        target_url = build_canonical_public_url(
            settings.public_web_base_url,
            public_slug,
            branch_slug=branch_slug,
            table_number=clean_table,
            qr_code=code,
        )

        qr = RestaurantQRCode(
            organization_id=organization_id,
            restaurant_id=restaurant_id,
            branch_id=branch_id,
            code=code,
            label=clean_label,
            target_type=target_type,
            table_number=clean_table,
            target_url=target_url,
            is_active=True,
            created_by=actor_user_id,
        )
        self.session.add(qr)
        await self.session.flush()
        return qr

    async def bulk_create_qr_codes(
        self,
        *,
        organization_id: UUID,
        restaurant_id: UUID,
        actor_user_id: UUID,
        mode: str = "range",
        branch_id: UUID | None = None,
        prefix: str = "T-",
        start_number: int = 1,
        end_number: int = 10,
        pad_width: int = 2,
    ) -> dict[str, Any]:
        """Idempotently bulk-generate table QR codes from a numeric range or active floor tables."""
        await self._require_restaurant(organization_id, restaurant_id)
        if mode not in {"range", "floor_tables"}:
            raise BusinessRuleViolationError(f"Unsupported bulk QR mode '{mode}'.")

        public_slug = await self._get_effective_public_slug(organization_id, restaurant_id)
        branches_res = await self.session.execute(
            select(Branch).where(
                Branch.organization_id == organization_id,
                Branch.restaurant_id == restaurant_id,
            )
        )
        branch_map: dict[UUID, Branch] = {b.id: b for b in branches_res.scalars().all()}
        if branch_id is not None and branch_id not in branch_map:
            raise EntityNotFoundError("Branch not found for this restaurant.")

        existing_res = await self.session.execute(
            select(RestaurantQRCode).where(
                RestaurantQRCode.organization_id == organization_id,
                RestaurantQRCode.restaurant_id == restaurant_id,
                RestaurantQRCode.target_type == QRTargetType.TABLE.value,
                RestaurantQRCode.is_active.is_(True),
            )
        )
        existing_keys: set[tuple[UUID | None, str]] = {
            (row.branch_id, row.table_number.strip().upper())
            for row in existing_res.scalars().all()
            if row.table_number
        }

        candidates: list[tuple[UUID | None, str, str]] = []
        if mode == "range":
            if start_number < 1 or end_number < start_number or end_number > 999:
                raise BusinessRuleViolationError(
                    "Table number range must satisfy 1 <= start_number <= end_number <= 999."
                )
            if (end_number - start_number + 1) > 50:
                raise BusinessRuleViolationError("Bulk range is limited to 50 QR codes at a time.")
            clean_prefix = (prefix or "T-").strip()[:12]
            width = max(1, min(int(pad_width), 4))
            for num in range(start_number, end_number + 1):
                raw_table = f"{clean_prefix}{str(num).zfill(width)}"
                candidates.append((branch_id, raw_table, f"Table {raw_table}"))
        else:
            stmt = (
                select(DiningTable)
                .where(
                    DiningTable.organization_id == organization_id,
                    DiningTable.restaurant_id == restaurant_id,
                    DiningTable.is_active.is_(True),
                )
                .order_by(DiningTable.branch_id.asc(), DiningTable.table_code.asc())
            )
            if branch_id is not None:
                stmt = stmt.where(DiningTable.branch_id == branch_id)
            tables = list((await self.session.execute(stmt)).scalars().all())[:100]
            for tbl in tables:
                display = (tbl.display_name or "").strip()
                if display and display.lower() != tbl.table_code.strip().lower():
                    label = f"{display} ({tbl.table_code.strip()})"[:120]
                else:
                    label = f"Table {tbl.table_code.strip()}"[:120]
                candidates.append((tbl.branch_id, tbl.table_code.strip(), label))

        created: list[RestaurantQRCode] = []
        skipped: list[str] = []
        for target_branch_id, raw_table, label in candidates:
            try:
                clean_table = validate_table_number(raw_table)
            except PublishingDomainError as exc:
                raise BusinessRuleViolationError(str(exc)) from exc
            if not clean_table:
                continue
            dedupe_key = (target_branch_id, clean_table.upper())
            if dedupe_key in existing_keys:
                skipped.append(clean_table)
                continue
            existing_keys.add(dedupe_key)
            branch_slug = (
                branch_map[target_branch_id].slug
                if target_branch_id is not None and target_branch_id in branch_map
                else None
            )
            code = generate_qr_code_token()
            target_url = build_canonical_public_url(
                settings.public_web_base_url,
                public_slug,
                branch_slug=branch_slug,
                table_number=clean_table,
                qr_code=code,
            )
            qr = RestaurantQRCode(
                organization_id=organization_id,
                restaurant_id=restaurant_id,
                branch_id=target_branch_id,
                code=code,
                label=label,
                target_type=QRTargetType.TABLE.value,
                table_number=clean_table,
                target_url=target_url,
                is_active=True,
                created_by=actor_user_id,
            )
            self.session.add(qr)
            created.append(qr)

        if created:
            await self.session.flush()
        return {"created": created, "skipped": skipped}

    async def _get_qr_record(
        self,
        organization_id: UUID,
        restaurant_id: UUID,
        qr_id: UUID,
    ) -> RestaurantQRCode:
        res = await self.session.execute(
            select(RestaurantQRCode).where(
                RestaurantQRCode.id == qr_id,
                RestaurantQRCode.organization_id == organization_id,
                RestaurantQRCode.restaurant_id == restaurant_id,
            )
        )
        qr = res.scalar_one_or_none()
        if qr is None:
            raise EntityNotFoundError("QR code not found.")
        return qr

    async def get_qr_svg(
        self,
        organization_id: UUID,
        restaurant_id: UUID,
        qr_id: UUID,
        *,
        box_size: int = 10,
    ) -> str:
        qr = await self._get_qr_record(organization_id, restaurant_id, qr_id)
        return generate_qr_svg(qr.target_url, box_size=box_size)

    async def get_qr_png(
        self,
        organization_id: UUID,
        restaurant_id: UUID,
        qr_id: UUID,
        *,
        box_size: int = 10,
    ) -> bytes:
        qr = await self._get_qr_record(organization_id, restaurant_id, qr_id)
        return generate_qr_png(qr.target_url, box_size=box_size)

    async def set_qr_active(
        self,
        organization_id: UUID,
        restaurant_id: UUID,
        qr_id: UUID,
        is_active: bool,
    ) -> RestaurantQRCode:
        res = await self.session.execute(
            select(RestaurantQRCode).where(
                RestaurantQRCode.id == qr_id,
                RestaurantQRCode.organization_id == organization_id,
                RestaurantQRCode.restaurant_id == restaurant_id,
            )
        )
        qr = res.scalar_one_or_none()
        if qr is None:
            raise EntityNotFoundError("QR code not found.")
        qr.is_active = is_active
        await self.session.flush()
        return qr

    async def delete_qr_code(
        self,
        organization_id: UUID,
        restaurant_id: UUID,
        qr_id: UUID,
    ) -> None:
        res = await self.session.execute(
            select(RestaurantQRCode).where(
                RestaurantQRCode.id == qr_id,
                RestaurantQRCode.organization_id == organization_id,
                RestaurantQRCode.restaurant_id == restaurant_id,
            )
        )
        qr = res.scalar_one_or_none()
        if qr is None:
            raise EntityNotFoundError("QR code not found.")
        await self.session.delete(qr)
        await self.session.flush()

    async def resolve_public_qr(self, code: str) -> dict[str, Any]:
        """Resolve an active QR code token, increment scan count, and record daily metric."""
        res = await self.session.execute(
            select(RestaurantQRCode).where(
                RestaurantQRCode.code == code.strip().lower(),
                RestaurantQRCode.is_active.is_(True),
            )
        )
        qr = res.scalar_one_or_none()
        if qr is None:
            raise EntityNotFoundError("QR code not found or inactive.")
        qr.scan_count += 1
        await self._increment_analytics(
            organization_id=qr.organization_id,
            restaurant_id=qr.restaurant_id,
            event_type=AnalyticsEventType.QR_SCAN.value,
            branch_id=qr.branch_id,
            scope_key=f"qr:{qr.code}",
        )
        public_slug = await self._get_effective_public_slug(qr.organization_id, qr.restaurant_id)
        await self.session.flush()
        return {
            "code": qr.code,
            "public_slug": public_slug,
            "target_type": qr.target_type,
            "table_number": qr.table_number,
            "target_url": qr.target_url,
        }

    # ------------------------------------------------------------------
    # Custom Domain Management (P06-06)
    # ------------------------------------------------------------------

    async def list_custom_domains(
        self,
        organization_id: UUID,
        restaurant_id: UUID,
    ) -> list[RestaurantCustomDomain]:
        await self._require_restaurant(organization_id, restaurant_id)
        res = await self.session.execute(
            select(RestaurantCustomDomain)
            .where(
                RestaurantCustomDomain.organization_id == organization_id,
                RestaurantCustomDomain.restaurant_id == restaurant_id,
            )
            .order_by(RestaurantCustomDomain.created_at.desc())
        )
        return list(res.scalars().all())

    async def register_custom_domain(
        self,
        *,
        organization_id: UUID,
        restaurant_id: UUID,
        domain: str,
        is_primary: bool = False,
    ) -> RestaurantCustomDomain:
        await self._require_restaurant(organization_id, restaurant_id)
        try:
            clean_domain = normalize_domain(domain)
        except PublishingDomainError as exc:
            raise BusinessRuleViolationError(str(exc)) from exc

        existing_res = await self.session.execute(
            select(RestaurantCustomDomain).where(RestaurantCustomDomain.domain == clean_domain)
        )
        if existing_res.scalar_one_or_none() is not None:
            raise BusinessRuleViolationError(f"Domain '{clean_domain}' is already registered.")

        record = RestaurantCustomDomain(
            organization_id=organization_id,
            restaurant_id=restaurant_id,
            domain=clean_domain,
            verification_token=generate_verification_token(),
            status=CustomDomainStatus.PENDING_VERIFICATION.value,
            is_primary=is_primary,
        )
        self.session.add(record)
        await self.session.flush()
        return record

    async def verify_custom_domain(
        self,
        *,
        organization_id: UUID,
        restaurant_id: UUID,
        domain_id: UUID,
        txt_records: list[str] | None = None,
        dns_resolver: Callable[[str], list[str]] | None = None,
    ) -> RestaurantCustomDomain:
        res = await self.session.execute(
            select(RestaurantCustomDomain).where(
                RestaurantCustomDomain.id == domain_id,
                RestaurantCustomDomain.organization_id == organization_id,
                RestaurantCustomDomain.restaurant_id == restaurant_id,
            )
        )
        record = res.scalar_one_or_none()
        if record is None:
            raise EntityNotFoundError("Custom domain not found.")

        now = datetime.now(UTC)
        record.last_checked_at = now
        if txt_records is not None:
            resolved_records = txt_records
        elif dns_resolver is not None:
            resolved_records = dns_resolver(f"_menu-it-verify.{record.domain}")
        else:
            resolved_records = await asyncio.to_thread(
                _lookup_dns_txt_records,
                f"_menu-it-verify.{record.domain}",
                settings.dns_verification_timeout_seconds,
            )
        matched = any(record.verification_token in item for item in resolved_records)

        if matched:
            record.status = CustomDomainStatus.ACTIVE.value
            record.verified_at = now
            record.failure_reason = None
            if self.cache is not None:
                slug = await self._get_effective_public_slug(organization_id, restaurant_id)
                await self.cache.set_json(
                    public_key("domain", record.domain),
                    {"domain": record.domain, "public_slug": slug},
                    ttl_seconds=600,
                )
        else:
            record.status = CustomDomainStatus.FAILED.value
            record.failure_reason = (
                f"TXT record '_menu-it-verify.{record.domain}' did not contain "
                f"expected token '{record.verification_token}'."
            )
        await self.session.flush()
        return record

    async def delete_custom_domain(
        self,
        organization_id: UUID,
        restaurant_id: UUID,
        domain_id: UUID,
    ) -> None:
        res = await self.session.execute(
            select(RestaurantCustomDomain).where(
                RestaurantCustomDomain.id == domain_id,
                RestaurantCustomDomain.organization_id == organization_id,
                RestaurantCustomDomain.restaurant_id == restaurant_id,
            )
        )
        record = res.scalar_one_or_none()
        if record is None:
            raise EntityNotFoundError("Custom domain not found.")
        if self.cache is not None:
            await self.cache.delete(public_key("domain", record.domain))
        await self.session.delete(record)
        await self.session.flush()

    async def resolve_public_domain(self, domain: str) -> dict[str, Any]:
        clean_domain = domain.strip().lower().split(":", 1)[0].rstrip(".")
        cache_key = public_key("domain", clean_domain)
        if self.cache is not None:
            cached = await self.cache.get_json(cache_key)
            if isinstance(cached, dict):
                return {**cached, "payment_options": _build_public_payment_options()}

        res = await self.session.execute(
            select(RestaurantCustomDomain).where(
                RestaurantCustomDomain.domain == clean_domain,
                RestaurantCustomDomain.status == CustomDomainStatus.ACTIVE.value,
            )
        )
        record = res.scalar_one_or_none()
        if record is None:
            raise EntityNotFoundError(f"Custom domain '{domain}' is not active.")
        slug = await self._get_effective_public_slug(record.organization_id, record.restaurant_id)
        payload = {"domain": record.domain, "public_slug": slug}
        if self.cache is not None:
            await self.cache.set_json(cache_key, payload, ttl_seconds=600)
        return payload

    # ------------------------------------------------------------------
    # Privacy-Safe Engagement Analytics (P06-10)
    # ------------------------------------------------------------------

    async def _increment_analytics(
        self,
        *,
        organization_id: UUID,
        restaurant_id: UUID,
        event_type: str,
        branch_id: UUID | None = None,
        menu_id: UUID | None = None,
        scope_key: str = "default",
        label_key: str | None = None,
    ) -> None:
        today = datetime.now(UTC).date()
        res = await self.session.execute(
            select(MenuAnalyticsDaily).where(
                MenuAnalyticsDaily.restaurant_id == restaurant_id,
                MenuAnalyticsDaily.metric_date == today,
                MenuAnalyticsDaily.event_type == event_type,
                MenuAnalyticsDaily.scope_key == scope_key,
            )
        )
        row = res.scalar_one_or_none()
        if row is None:
            meta: dict[str, Any] = {}
            if label_key:
                meta[label_key] = 1
            row = MenuAnalyticsDaily(
                organization_id=organization_id,
                restaurant_id=restaurant_id,
                branch_id=branch_id,
                menu_id=menu_id,
                metric_date=today,
                event_type=event_type,
                scope_key=scope_key,
                count=1,
                metadata_json=meta,
            )
            self.session.add(row)
        else:
            row.count += 1
            if label_key:
                meta = dict(row.metadata_json or {})
                meta[label_key] = int(meta.get(label_key, 0)) + 1
                row.metadata_json = meta

    async def record_public_event(
        self,
        *,
        restaurant_slug: str,
        event_type: str,
        branch_id: UUID | None = None,
        menu_id: UUID | None = None,
        label_key: str | None = None,
    ) -> None:
        if event_type not in {e.value for e in AnalyticsEventType}:
            raise BusinessRuleViolationError(f"Unsupported analytics event '{event_type}'.")
        pub_res = await self.session.execute(
            select(RestaurantPublication).where(
                RestaurantPublication.public_slug == restaurant_slug.strip().lower(),
                RestaurantPublication.status == PublicationStatus.PUBLISHED.value,
            )
        )
        pub = pub_res.scalar_one_or_none()
        if pub is None:
            raise EntityNotFoundError("Published restaurant not found.")

        scope = "default"
        if menu_id is not None:
            scope = f"menu:{menu_id}"
        elif branch_id is not None:
            scope = f"branch:{branch_id}"

        clean_label = label_key.strip()[:80] if label_key else None
        await self._increment_analytics(
            organization_id=pub.organization_id,
            restaurant_id=pub.restaurant_id,
            event_type=event_type,
            branch_id=branch_id,
            menu_id=menu_id,
            scope_key=scope,
            label_key=clean_label,
        )
        await self.session.flush()

    async def get_analytics_summary(
        self,
        organization_id: UUID,
        restaurant_id: UUID,
        *,
        days: int = 30,
    ) -> dict[str, Any]:
        await self._require_restaurant(organization_id, restaurant_id)
        since_date: date = datetime.now(UTC).date() - timedelta(days=max(1, min(days, 365)))
        res = await self.session.execute(
            select(MenuAnalyticsDaily)
            .where(
                MenuAnalyticsDaily.organization_id == organization_id,
                MenuAnalyticsDaily.restaurant_id == restaurant_id,
                MenuAnalyticsDaily.metric_date >= since_date,
            )
            .order_by(MenuAnalyticsDaily.metric_date.asc())
        )
        rows = list(res.scalars().all())
        totals: dict[str, int] = {e.value: 0 for e in AnalyticsEventType}
        daily_map: dict[str, dict[str, int]] = {}
        for row in rows:
            totals[row.event_type] = totals.get(row.event_type, 0) + row.count
            d_key = row.metric_date.isoformat()
            bucket = daily_map.setdefault(d_key, {})
            bucket[row.event_type] = bucket.get(row.event_type, 0) + row.count

        return {
            "days": days,
            "totals": totals,
            "daily": [{"date": d_key, **counts} for d_key, counts in sorted(daily_map.items())],
        }
