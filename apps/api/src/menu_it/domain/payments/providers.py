"""Provider-neutral PaymentProvider protocol and pure-domain sandbox/cash adapters."""

from __future__ import annotations

import secrets
from dataclasses import dataclass
from typing import Protocol

from menu_it.domain.payments.rules import verify_hmac_sha256_signature


@dataclass(frozen=True)
class CreatePaymentRequest:
    internal_payment_id: str
    order_id: str
    amount_minor: int
    currency: str
    description: str
    return_url: str


@dataclass(frozen=True)
class ProviderPaymentResult:
    provider_payment_id: str
    provider_order_id: str | None
    checkout_url: str | None
    status: str
    raw_reference: str | None = None


@dataclass(frozen=True)
class ProviderRefundResult:
    provider_refund_id: str
    status: str


class PaymentProvider(Protocol):
    async def create_payment(self, request: CreatePaymentRequest) -> ProviderPaymentResult: ...

    async def fetch_payment(self, provider_payment_id: str) -> ProviderPaymentResult: ...

    async def verify_webhook(self, raw_body: bytes, headers: dict[str, str]) -> bool: ...

    async def create_refund(
        self, provider_payment_id: str, amount_minor: int, idempotency_key: str
    ) -> ProviderRefundResult: ...


class RazorpaySandboxAdapter:
    """Sandbox-safe Razorpay provider adapter with HMAC-SHA256 webhook verification."""

    def __init__(self, webhook_secret: str) -> None:
        self.webhook_secret = webhook_secret

    async def create_payment(self, request: CreatePaymentRequest) -> ProviderPaymentResult:
        order_ref = f"order_rzp_{secrets.token_hex(6)}"
        pay_ref = f"pay_rzp_{secrets.token_hex(6)}"
        return ProviderPaymentResult(
            provider_payment_id=pay_ref,
            provider_order_id=order_ref,
            checkout_url=f"https://checkout.razorpay.com/v1/checkout?order_id={order_ref}",
            status="pending",
            raw_reference=order_ref,
        )

    async def fetch_payment(self, provider_payment_id: str) -> ProviderPaymentResult:
        """Sandbox payments stay pending until a signed webhook or staff capture confirms them."""
        return ProviderPaymentResult(
            provider_payment_id=provider_payment_id,
            provider_order_id=None,
            checkout_url=None,
            status="pending",
            raw_reference=provider_payment_id,
        )

    async def verify_webhook(self, raw_body: bytes, headers: dict[str, str]) -> bool:
        sig = headers.get("x-razorpay-signature") or headers.get("x-webhook-signature")
        return verify_hmac_sha256_signature(
            raw_body=raw_body,
            signature_header=sig,
            secret=self.webhook_secret,
        )

    async def create_refund(
        self, provider_payment_id: str, amount_minor: int, idempotency_key: str
    ) -> ProviderRefundResult:
        return ProviderRefundResult(
            provider_refund_id=f"rfnd_rzp_{secrets.token_hex(6)}",
            status="succeeded",
        )


class CashAdapter:
    """Internal cash collection adapter (never auto-succeeds without staff confirmation)."""

    async def create_payment(self, request: CreatePaymentRequest) -> ProviderPaymentResult:
        return ProviderPaymentResult(
            provider_payment_id=f"cash_{secrets.token_hex(6)}",
            provider_order_id=None,
            checkout_url=None,
            status="pending",
        )

    async def fetch_payment(self, provider_payment_id: str) -> ProviderPaymentResult:
        return ProviderPaymentResult(
            provider_payment_id=provider_payment_id,
            provider_order_id=None,
            checkout_url=None,
            status="pending",
        )

    async def verify_webhook(self, raw_body: bytes, headers: dict[str, str]) -> bool:
        return False

    async def create_refund(
        self, provider_payment_id: str, amount_minor: int, idempotency_key: str
    ) -> ProviderRefundResult:
        return ProviderRefundResult(
            provider_refund_id=f"cash_rfnd_{secrets.token_hex(6)}",
            status="succeeded",
        )
