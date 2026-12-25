"""Phase 12 Business Intelligence, Platform Admin, Integrations, Webhooks, Exports & Audit."""

from __future__ import annotations

import asyncio
import base64
import csv
import hashlib
import hmac
import ipaddress
import json
import socket
import time
import uuid
from abc import ABC, abstractmethod
from collections import defaultdict
from datetime import UTC, date, datetime, timedelta
from io import BytesIO, StringIO
from typing import Any
from urllib.parse import urlparse

import httpx
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from menu_it.database.models.analytics_admin import (
    AuditEventChange,
    IntegrationProvider,
    IntegrationSyncJob,
    IntegrationSyncLog,
    PlatformIncident,
    ReportExportAudit,
    ReportExportJob,
    TenantIntegration,
    TenantUsageRecord,
    WebhookDelivery,
    WebhookEndpoint,
    WebhookEndpointEvent,
)
from menu_it.database.models.branch import Branch
from menu_it.database.models.ordering import Order, OrderItem
from menu_it.database.models.organization import Organization, OrganizationStatus
from menu_it.database.models.payments import (
    CashCollection,
    PaymentTransaction,
    Refund,
    Subscription,
    SubscriptionPlan,
)
from menu_it.database.models.security_audit import SecurityAuditEventModel
from menu_it.platform.security.secrets import decrypt_credentials, encrypt_credentials

_SENSITIVE_FIELDS = {"password", "secret", "token", "api_key", "signing_secret", "authorization"}


class AnalyticsAdminError(Exception):
    """Domain error for Phase 12 operations."""

    def __init__(self, message: str, *, code: str = "PHASE12_ERROR") -> None:
        super().__init__(message)
        self.message = message
        self.code = code


def validate_branch_scope(
    requested_branch_ids: set[uuid.UUID],
    permitted_branch_ids: set[uuid.UUID],
) -> None:
    """Reject any requested branch outside the authenticated tenant's permitted branches."""
    if requested_branch_ids - permitted_branch_ids:
        raise AnalyticsAdminError(
            "One or more requested branches are not accessible.",
            code="BRANCH_ACCESS_DENIED",
        )


def sanitize_csv_cell(value: Any) -> Any:
    """Neutralize spreadsheet formula injection for untrusted string cells."""
    if isinstance(value, str) and value and value[0] in ("=", "+", "-", "@", "\t", "\r"):
        return f"'{value}"
    return value


def validate_webhook_target_url(url: str) -> str:
    """Reject non-HTTPS, localhost, and private/link-local IP webhook targets (SSRF guard)."""
    parsed = urlparse(url.strip())
    if parsed.scheme != "https" or not parsed.hostname:
        raise AnalyticsAdminError(
            "Webhook target URL must use HTTPS with a valid hostname.",
            code="INVALID_WEBHOOK_URL",
        )
    host = parsed.hostname.lower()
    if host in {"localhost", "127.0.0.1", "::1"} or host.endswith(".local"):
        raise AnalyticsAdminError(
            "Private or loopback webhook destinations are prohibited.",
            code="SSRF_BLOCKED",
        )
    try:
        ip = ipaddress.ip_address(host)
        if (
            ip.is_private
            or ip.is_loopback
            or ip.is_link_local
            or ip.is_reserved
            or ip.is_unspecified
            or ip.is_multicast
        ):
            raise AnalyticsAdminError(
                "Private IP webhook destinations are prohibited.",
                code="SSRF_BLOCKED",
            )
    except ValueError:
        pass
    return url.strip()


def _resolve_and_check_public_host(url: str) -> str:
    """Validate URL syntax and verify all DNS-resolved IPs are globally routable."""
    validated = validate_webhook_target_url(url)
    parsed = urlparse(validated)
    host = parsed.hostname or ""
    port = parsed.port or 443
    try:
        infos = socket.getaddrinfo(host, port, type=socket.SOCK_STREAM)
    except socket.gaierror as exc:
        raise AnalyticsAdminError(
            "Webhook target hostname could not be resolved.",
            code="SSRF_DNS_FAILED",
        ) from exc
    if not infos:
        raise AnalyticsAdminError(
            "Webhook target hostname resolved to no addresses.",
            code="SSRF_DNS_FAILED",
        )
    for info in infos:
        ip_str = str(info[4][0]).split("%", 1)[0]
        ip = ipaddress.ip_address(ip_str)
        if not ip.is_global:
            raise AnalyticsAdminError(
                "Webhook target resolves to a non-public IP address.",
                code="SSRF_BLOCKED",
            )
    return validated


async def resolve_and_validate_webhook_target_url(url: str) -> str:
    """Async DNS-resolving SSRF guard executed immediately before outbound HTTP requests."""
    return await asyncio.to_thread(_resolve_and_check_public_host, url)


def create_webhook_signature(
    secret: bytes,
    raw_body: bytes,
    timestamp: int | None = None,
) -> tuple[int, str]:
    """Construct HMAC-SHA256 webhook signature header."""
    ts = timestamp if timestamp is not None else int(time.time())
    signed_payload = str(ts).encode("utf-8") + b"." + raw_body
    digest = hmac.new(secret, signed_payload, hashlib.sha256).hexdigest()
    return ts, f"v1={digest}"


def verify_webhook_signature(
    secret: bytes,
    raw_body: bytes,
    timestamp: int,
    received_signature: str,
    tolerance_seconds: int = 300,
    now_ts: int | None = None,
) -> bool:
    """Constant-time webhook signature verification with replay timestamp check."""
    current = now_ts if now_ts is not None else int(time.time())
    if abs(current - timestamp) > tolerance_seconds:
        return False
    _, expected = create_webhook_signature(secret, raw_body, timestamp=timestamp)
    return hmac.compare_digest(expected, received_signature)


class IntegrationAdapter(ABC):
    """Contract for allowlisted external provider adapters."""

    @abstractmethod
    async def connect(
        self, configuration: dict[str, Any], credentials: dict[str, str]
    ) -> dict[str, Any]: ...

    @abstractmethod
    async def test_connection(self) -> bool: ...

    @abstractmethod
    async def execute(
        self, operation: str, payload: dict[str, Any], idempotency_key: str
    ) -> dict[str, Any]: ...

    @abstractmethod
    async def disconnect(self) -> None: ...


class SandboxAccountingAdapter(IntegrationAdapter):
    """Built-in deterministic adapter for accounting/webhook sync validation."""

    def __init__(self, context: dict[str, Any] | None = None) -> None:
        self.context = context or {}

    async def connect(
        self, configuration: dict[str, Any], credentials: dict[str, str]
    ) -> dict[str, Any]:
        if not credentials.get("api_key"):
            raise AnalyticsAdminError("Missing api_key credential.", code="INVALID_CREDENTIALS")
        return {"status": "CONNECTED", "external_account_id": f"acct_{uuid.uuid4().hex[:8]}"}

    async def test_connection(self) -> bool:
        return True

    async def execute(
        self, operation: str, payload: dict[str, Any], idempotency_key: str
    ) -> dict[str, Any]:
        return {"operation": operation, "idempotency_key": idempotency_key, "status": "SYNCED"}

    async def disconnect(self) -> None:
        return None


class HttpWebhookIntegrationAdapter(IntegrationAdapter):
    """Real SSRF-checked HTTPS/HTTP webhook integration adapter backed by httpx."""

    def __init__(self, context: dict[str, Any] | None = None) -> None:
        self.context = context or {}

    async def connect(
        self, configuration: dict[str, Any], credentials: dict[str, str]
    ) -> dict[str, Any]:
        endpoint_url = str(configuration.get("endpoint_url") or "")
        if not endpoint_url:
            raise AnalyticsAdminError(
                "Missing endpoint_url in integration configuration.",
                code="INVALID_CONFIGURATION",
            )
        validated = validate_webhook_target_url(endpoint_url)
        return {
            "status": "CONNECTED",
            "external_account_id": urlparse(validated).hostname or validated[:64],
        }

    async def test_connection(self) -> bool:
        endpoint_url = str(self.context.get("endpoint_url") or "")
        if not endpoint_url:
            return False
        validated = await resolve_and_validate_webhook_target_url(endpoint_url)
        async with httpx.AsyncClient(timeout=8.0, follow_redirects=False) as client:
            resp = await client.head(validated)
            return resp.status_code < 500

    async def execute(
        self, operation: str, payload: dict[str, Any], idempotency_key: str
    ) -> dict[str, Any]:
        endpoint_url = str(self.context.get("endpoint_url") or "")
        if not endpoint_url:
            raise AnalyticsAdminError(
                "Integration endpoint_url not configured.", code="CONFIG_ERROR"
            )
        validated = await resolve_and_validate_webhook_target_url(endpoint_url)
        api_key = str(self.context.get("api_key") or "")
        headers = {
            "Content-Type": "application/json",
            "Idempotency-Key": idempotency_key,
        }
        if api_key:
            headers["Authorization"] = f"Bearer {api_key}"
        async with httpx.AsyncClient(timeout=15.0, follow_redirects=False) as client:
            resp = await client.post(
                validated,
                json={
                    "operation": operation,
                    "payload": payload,
                    "idempotency_key": idempotency_key,
                },
                headers=headers,
            )
            resp.raise_for_status()
            return {"operation": operation, "status": "SYNCED", "http_status": resp.status_code}

    async def disconnect(self) -> None:
        return None


class AdapterRegistry:
    """Allowlisted provider adapter registry (never imports arbitrary client paths)."""

    def __init__(self) -> None:
        self._adapters: dict[str, type[IntegrationAdapter]] = {}

    def register(self, key: str, factory: type[IntegrationAdapter]) -> None:
        if key in self._adapters:
            raise AnalyticsAdminError(
                f"Adapter already registered: {key}", code="DUPLICATE_ADAPTER"
            )
        self._adapters[key] = factory

    def create(self, key: str, context: dict[str, Any] | None = None) -> IntegrationAdapter:
        factory = self._adapters.get(key)
        if factory is None:
            raise AnalyticsAdminError(
                f"Unsupported integration provider adapter: {key}",
                code="UNSUPPORTED_ADAPTER",
            )
        try:
            return factory(context=context)  # type: ignore[call-arg]
        except TypeError:
            return factory()


DEFAULT_ADAPTER_REGISTRY = AdapterRegistry()
DEFAULT_ADAPTER_REGISTRY.register("http_webhook", HttpWebhookIntegrationAdapter)
DEFAULT_ADAPTER_REGISTRY.register("sandbox_accounting", SandboxAccountingAdapter)
DEFAULT_ADAPTER_REGISTRY.register("sandbox_crm", SandboxAccountingAdapter)
DEFAULT_ADAPTER_REGISTRY.register("sandbox_pos", SandboxAccountingAdapter)


class RestaurantAnalyticsService:
    """Reads authoritative Phase 03/08/09/10/11 records into multi-currency BI reports."""

    def __init__(self, session: AsyncSession) -> None:
        self.session = session

    async def _permitted_branches(self, organization_id: uuid.UUID) -> set[uuid.UUID]:
        rows = (
            await self.session.execute(
                select(Branch.id).where(Branch.organization_id == organization_id)
            )
        ).scalars()
        return set(rows.all())

    async def get_overview(
        self,
        *,
        organization_id: uuid.UUID,
        branch_ids: list[uuid.UUID] | None = None,
        start_date: date | None = None,
        end_date: date | None = None,
    ) -> dict[str, Any]:
        permitted = await self._permitted_branches(organization_id)
        if branch_ids:
            validate_branch_scope(set(branch_ids), permitted)

        stmt = select(Order).where(Order.organization_id == organization_id)
        if branch_ids:
            stmt = stmt.where(Order.branch_id.in_(branch_ids))
        if start_date:
            stmt = stmt.where(
                Order.submitted_at >= datetime.combine(start_date, datetime.min.time(), tzinfo=UTC)
            )
        if end_date:
            stmt = stmt.where(
                Order.submitted_at <= datetime.combine(end_date, datetime.max.time(), tzinfo=UTC)
            )
        orders = list((await self.session.execute(stmt)).scalars().all())

        by_currency: dict[str, dict[str, Any]] = defaultdict(
            lambda: {
                "order_count": 0,
                "completed_orders": 0,
                "cancelled_orders": 0,
                "gross_order_value_minor": 0,
                "discount_minor": 0,
                "tax_minor": 0,
                "refunded_minor": 0,
                "net_sales_minor": 0,
                "aov_minor": 0,
            }
        )
        unique_customers: set[uuid.UUID] = set()
        customer_order_counts: dict[uuid.UUID, int] = defaultdict(int)

        for o in orders:
            bucket = by_currency[o.currency_code]
            bucket["order_count"] += 1
            if o.order_status == "COMPLETED":
                bucket["completed_orders"] += 1
                bucket["gross_order_value_minor"] += o.grand_total_minor
                bucket["discount_minor"] += o.discount_minor
                bucket["tax_minor"] += o.tax_minor
            elif o.order_status == "CANCELLED":
                bucket["cancelled_orders"] += 1
            if o.customer_id:
                unique_customers.add(o.customer_id)
                if o.order_status == "COMPLETED":
                    customer_order_counts[o.customer_id] += 1

        refund_stmt = select(Refund).where(
            Refund.organization_id == organization_id,
            Refund.status.in_(["SUCCEEDED", "succeeded"]),
        )
        if branch_ids:
            refund_stmt = refund_stmt.where(Refund.branch_id.in_(branch_ids))
        if start_date:
            refund_stmt = refund_stmt.where(
                Refund.created_at >= datetime.combine(start_date, datetime.min.time(), tzinfo=UTC)
            )
        if end_date:
            refund_stmt = refund_stmt.where(
                Refund.created_at <= datetime.combine(end_date, datetime.max.time(), tzinfo=UTC)
            )
        refunds = list((await self.session.execute(refund_stmt)).scalars().all())
        for r in refunds:
            bucket = by_currency[r.currency_code]
            bucket["refunded_minor"] += r.amount_minor

        for bucket in by_currency.values():
            # grand_total_minor already has discounts subtracted (subtotal - discount + tax + fees).
            bucket["net_sales_minor"] = bucket["gross_order_value_minor"] - bucket["refunded_minor"]
            if bucket["completed_orders"] > 0:
                bucket["aov_minor"] = (
                    bucket["gross_order_value_minor"] // bucket["completed_orders"]
                )

        returning_customers = sum(1 for c in customer_order_counts.values() if c >= 2)
        return {
            "total_orders": len(orders),
            "unique_customers": len(unique_customers),
            "returning_customers": returning_customers,
            "currencies": dict(by_currency),
            "freshness_timestamp": datetime.now(UTC).isoformat(),
        }

    async def get_sales_breakdown(self, *, organization_id: uuid.UUID) -> dict[str, Any]:
        overview = await self.get_overview(organization_id=organization_id)
        txs = list(
            (
                await self.session.execute(
                    select(PaymentTransaction).where(
                        PaymentTransaction.organization_id == organization_id,
                        PaymentTransaction.status.in_(["succeeded", "SUCCEEDED"]),
                    )
                )
            )
            .scalars()
            .all()
        )
        cash_rows = list(
            (
                await self.session.execute(
                    select(CashCollection).where(
                        CashCollection.organization_id == organization_id,
                        CashCollection.status.in_(["CONFIRMED", "COLLECTED"]),
                    )
                )
            )
            .scalars()
            .all()
        )
        captured_by_currency: dict[str, int] = defaultdict(int)
        for tx in txs:
            captured_by_currency[tx.currency_code] += tx.amount_minor
        cash_by_currency: dict[str, int] = defaultdict(int)
        for c in cash_rows:
            cash_by_currency[c.currency_code] += c.amount_minor
        return {
            "sales_by_currency": overview["currencies"],
            "captured_payments_by_currency": dict(captured_by_currency),
            "cash_collections_by_currency": dict(cash_by_currency),
        }

    async def get_product_performance(self, *, organization_id: uuid.UUID) -> list[dict[str, Any]]:
        rows = (
            await self.session.execute(
                select(
                    OrderItem.source_product_id,
                    OrderItem.product_name,
                    func.sum(OrderItem.quantity).label("units_sold"),
                    func.sum(OrderItem.line_subtotal_minor).label("gross_minor"),
                    func.count(func.distinct(OrderItem.order_id)).label("order_count"),
                )
                .where(OrderItem.organization_id == organization_id)
                .group_by(OrderItem.source_product_id, OrderItem.product_name)
                .order_by(func.sum(OrderItem.line_subtotal_minor).desc())
                .limit(50)
            )
        ).all()
        return [
            {
                "product_id": str(r.source_product_id),
                "product_name": r.product_name,
                "units_sold": int(r.units_sold or 0),
                "gross_minor": int(r.gross_minor or 0),
                "order_count": int(r.order_count or 0),
            }
            for r in rows
        ]

    async def get_branch_comparison(
        self, *, organization_id: uuid.UUID, branch_ids: list[uuid.UUID] | None = None
    ) -> list[dict[str, Any]]:
        permitted = await self._permitted_branches(organization_id)
        if branch_ids:
            validate_branch_scope(set(branch_ids), permitted)
        target_ids = branch_ids or list(permitted)
        branches = list(
            (
                await self.session.execute(
                    select(Branch).where(
                        Branch.organization_id == organization_id,
                        Branch.id.in_(target_ids) if target_ids else True,
                    )
                )
            )
            .scalars()
            .all()
        )
        result = []
        for b in branches:
            orders = list(
                (
                    await self.session.execute(
                        select(Order).where(
                            Order.organization_id == organization_id,
                            Order.branch_id == b.id,
                        )
                    )
                )
                .scalars()
                .all()
            )
            completed = [o for o in orders if o.order_status == "COMPLETED"]
            gross = sum(o.grand_total_minor for o in completed)
            result.append(
                {
                    "branch_id": str(b.id),
                    "branch_name": b.name,
                    "order_count": len(orders),
                    "completed_orders": len(completed),
                    "gross_order_value_minor": gross,
                }
            )
        return result


class PlatformAdminService:
    """Super-admin oversight for tenants, subscriptions, metering, and incidents."""

    def __init__(self, session: AsyncSession) -> None:
        self.session = session

    async def get_overview(self) -> dict[str, Any]:
        total_tenants = (
            await self.session.execute(select(func.count(Organization.id)))
        ).scalar_one()
        active_tenants = (
            await self.session.execute(
                select(func.count(Organization.id)).where(
                    Organization.status == OrganizationStatus.ACTIVE
                )
            )
        ).scalar_one()
        active_subs = (
            await self.session.execute(
                select(func.count(Subscription.id)).where(Subscription.status == "ACTIVE")
            )
        ).scalar_one()
        open_incidents = (
            await self.session.execute(
                select(func.count(PlatformIncident.id)).where(PlatformIncident.status != "RESOLVED")
            )
        ).scalar_one()
        return {
            "total_tenants": int(total_tenants or 0),
            "active_tenants": int(active_tenants or 0),
            "active_subscriptions": int(active_subs or 0),
            "open_incidents": int(open_incidents or 0),
        }

    async def suspend_or_reactivate_tenant(
        self,
        *,
        organization_id: uuid.UUID,
        target_status: OrganizationStatus,
        reason: str,
        actor_user_id: uuid.UUID,
    ) -> Organization:
        org = await self.session.get(Organization, organization_id)
        if not org:
            raise AnalyticsAdminError("Organization not found.", code="TENANT_NOT_FOUND")
        prev = org.status.value
        org.status = target_status
        audit_ev = SecurityAuditEventModel(
            event_type=f"TENANT_{target_status.value.upper()}",
            outcome="SUCCESS",
            actor_user_id=actor_user_id,
            actor_type="platform_admin",
            organization_id=org.id,
            resource_type="ORGANIZATION",
            resource_id=str(org.id),
            action=f"SET_STATUS_{target_status.value.upper()}",
            metadata_json={"reason": reason},
        )
        self.session.add(audit_ev)
        await self.session.flush()
        self.session.add(
            AuditEventChange(
                audit_event_id=audit_ev.id,
                field_name="status",
                previous_value_redacted=prev,
                new_value_redacted=target_status.value,
            )
        )
        await self.session.commit()
        await self.session.refresh(org)
        return org

    async def record_usage(
        self,
        *,
        organization_id: uuid.UUID,
        metric_key: str,
        usage_value: int,
        period_start: datetime,
        period_end: datetime,
        source: str,
        dedup_key: str,
    ) -> TenantUsageRecord:
        existing = (
            await self.session.execute(
                select(TenantUsageRecord).where(
                    TenantUsageRecord.organization_id == organization_id,
                    TenantUsageRecord.dedup_key == dedup_key,
                )
            )
        ).scalar_one_or_none()
        if existing is not None:
            return existing
        rec = TenantUsageRecord(
            organization_id=organization_id,
            metric_key=metric_key,
            usage_value=usage_value,
            period_start=period_start,
            period_end=period_end,
            source=source,
            dedup_key=dedup_key,
        )
        self.session.add(rec)
        await self.session.commit()
        await self.session.refresh(rec)
        return rec

    async def get_subscription_mrr_summary(self) -> dict[str, Any]:
        rows = (
            await self.session.execute(
                select(Subscription, SubscriptionPlan)
                .join(SubscriptionPlan, Subscription.plan_id == SubscriptionPlan.id)
                .where(Subscription.status.in_(["ACTIVE", "TRIALING"]))
            )
        ).all()
        mrr_by_currency: dict[str, int] = defaultdict(int)
        for sub, plan in rows:
            if sub.status == "ACTIVE":
                monthly = (
                    plan.price_minor // 12
                    if plan.billing_interval == "YEARLY"
                    else plan.price_minor
                )
                mrr_by_currency[plan.currency_code] += monthly
        return {
            "active_and_trial_count": len(rows),
            "mrr_minor_by_currency": dict(mrr_by_currency),
        }


class IntegrationAndWebhookService:
    """Manages allowlisted provider integrations, SSRF-safe webhooks, and exports."""

    def __init__(self, session: AsyncSession) -> None:
        self.session = session

    async def connect_integration(
        self,
        *,
        organization_id: uuid.UUID,
        provider_key: str,
        connection_name: str,
        credentials: dict[str, str],
        configuration: dict[str, Any] | None = None,
    ) -> TenantIntegration:
        provider = (
            await self.session.execute(
                select(IntegrationProvider).where(IntegrationProvider.provider_key == provider_key)
            )
        ).scalar_one_or_none()
        if not provider or provider.status != "ACTIVE":
            raise AnalyticsAdminError(
                "Integration provider not available.", code="PROVIDER_INVALID"
            )
        adapter = DEFAULT_ADAPTER_REGISTRY.create(provider.adapter_key)
        res = await adapter.connect(configuration or {}, credentials)
        conn = TenantIntegration(
            organization_id=organization_id,
            provider_id=provider.id,
            connection_name=connection_name,
            connection_status="CONNECTED",
            external_account_id=res.get("external_account_id"),
            credential_reference=encrypt_credentials(credentials),
            configuration=configuration or {},
            connected_at=datetime.now(UTC),
        )
        self.session.add(conn)
        await self.session.commit()
        await self.session.refresh(conn)
        return conn

    async def sync_integration(
        self,
        *,
        organization_id: uuid.UUID,
        integration_id: uuid.UUID,
        operation: str,
        idempotency_key: str,
        payload: dict[str, Any] | None = None,
    ) -> IntegrationSyncJob:
        existing = (
            await self.session.execute(
                select(IntegrationSyncJob).where(
                    IntegrationSyncJob.organization_id == organization_id,
                    IntegrationSyncJob.idempotency_key == idempotency_key,
                )
            )
        ).scalar_one_or_none()
        if existing is not None:
            return existing
        conn = await self.session.get(TenantIntegration, integration_id)
        if not conn or conn.organization_id != organization_id:
            raise AnalyticsAdminError("Integration connection not found.", code="CONN_NOT_FOUND")
        provider = await self.session.get(IntegrationProvider, conn.provider_id)
        creds = decrypt_credentials(conn.credential_reference or "")
        adapter_ctx = {**(conn.configuration or {}), **creds}
        adapter = DEFAULT_ADAPTER_REGISTRY.create(
            provider.adapter_key if provider else "", context=adapter_ctx
        )
        started = time.perf_counter()
        out = await adapter.execute(operation, payload or {}, idempotency_key)
        duration_ms = max(0, int((time.perf_counter() - started) * 1000))
        job = IntegrationSyncJob(
            tenant_integration_id=conn.id,
            organization_id=organization_id,
            operation=operation,
            status="COMPLETED",
            idempotency_key=idempotency_key,
            completed_at=datetime.now(UTC),
        )
        self.session.add(job)
        await self.session.flush()
        self.session.add(
            IntegrationSyncLog(
                sync_job_id=job.id,
                direction="OUTBOUND",
                external_reference=conn.external_account_id,
                request_summary=f"op={operation}",
                response_summary=f"status={out.get('status')}",
                duration_ms=duration_ms,
            )
        )
        conn.last_sync_at = datetime.now(UTC)
        await self.session.commit()
        await self.session.refresh(job)
        return job

    async def register_webhook_endpoint(
        self,
        *,
        organization_id: uuid.UUID,
        name: str,
        target_url: str,
        events: list[str],
    ) -> WebhookEndpoint:
        validated_url = validate_webhook_target_url(target_url)
        ep = WebhookEndpoint(
            organization_id=organization_id,
            name=name,
            target_url=validated_url,
            status="ACTIVE",
            signing_secret_reference=f"whsec_{uuid.uuid4().hex}",
        )
        self.session.add(ep)
        await self.session.flush()
        for ev in events:
            self.session.add(WebhookEndpointEvent(endpoint_id=ep.id, event_type=ev, enabled=True))
        await self.session.commit()
        await self.session.refresh(ep)
        return ep

    async def dispatch_webhook_event(
        self,
        *,
        organization_id: uuid.UUID,
        endpoint: WebhookEndpoint,
        event_type: str,
        payload: dict[str, Any],
    ) -> WebhookDelivery:
        """Sign and send an outbound webhook POST with SSRF protection."""
        validated_url = await resolve_and_validate_webhook_target_url(endpoint.target_url)
        event_id = uuid.uuid4()
        body_bytes = json.dumps(
            {
                "event_id": str(event_id),
                "event_type": event_type,
                "organization_id": str(organization_id),
                "occurred_at": datetime.now(UTC).isoformat(),
                "data": payload,
            },
            sort_keys=True,
        ).encode("utf-8")
        secret = endpoint.signing_secret_reference or ""
        sig = hmac.new(secret.encode("utf-8"), body_bytes, hashlib.sha256).hexdigest()

        delivery = WebhookDelivery(
            endpoint_id=endpoint.id,
            organization_id=organization_id,
            event_id=event_id,
            event_type=event_type,
            status="PENDING",
            attempt_number=1,
            scheduled_at=datetime.now(UTC),
        )
        self.session.add(delivery)
        await self.session.flush()

        try:
            async with httpx.AsyncClient(timeout=10.0, follow_redirects=False) as client:
                resp = await client.post(
                    validated_url,
                    content=body_bytes,
                    headers={
                        "Content-Type": "application/json",
                        "X-MenuIt-Event": event_type,
                        "X-MenuIt-Delivery": str(delivery.id),
                        "X-MenuIt-Signature": f"sha256={sig}",
                    },
                )
            delivery.response_code = resp.status_code
            delivery.status = "SUCCEEDED" if 200 <= resp.status_code < 300 else "FAILED"
            if delivery.status == "FAILED":
                delivery.response_summary = f"HTTP {resp.status_code}: {resp.text[:200]}"
            else:
                delivery.response_summary = None
            delivery.delivered_at = datetime.now(UTC)
        except Exception as exc:
            delivery.status = "FAILED"
            delivery.response_summary = str(exc)[:300]

        await self.session.commit()
        await self.session.refresh(delivery)
        return delivery

    async def replay_webhook_delivery(
        self, *, organization_id: uuid.UUID, delivery_id: uuid.UUID
    ) -> WebhookDelivery:
        delivery = await self.session.get(WebhookDelivery, delivery_id)
        if not delivery or delivery.organization_id != organization_id:
            raise AnalyticsAdminError("Webhook delivery not found.", code="DELIVERY_NOT_FOUND")
        endpoint = await self.session.get(WebhookEndpoint, delivery.endpoint_id)
        if endpoint is None or endpoint.organization_id != organization_id:
            raise AnalyticsAdminError("Webhook endpoint not found.", code="ENDPOINT_NOT_FOUND")
        delivery.attempt_number += 1
        delivery.scheduled_at = datetime.now(UTC)
        validated_url = await resolve_and_validate_webhook_target_url(endpoint.target_url)
        body_bytes = json.dumps(
            {
                "event_id": str(delivery.event_id),
                "event_type": delivery.event_type,
                "organization_id": str(organization_id),
                "replayed": True,
                "delivery_id": str(delivery.id),
            },
            sort_keys=True,
        ).encode("utf-8")
        secret = endpoint.signing_secret_reference or ""
        sig = hmac.new(secret.encode("utf-8"), body_bytes, hashlib.sha256).hexdigest()
        try:
            async with httpx.AsyncClient(timeout=10.0, follow_redirects=False) as client:
                resp = await client.post(
                    validated_url,
                    content=body_bytes,
                    headers={
                        "Content-Type": "application/json",
                        "X-MenuIt-Event": delivery.event_type,
                        "X-MenuIt-Delivery": str(delivery.id),
                        "X-MenuIt-Signature": f"sha256={sig}",
                    },
                )
            delivery.response_code = resp.status_code
            delivery.status = "SUCCEEDED" if 200 <= resp.status_code < 300 else "FAILED"
            delivery.delivered_at = datetime.now(UTC)
            delivery.response_summary = (
                None if delivery.status == "SUCCEEDED" else f"HTTP {resp.status_code}"
            )
        except Exception as exc:
            delivery.status = "FAILED"
            delivery.response_summary = str(exc)[:300]
        await self.session.commit()
        await self.session.refresh(delivery)
        return delivery

    async def create_sales_export(
        self,
        *,
        organization_id: uuid.UUID,
        requested_by: uuid.UUID,
        report_type: str = "DAILY_SALES",
        fmt: str = "CSV",
    ) -> ReportExportJob:
        norm_fmt = fmt.upper()
        if norm_fmt not in {"CSV", "XLSX", "PDF"}:
            norm_fmt = "CSV"

        orders = list(
            (
                await self.session.execute(
                    select(Order)
                    .where(Order.organization_id == organization_id)
                    .order_by(Order.submitted_at.desc())
                    .limit(10000)
                )
            )
            .scalars()
            .all()
        )
        headers = [
            "Order Number",
            "Order Type",
            "Status",
            "Currency",
            "Gross Total Minor",
            "Customer",
        ]
        rows = [
            [
                sanitize_csv_cell(o.order_number),
                sanitize_csv_cell(o.order_type),
                sanitize_csv_cell(o.order_status),
                sanitize_csv_cell(o.currency_code),
                o.grand_total_minor,
                sanitize_csv_cell(o.customer_name or "Guest"),
            ]
            for o in orders
        ]

        if norm_fmt == "XLSX":
            from openpyxl import Workbook

            wb = Workbook()
            ws = wb.active
            ws.title = report_type[:31]
            ws.append(headers)
            for row in rows:
                ws.append(row)
            out = BytesIO()
            wb.save(out)
            raw_bytes = out.getvalue()
            content_text = "b64:" + base64.b64encode(raw_bytes).decode("ascii")
            file_size = len(raw_bytes)
        elif norm_fmt == "PDF":
            from reportlab.lib.pagesizes import letter
            from reportlab.pdfgen import canvas

            out = BytesIO()
            pdf = canvas.Canvas(out, pagesize=letter)
            y = 760
            pdf.setFont("Helvetica-Bold", 12)
            pdf.drawString(40, y, f"Menu-It Sales Report: {report_type}")
            y -= 24
            pdf.setFont("Helvetica", 9)
            pdf.drawString(40, y, " | ".join(headers))
            y -= 16
            for row in rows:
                if y < 48:
                    pdf.showPage()
                    pdf.setFont("Helvetica", 9)
                    y = 760
                pdf.drawString(40, y, " | ".join(str(c) for c in row)[:115])
                y -= 14
            pdf.save()
            raw_bytes = out.getvalue()
            content_text = "b64:" + base64.b64encode(raw_bytes).decode("ascii")
            file_size = len(raw_bytes)
        else:
            buf = StringIO()
            writer = csv.writer(buf)
            writer.writerow(headers)
            for row in rows:
                writer.writerow(row)
            content_text = buf.getvalue()
            file_size = len(content_text.encode("utf-8"))

        job = ReportExportJob(
            organization_id=organization_id,
            requested_by=requested_by,
            report_type=report_type,
            format=norm_fmt,
            status="COMPLETED",
            file_reference=f"exports/{organization_id}/{uuid.uuid4().hex}.{norm_fmt.lower()}",
            content_text=content_text,
            file_size_bytes=file_size,
            row_count=len(orders),
            expires_at=datetime.now(UTC) + timedelta(hours=24),
            completed_at=datetime.now(UTC),
        )
        self.session.add(job)
        await self.session.flush()
        self.session.add(
            ReportExportAudit(
                export_job_id=job.id,
                actor_user_id=requested_by,
                action="CREATED",
                reason="User requested report export",
            )
        )
        await self.session.commit()
        await self.session.refresh(job)
        return job


def redact_sensitive_dict(data: dict[str, Any]) -> dict[str, Any]:
    """Redact secrets and credentials before persisting audit metadata."""
    redacted: dict[str, Any] = {}
    for k, v in data.items():
        if any(tok in k.lower() for tok in _SENSITIVE_FIELDS):
            redacted[k] = "[REDACTED]"
        else:
            redacted[k] = v
    return redacted
