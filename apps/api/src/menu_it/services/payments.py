"""Phase 09 Payment, Cash, Webhook, Refund, Tax, Invoice, Ledger & Reconciliation services."""

from __future__ import annotations

import json
from datetime import UTC, datetime, timedelta
from typing import Any
from uuid import UUID, uuid4

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from menu_it.core.config import settings
from menu_it.database.models.branch import Branch
from menu_it.database.models.event_outbox import EventOutboxModel
from menu_it.database.models.ordering import Order
from menu_it.database.models.payments import (
    CashCollection,
    Invoice,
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
    TaxRule,
)
from menu_it.database.models.restaurant import Restaurant
from menu_it.domain.base.errors import (
    BusinessRuleViolationError,
    ConcurrencyConflictError,
    EntityNotFoundError,
)
from menu_it.domain.ordering.rules import (
    PaymentStatus as OrderPaymentStatus,
)
from menu_it.domain.ordering.rules import (
    compute_request_fingerprint,
    hash_token,
)
from menu_it.domain.payments.providers import (
    CashAdapter,
    CreatePaymentRequest,
    PaymentProvider,
    RazorpaySandboxAdapter,
)
from menu_it.domain.payments.rules import (
    InvoiceType,
    PaymentDomainError,
    PaymentIntentStatus,
    RefundStatus,
    compute_refundable_balance,
    generate_financial_ref,
    validate_ledger_balance,
    validate_payment_transition,
)
from menu_it.infrastructure.payments.razorpay_live import RazorpayLiveAdapter


def get_payment_provider(provider_name: str) -> PaymentProvider:
    clean = provider_name.strip().lower()
    if clean == "razorpay":
        if settings.payment_gateway_mode == "disabled":
            raise BusinessRuleViolationError("Online payment gateway is currently disabled.")
        if settings.payment_gateway_mode == "live":
            if not settings.razorpay_key_id or not settings.razorpay_key_secret:
                raise BusinessRuleViolationError(
                    "Razorpay live credentials are not configured on this server."
                )
            return RazorpayLiveAdapter(
                key_id=settings.razorpay_key_id,
                key_secret=settings.razorpay_key_secret,
                webhook_secret=settings.payment_webhook_secret,
            )
        if settings.app_env == "production":
            raise BusinessRuleViolationError("Sandbox payment adapter is forbidden in production.")
        return RazorpaySandboxAdapter(webhook_secret=settings.payment_webhook_secret)
    if clean == "cash":
        return CashAdapter()
    raise BusinessRuleViolationError(f"Unsupported payment provider '{provider_name}'.")


class LedgerService:
    """P09-09 Balanced double-entry financial ledger service."""

    def __init__(self, session: AsyncSession) -> None:
        self.session = session

    async def post_transaction(
        self,
        *,
        organization_id: UUID,
        branch_id: UUID,
        source_type: str,
        source_id: UUID,
        transaction_reference: str,
        currency_code: str,
        description: str,
        entries: list[dict[str, Any]],
    ) -> LedgerTransaction:
        existing_res = await self.session.execute(
            select(LedgerTransaction).where(
                LedgerTransaction.transaction_reference == transaction_reference
            )
        )
        existing = existing_res.scalar_one_or_none()
        if existing is not None:
            return existing

        try:
            validate_ledger_balance(entries)
        except PaymentDomainError as exc:
            raise BusinessRuleViolationError(str(exc)) from exc

        tx = LedgerTransaction(
            organization_id=organization_id,
            branch_id=branch_id,
            source_type=source_type,
            source_id=source_id,
            transaction_reference=transaction_reference,
            currency_code=currency_code,
            description=description,
            status="POSTED",
        )
        self.session.add(tx)
        await self.session.flush()

        for entry in entries:
            self.session.add(
                LedgerEntry(
                    organization_id=organization_id,
                    ledger_transaction_id=tx.id,
                    account_code=str(entry["account_code"]),
                    debit_minor=int(entry.get("debit_minor", 0)),
                    credit_minor=int(entry.get("credit_minor", 0)),
                    currency_code=currency_code,
                    description=entry.get("description"),
                )
            )
        await self.session.flush()
        return tx


class PaymentService:
    """P09-01..P09-04 Provider-neutral payment intents, verification & cash collection."""

    def __init__(self, session: AsyncSession) -> None:
        self.session = session
        self.ledger = LedgerService(session)

    async def initiate_payment(
        self,
        *,
        order_id: UUID,
        method_category: str,
        provider_name: str,
        idempotency_key: str,
        return_url: str = "http://localhost:3000",
        customer_id: UUID | None = None,
    ) -> dict[str, Any]:
        if not idempotency_key or not idempotency_key.strip():
            raise BusinessRuleViolationError("Idempotency-Key is required.")

        order = await self.session.get(Order, order_id)
        if order is None:
            raise EntityNotFoundError("Order not found.")

        scope = f"payment:init:{order.id}"
        key_hash = hash_token(idempotency_key.strip())
        fingerprint = compute_request_fingerprint(
            {"order_id": str(order.id), "method": method_category, "provider": provider_name}
        )
        idem_res = await self.session.execute(
            select(PaymentIdempotencyRecord).where(
                PaymentIdempotencyRecord.scope == scope,
                PaymentIdempotencyRecord.idempotency_key_hash == key_hash,
            )
        )
        existing = idem_res.scalar_one_or_none()
        if existing is not None:
            if existing.request_fingerprint != fingerprint:
                raise ConcurrencyConflictError("Idempotency key reused with different payload.")
            return dict(existing.response_snapshot)

        if order.payment_status == OrderPaymentStatus.PAID.value:
            raise BusinessRuleViolationError("Order is already paid.")

        provider = get_payment_provider(provider_name)
        intent = PaymentIntent(
            organization_id=order.organization_id,
            restaurant_id=order.restaurant_id,
            branch_id=order.branch_id,
            order_id=order.id,
            customer_id=customer_id or order.customer_id,
            provider=provider_name.strip().lower(),
            method_category=method_category,
            amount_minor=order.grand_total_minor,
            currency_code=order.currency_code,
            status=PaymentIntentStatus.PENDING.value,
        )
        self.session.add(intent)
        await self.session.flush()

        result = await provider.create_payment(
            CreatePaymentRequest(
                internal_payment_id=str(intent.id),
                order_id=str(order.id),
                amount_minor=order.grand_total_minor,
                currency=order.currency_code,
                description=f"Order {order.order_number}",
                return_url=return_url,
            )
        )
        intent.provider_order_id = result.provider_order_id
        intent.checkout_url = result.checkout_url

        attempt = PaymentAttempt(
            organization_id=order.organization_id,
            payment_intent_id=intent.id,
            provider=intent.provider,
            method_category=method_category,
            provider_payment_id=result.provider_payment_id,
            status="pending",
        )
        self.session.add(attempt)

        payload = {
            "payment_id": str(intent.id),
            "order_id": str(order.id),
            "amount_minor": intent.amount_minor,
            "currency_code": intent.currency_code,
            "status": intent.status,
            "provider": intent.provider,
            "provider_order_id": intent.provider_order_id,
            "provider_payment_id": result.provider_payment_id,
            "checkout_url": intent.checkout_url,
        }
        self.session.add(
            PaymentIdempotencyRecord(
                organization_id=order.organization_id,
                scope=scope,
                idempotency_key_hash=key_hash,
                request_fingerprint=fingerprint,
                status="COMPLETED",
                response_snapshot=payload,
                expires_at=datetime.now(UTC) + timedelta(hours=168),
            )
        )
        self.session.add(
            EventOutboxModel(
                event_id=uuid4(),
                event_type="payment.created",
                schema_version=1,
                organization_id=order.organization_id,
                actor_user_id=customer_id,
                correlation_id=str(intent.id),
                payload={"payment_id": str(intent.id), "order_id": str(order.id)},
                occurred_at=datetime.now(UTC),
            )
        )
        await self.session.flush()
        return payload

    async def confirm_payment_success(
        self,
        *,
        payment_intent: PaymentIntent,
        provider_transaction_id: str,
        clearing_account: str = "GATEWAY_CLEARING",
    ) -> PaymentTransaction:
        try:
            _, next_status = validate_payment_transition(
                payment_intent.status, PaymentIntentStatus.SUCCEEDED.value
            )
        except PaymentDomainError as exc:
            raise BusinessRuleViolationError(str(exc)) from exc

        payment_intent.status = next_status.value
        payment_intent.captured_amount_minor = payment_intent.amount_minor
        payment_intent.version += 1

        tx_res = await self.session.execute(
            select(PaymentTransaction).where(
                PaymentTransaction.provider == payment_intent.provider,
                PaymentTransaction.provider_transaction_id == provider_transaction_id,
            )
        )
        tx = tx_res.scalar_one_or_none()
        if tx is None:
            tx = PaymentTransaction(
                organization_id=payment_intent.organization_id,
                branch_id=payment_intent.branch_id,
                payment_intent_id=payment_intent.id,
                provider=payment_intent.provider,
                provider_transaction_id=provider_transaction_id,
                transaction_type="CAPTURE",
                amount_minor=payment_intent.amount_minor,
                currency_code=payment_intent.currency_code,
                status="succeeded",
            )
            self.session.add(tx)
            await self.session.flush()

        order = await self.session.get(Order, payment_intent.order_id)
        if order is not None:
            order.payment_status = OrderPaymentStatus.PAID.value
            revenue_minor = max(0, order.subtotal_minor - order.discount_minor)
            tax_minor = order.tax_minor
            remainder = payment_intent.amount_minor - revenue_minor - tax_minor
            if remainder != 0:
                revenue_minor += remainder
            entries = [
                {
                    "account_code": clearing_account,
                    "debit_minor": payment_intent.amount_minor,
                    "credit_minor": 0,
                    "description": f"Order {order.order_number} payment",
                }
            ]
            if revenue_minor > 0:
                entries.append(
                    {
                        "account_code": "SALES_REVENUE",
                        "debit_minor": 0,
                        "credit_minor": revenue_minor,
                        "description": "Restaurant sales revenue",
                    }
                )
            if tax_minor > 0:
                entries.append(
                    {
                        "account_code": "TAX_PAYABLE",
                        "debit_minor": 0,
                        "credit_minor": tax_minor,
                        "description": "Collected order tax",
                    }
                )
            await self.ledger.post_transaction(
                organization_id=payment_intent.organization_id,
                branch_id=payment_intent.branch_id,
                source_type="PAYMENT_TRANSACTION",
                source_id=tx.id,
                transaction_reference=f"PAY-{tx.id}",
                currency_code=payment_intent.currency_code,
                description=f"Payment capture for order {order.order_number}",
                entries=entries,
            )

        self.session.add(
            EventOutboxModel(
                event_type="payment.succeeded",
                aggregate_type="payment_intent",
                aggregate_id=str(payment_intent.id),
                organization_id=payment_intent.organization_id,
                payload={
                    "payment_id": str(payment_intent.id),
                    "order_id": str(payment_intent.order_id),
                    "amount_minor": payment_intent.amount_minor,
                },
            )
        )
        await self.session.flush()
        return tx

    async def collect_cash(
        self,
        *,
        organization_id: UUID,
        order_id: UUID,
        cashier_user_id: UUID,
        amount_minor: int,
        notes: str | None = None,
    ) -> CashCollection:
        res = await self.session.execute(
            select(Order).where(Order.id == order_id, Order.organization_id == organization_id)
        )
        order = res.scalar_one_or_none()
        if order is None:
            raise EntityNotFoundError("Order not found.")
        if order.payment_status == OrderPaymentStatus.PAID.value:
            raise BusinessRuleViolationError("Order is already marked as paid.")
        if amount_minor != order.grand_total_minor:
            raise BusinessRuleViolationError(
                f"Cash amount {amount_minor} must equal payable {order.grand_total_minor}."
            )

        intent = PaymentIntent(
            organization_id=order.organization_id,
            restaurant_id=order.restaurant_id,
            branch_id=order.branch_id,
            order_id=order.id,
            customer_id=order.customer_id,
            provider="cash",
            method_category="CASH",
            amount_minor=amount_minor,
            currency_code=order.currency_code,
            status=PaymentIntentStatus.PENDING.value,
        )
        self.session.add(intent)
        await self.session.flush()

        ref = generate_financial_ref("CASH")
        cc = CashCollection(
            organization_id=order.organization_id,
            restaurant_id=order.restaurant_id,
            branch_id=order.branch_id,
            order_id=order.id,
            payment_intent_id=intent.id,
            cashier_user_id=cashier_user_id,
            amount_minor=amount_minor,
            currency_code=order.currency_code,
            collection_reference=ref,
            status="CONFIRMED",
            notes=notes,
        )
        self.session.add(cc)
        await self.confirm_payment_success(
            payment_intent=intent,
            provider_transaction_id=ref,
            clearing_account="CASH_ON_HAND",
        )
        await self.session.flush()
        return cc


def _normalize_webhook_payload(
    payload: dict[str, Any],
    lowered_headers: dict[str, str],
) -> dict[str, Any]:
    """Normalize both internal/sandbox webhook envelopes and native Razorpay payloads."""
    if payload.get("event_id") or payload.get("event_type"):
        return {
            "event_id": str(payload.get("event_id") or ""),
            "event_type": str(payload.get("event_type") or ""),
            "payment_id": str(payload.get("payment_id") or ""),
            "provider_order_id": str(payload.get("provider_order_id") or "") or None,
            "provider_transaction_id": str(
                payload.get("provider_transaction_id") or payload.get("event_id") or ""
            ),
            "amount_minor": payload.get("amount_minor"),
            "currency_code": payload.get("currency_code"),
        }

    # Native Razorpay webhook envelope:
    # { "event": "...", "payload": { "payment": ..., "payment_link": ... } }
    raw_event = str(payload.get("event") or "").strip().lower()
    nested = payload.get("payload")
    if raw_event and isinstance(nested, dict):
        payment_entity = (
            nested.get("payment", {}).get("entity", {})
            if isinstance(nested.get("payment"), dict)
            else {}
        )
        link_entity = (
            nested.get("payment_link", {}).get("entity", {})
            if isinstance(nested.get("payment_link"), dict)
            else {}
        )
        payment_notes = payment_entity.get("notes") if isinstance(payment_entity, dict) else None
        link_notes = link_entity.get("notes") if isinstance(link_entity, dict) else None
        if not isinstance(payment_notes, dict):
            payment_notes = {}
        if not isinstance(link_notes, dict):
            link_notes = {}

        if raw_event in {"payment.captured", "payment_link.paid", "order.paid"}:
            normalized_event = "payment.succeeded"
        elif raw_event in {"payment.failed", "payment_link.expired", "payment_link.cancelled"}:
            normalized_event = "payment.failed"
        else:
            normalized_event = raw_event

        pay_id = str(payment_entity.get("id") or "") if isinstance(payment_entity, dict) else ""
        link_id = str(link_entity.get("id") or "") if isinstance(link_entity, dict) else ""
        event_id = (
            lowered_headers.get("x-razorpay-event-id")
            or str(payload.get("id") or "")
            or (f"{raw_event}:{pay_id or link_id}" if (pay_id or link_id) else "")
        )
        internal_payment_id = str(
            payment_notes.get("internal_payment_id")
            or link_notes.get("internal_payment_id")
            or (link_entity.get("reference_id") if isinstance(link_entity, dict) else "")
            or ""
        )
        provider_order_id = (
            link_id
            or (
                str(payment_entity.get("order_id") or "")
                if isinstance(payment_entity, dict)
                else ""
            )
            or None
        )
        amount_minor = (
            payment_entity.get("amount")
            if isinstance(payment_entity, dict) and payment_entity.get("amount") is not None
            else (link_entity.get("amount_paid") if isinstance(link_entity, dict) else None)
        )
        currency_code = (
            payment_entity.get("currency") if isinstance(payment_entity, dict) else None
        ) or (link_entity.get("currency") if isinstance(link_entity, dict) else None)
        return {
            "event_id": event_id,
            "event_type": normalized_event,
            "payment_id": internal_payment_id,
            "provider_order_id": provider_order_id,
            "provider_transaction_id": pay_id or link_id or event_id,
            "amount_minor": amount_minor,
            "currency_code": currency_code,
        }

    return {
        "event_id": "",
        "event_type": "",
        "payment_id": "",
        "provider_order_id": None,
        "provider_transaction_id": "",
        "amount_minor": None,
        "currency_code": None,
    }


class WebhookService:
    """P09-05 Authoritative signed webhook verification and idempotent processing."""

    def __init__(self, session: AsyncSession) -> None:
        self.session = session

    async def handle_webhook(
        self,
        *,
        provider_name: str,
        raw_body: bytes,
        headers: dict[str, str],
    ) -> dict[str, Any]:
        lowered_headers = {k.lower(): v for k, v in headers.items()}
        provider = get_payment_provider(provider_name)
        if not await provider.verify_webhook(raw_body, lowered_headers):
            raise BusinessRuleViolationError("Invalid webhook signature.")

        try:
            payload = json.loads(raw_body.decode("utf-8"))
        except (UnicodeDecodeError, json.JSONDecodeError) as exc:
            raise BusinessRuleViolationError("Invalid JSON webhook payload.") from exc
        if not isinstance(payload, dict):
            raise BusinessRuleViolationError("Webhook payload must be a JSON object.")

        normalized = _normalize_webhook_payload(payload, lowered_headers)
        event_id = normalized["event_id"]
        event_type = normalized["event_type"]
        payment_id_str = normalized["payment_id"]
        provider_order_id = normalized["provider_order_id"]
        provider_tx_id = normalized["provider_transaction_id"] or event_id
        amount_minor = normalized["amount_minor"]
        currency_code = normalized["currency_code"]

        if not event_id or not event_type:
            raise BusinessRuleViolationError("Webhook payload missing event_id or event_type.")

        dup_res = await self.session.execute(
            select(PaymentEvent).where(
                PaymentEvent.provider == provider_name.lower(),
                PaymentEvent.provider_event_id == event_id,
            )
        )
        existing_evt = dup_res.scalar_one_or_none()
        if existing_evt is not None and existing_evt.processed_at is not None:
            return {"received": True, "deduplicated": True}

        evt = existing_evt or PaymentEvent(
            provider=provider_name.lower(),
            provider_event_id=event_id,
            event_type=event_type,
            payload_json=payload,
        )
        if existing_evt is None:
            self.session.add(evt)
            await self.session.flush()

        intent: PaymentIntent | None = None
        if payment_id_str:
            try:
                intent = await self.session.get(PaymentIntent, UUID(payment_id_str))
            except ValueError:
                evt.quarantined = True
                evt.quarantine_reason = "Invalid internal payment_id UUID"
                await self.session.flush()
                return {"received": True, "quarantined": True}
        if intent is None and provider_order_id:
            by_order = await self.session.execute(
                select(PaymentIntent).where(
                    PaymentIntent.provider == provider_name.lower(),
                    PaymentIntent.provider_order_id == provider_order_id,
                )
            )
            intent = by_order.scalar_one_or_none()

        if intent is None:
            evt.quarantined = True
            evt.quarantine_reason = (
                "Missing internal payment_id"
                if not payment_id_str and not provider_order_id
                else "Unknown payment_intent"
            )
            await self.session.flush()
            return {"received": True, "quarantined": True}

        evt.organization_id = intent.organization_id
        if amount_minor is not None and int(amount_minor) != intent.amount_minor:
            evt.quarantined = True
            evt.quarantine_reason = "Amount mismatch"
            await self.session.flush()
            return {"received": True, "quarantined": True}
        if currency_code is not None and str(currency_code).upper() != intent.currency_code:
            evt.quarantined = True
            evt.quarantine_reason = "Currency mismatch"
            await self.session.flush()
            return {"received": True, "quarantined": True}

        # Never downgrade a verified succeeded payment on a late failure event
        if intent.status == PaymentIntentStatus.SUCCEEDED.value and event_type == "payment.failed":
            evt.processed_at = datetime.now(UTC)
            await self.session.flush()
            return {"received": True, "ignored_late_failure": True}

        # Treat repeated success events (e.g. payment.captured + payment_link.paid) idempotently
        if (
            intent.status == PaymentIntentStatus.SUCCEEDED.value
            and event_type == "payment.succeeded"
        ):
            evt.processed_at = datetime.now(UTC)
            await self.session.flush()
            return {"received": True, "already_succeeded": True}

        if event_type == "payment.succeeded":
            await PaymentService(self.session).confirm_payment_success(
                payment_intent=intent,
                provider_transaction_id=provider_tx_id,
            )
        elif event_type == "payment.failed" and intent.status in {
            PaymentIntentStatus.CREATED.value,
            PaymentIntentStatus.PENDING.value,
        }:
            intent.status = PaymentIntentStatus.FAILED.value
            intent.version += 1

        evt.processed_at = datetime.now(UTC)
        await self.session.flush()
        return {"received": True, "processed": True}


class RefundService:
    """P09-06 Refund requests, approvals, balance checks & ledger reversals."""

    def __init__(self, session: AsyncSession) -> None:
        self.session = session

    async def request_refund(
        self,
        *,
        organization_id: UUID,
        payment_intent_id: UUID,
        amount_minor: int,
        reason: str,
        actor_id: UUID,
        reason_code: str = "CUSTOMER_REQUEST",
    ) -> Refund:
        res = await self.session.execute(
            select(PaymentIntent).where(
                PaymentIntent.id == payment_intent_id,
                PaymentIntent.organization_id == organization_id,
            )
        )
        intent = res.scalar_one_or_none()
        if intent is None:
            raise EntityNotFoundError("Payment intent not found.")
        if intent.status not in {
            PaymentIntentStatus.SUCCEEDED.value,
            PaymentIntentStatus.PARTIALLY_REFUNDED.value,
        }:
            raise BusinessRuleViolationError("Only succeeded payments can be refunded.")

        sum_res = await self.session.execute(
            select(func.coalesce(func.sum(Refund.amount_minor), 0)).where(
                Refund.payment_intent_id == intent.id,
                Refund.status.in_(
                    [
                        RefundStatus.REQUESTED.value,
                        RefundStatus.APPROVED.value,
                        RefundStatus.PROCESSING.value,
                        RefundStatus.SUCCEEDED.value,
                    ]
                ),
            )
        )
        reserved = int(sum_res.scalar_one() or 0)
        available = compute_refundable_balance(intent.captured_amount_minor, reserved)
        if amount_minor <= 0 or amount_minor > available:
            raise BusinessRuleViolationError(
                f"Refund amount {amount_minor} exceeds refundable balance {available}."
            )

        refund = Refund(
            organization_id=organization_id,
            branch_id=intent.branch_id,
            payment_intent_id=intent.id,
            amount_minor=amount_minor,
            currency_code=intent.currency_code,
            reason=reason.strip(),
            reason_code=reason_code,
            status=RefundStatus.REQUESTED.value,
            requested_by=actor_id,
        )
        self.session.add(refund)
        await self.session.flush()
        return refund

    async def approve_refund(
        self,
        *,
        organization_id: UUID,
        refund_id: UUID,
        approver_id: UUID,
    ) -> Refund:
        res = await self.session.execute(
            select(Refund).where(Refund.id == refund_id, Refund.organization_id == organization_id)
        )
        refund = res.scalar_one_or_none()
        if refund is None:
            raise EntityNotFoundError("Refund not found.")
        if refund.status != RefundStatus.REQUESTED.value:
            raise BusinessRuleViolationError("Only requested refunds can be approved.")

        intent = await self.session.get(PaymentIntent, refund.payment_intent_id)
        if intent is None:
            raise EntityNotFoundError("Parent payment intent not found.")

        tx_res = await self.session.execute(
            select(PaymentTransaction.provider_transaction_id)
            .where(
                PaymentTransaction.payment_intent_id == intent.id,
                PaymentTransaction.transaction_type == "CAPTURE",
                PaymentTransaction.status == "succeeded",
            )
            .order_by(PaymentTransaction.created_at.desc())
            .limit(1)
        )
        provider_payment_ref = (
            tx_res.scalar_one_or_none() or intent.provider_order_id or str(intent.id)
        )
        provider = get_payment_provider(intent.provider)
        prov_res = await provider.create_refund(
            provider_payment_ref, refund.amount_minor, f"rfnd-{refund.id}"
        )
        refund.approved_by = approver_id
        refund.provider_refund_id = prov_res.provider_refund_id
        refund.status = RefundStatus.SUCCEEDED.value

        # Update payment intent status
        succ_res = await self.session.execute(
            select(func.coalesce(func.sum(Refund.amount_minor), 0)).where(
                Refund.payment_intent_id == intent.id,
                Refund.status == RefundStatus.SUCCEEDED.value,
            )
        )
        total_refunded = int(succ_res.scalar_one() or 0) + refund.amount_minor
        intent.status = (
            PaymentIntentStatus.REFUNDED.value
            if total_refunded >= intent.captured_amount_minor
            else PaymentIntentStatus.PARTIALLY_REFUNDED.value
        )

        await LedgerService(self.session).post_transaction(
            organization_id=organization_id,
            branch_id=intent.branch_id,
            source_type="REFUND",
            source_id=refund.id,
            transaction_reference=f"RFND-{refund.id}",
            currency_code=refund.currency_code,
            description=f"Refund {refund.reason}",
            entries=[
                {
                    "account_code": "SALES_REVENUE",
                    "debit_minor": refund.amount_minor,
                    "credit_minor": 0,
                    "description": "Refund debit",
                },
                {
                    "account_code": "GATEWAY_CLEARING"
                    if intent.provider != "cash"
                    else "CASH_ON_HAND",
                    "debit_minor": 0,
                    "credit_minor": refund.amount_minor,
                    "description": "Refund payout",
                },
            ],
        )
        await self.session.flush()
        return refund


class FinanceAndInvoiceService:
    """P09-07, P09-08, P09-10, P09-12 Tax rules, invoices, reconciliation & summary."""

    def __init__(self, session: AsyncSession) -> None:
        self.session = session

    async def create_tax_rule(
        self,
        *,
        organization_id: UUID,
        branch_id: UUID | None,
        tax_name: str,
        tax_code: str,
        rate_basis_points: int,
        inclusive: bool = False,
    ) -> TaxRule:
        if rate_basis_points < 0 or rate_basis_points > 10000:
            raise BusinessRuleViolationError("rate_basis_points must be between 0 and 10000.")
        rule = TaxRule(
            organization_id=organization_id,
            branch_id=branch_id,
            tax_name=tax_name.strip(),
            tax_code=tax_code.strip().upper(),
            rate_basis_points=rate_basis_points,
            inclusive=inclusive,
        )
        self.session.add(rule)
        await self.session.flush()
        return rule

    async def issue_order_invoice(
        self,
        *,
        organization_id: UUID,
        order_id: UUID,
    ) -> Invoice:
        res = await self.session.execute(
            select(Order).where(Order.id == order_id, Order.organization_id == organization_id)
        )
        order = res.scalar_one_or_none()
        if order is None:
            raise EntityNotFoundError("Order not found.")

        existing_res = await self.session.execute(
            select(Invoice).where(
                Invoice.order_id == order.id,
                Invoice.invoice_type == InvoiceType.ORDER_INVOICE.value,
            )
        )
        existing = existing_res.scalar_one_or_none()
        if existing is not None:
            return existing

        rest = await self.session.get(Restaurant, order.restaurant_id)
        branch = await self.session.get(Branch, order.branch_id)
        inv = Invoice(
            organization_id=organization_id,
            restaurant_id=order.restaurant_id,
            branch_id=order.branch_id,
            order_id=order.id,
            invoice_number=generate_financial_ref(
                f"INV/{(branch.branch_code if branch else 'BR') or 'BR'}"
            ),
            invoice_type=InvoiceType.ORDER_INVOICE.value,
            issuer_name_snapshot=rest.name if rest else "Menu-It Merchant",
            customer_name_snapshot=order.customer_name or "Walk-in Guest",
            currency_code=order.currency_code,
            subtotal_minor=order.subtotal_minor,
            discount_minor=order.discount_minor,
            tax_total_minor=order.tax_minor,
            grand_total_minor=order.grand_total_minor,
            snapshot_json={
                "order_number": order.order_number,
                "payment_status": order.payment_status,
            },
        )
        self.session.add(inv)
        self.session.add(
            EventOutboxModel(
                event_type="invoice.issued",
                aggregate_type="invoice",
                aggregate_id=str(inv.id),
                organization_id=organization_id,
                payload={"invoice_number": inv.invoice_number, "order_id": str(order.id)},
            )
        )
        await self.session.flush()
        return inv

    async def run_reconciliation(
        self,
        *,
        organization_id: UUID,
        branch_id: UUID,
        provider: str,
        provider_records: list[dict[str, Any]],
    ) -> ReconciliationRun:
        tx_res = await self.session.execute(
            select(PaymentTransaction).where(
                PaymentTransaction.organization_id == organization_id,
                PaymentTransaction.branch_id == branch_id,
                PaymentTransaction.provider == provider.lower(),
            )
        )
        internal_map = {tx.provider_transaction_id: tx for tx in tx_res.scalars().all()}

        run = ReconciliationRun(
            organization_id=organization_id,
            branch_id=branch_id,
            provider=provider.lower(),
            status="COMPLETED",
            completed_at=datetime.now(UTC),
        )
        self.session.add(run)
        await self.session.flush()

        matched = 0
        exceptions = 0
        seen_ids: set[str] = set()
        for rec in provider_records:
            ptx_id = str(rec.get("provider_transaction_id") or "")
            p_amt = int(rec.get("amount_minor", 0))
            seen_ids.add(ptx_id)
            internal = internal_map.get(ptx_id)
            if internal is None:
                exceptions += 1
                self.session.add(
                    ReconciliationItem(
                        organization_id=organization_id,
                        run_id=run.id,
                        provider_transaction_id=ptx_id,
                        provider_amount_minor=p_amt,
                        match_status="MISSING_INTERNALLY",
                        difference_minor=-p_amt,
                    )
                )
            elif internal.amount_minor != p_amt:
                exceptions += 1
                self.session.add(
                    ReconciliationItem(
                        organization_id=organization_id,
                        run_id=run.id,
                        internal_transaction_id=internal.id,
                        provider_transaction_id=ptx_id,
                        internal_amount_minor=internal.amount_minor,
                        provider_amount_minor=p_amt,
                        match_status="AMOUNT_MISMATCH",
                        difference_minor=internal.amount_minor - p_amt,
                    )
                )
            else:
                matched += 1
                self.session.add(
                    ReconciliationItem(
                        organization_id=organization_id,
                        run_id=run.id,
                        internal_transaction_id=internal.id,
                        provider_transaction_id=ptx_id,
                        internal_amount_minor=internal.amount_minor,
                        provider_amount_minor=p_amt,
                        match_status="MATCHED",
                        difference_minor=0,
                    )
                )

        for ptx_id, internal in internal_map.items():
            if ptx_id not in seen_ids:
                exceptions += 1
                self.session.add(
                    ReconciliationItem(
                        organization_id=organization_id,
                        run_id=run.id,
                        internal_transaction_id=internal.id,
                        provider_transaction_id=ptx_id,
                        internal_amount_minor=internal.amount_minor,
                        provider_amount_minor=0,
                        match_status="MISSING_EXTERNALLY",
                        difference_minor=internal.amount_minor,
                    )
                )

        run.records_processed = matched + exceptions
        run.matched_count = matched
        run.exception_count = exceptions
        await self.session.flush()
        return run

    async def get_finance_summary(self, organization_id: UUID) -> dict[str, Any]:
        succ_res = await self.session.execute(
            select(func.coalesce(func.sum(PaymentIntent.captured_amount_minor), 0)).where(
                PaymentIntent.organization_id == organization_id,
                PaymentIntent.status.in_(
                    [
                        PaymentIntentStatus.SUCCEEDED.value,
                        PaymentIntentStatus.PARTIALLY_REFUNDED.value,
                        PaymentIntentStatus.REFUNDED.value,
                    ]
                ),
            )
        )
        cash_res = await self.session.execute(
            select(func.coalesce(func.sum(CashCollection.amount_minor), 0)).where(
                CashCollection.organization_id == organization_id
            )
        )
        rfnd_res = await self.session.execute(
            select(func.coalesce(func.sum(Refund.amount_minor), 0)).where(
                Refund.organization_id == organization_id,
                Refund.status == RefundStatus.SUCCEEDED.value,
            )
        )
        collected = int(succ_res.scalar_one() or 0)
        cash_total = int(cash_res.scalar_one() or 0)
        refunded = int(rfnd_res.scalar_one() or 0)
        return {
            "total_collected_minor": collected,
            "cash_collected_minor": cash_total,
            "online_collected_minor": max(0, collected - cash_total),
            "refunded_minor": refunded,
            "net_collected_minor": max(0, collected - refunded),
            "currency_code": "INR",
        }
