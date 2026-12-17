"""Real Razorpay REST API payment provider adapter backed by httpx."""

from __future__ import annotations

import httpx

from menu_it.domain.payments.providers import (
    CreatePaymentRequest,
    ProviderPaymentResult,
    ProviderRefundResult,
)
from menu_it.domain.payments.rules import verify_hmac_sha256_signature


class RazorpayLiveAdapter:
    """Real Razorpay REST API adapter using HTTP Basic Auth and HMAC-SHA256 webhooks."""

    API_BASE = "https://api.razorpay.com/v1"

    def __init__(self, *, key_id: str, key_secret: str, webhook_secret: str) -> None:
        if not key_id or not key_secret:
            raise ValueError("RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET are required for live mode.")
        self.key_id = key_id
        self.key_secret = key_secret
        self.webhook_secret = webhook_secret

    async def create_payment(self, request: CreatePaymentRequest) -> ProviderPaymentResult:
        payload = {
            "amount": request.amount_minor,
            "currency": request.currency.upper(),
            "receipt": request.internal_payment_id[:40],
            "notes": {"order_id": request.order_id, "description": request.description[:200]},
        }
        async with httpx.AsyncClient(timeout=15.0) as client:
            resp = await client.post(
                f"{self.API_BASE}/orders",
                auth=(self.key_id, self.key_secret),
                json=payload,
            )
            resp.raise_for_status()
            data = resp.json()
        order_ref = str(data["id"])
        return ProviderPaymentResult(
            provider_payment_id=order_ref,
            provider_order_id=order_ref,
            checkout_url=None,
            status="pending",
            raw_reference=order_ref,
        )

    async def fetch_payment(self, provider_payment_id: str) -> ProviderPaymentResult:
        async with httpx.AsyncClient(timeout=15.0) as client:
            resp = await client.get(
                f"{self.API_BASE}/payments/{provider_payment_id}",
                auth=(self.key_id, self.key_secret),
            )
            resp.raise_for_status()
            data = resp.json()
        raw_status = str(data.get("status", "pending")).lower()
        normalized = "succeeded" if raw_status == "captured" else raw_status
        return ProviderPaymentResult(
            provider_payment_id=str(data.get("id", provider_payment_id)),
            provider_order_id=data.get("order_id"),
            checkout_url=None,
            status=normalized,
            raw_reference=str(data.get("id", provider_payment_id)),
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
        async with httpx.AsyncClient(timeout=15.0) as client:
            resp = await client.post(
                f"{self.API_BASE}/payments/{provider_payment_id}/refund",
                auth=(self.key_id, self.key_secret),
                headers={"X-Refund-Idempotency": idempotency_key},
                json={"amount": amount_minor},
            )
            resp.raise_for_status()
            data = resp.json()
        raw_status = str(data.get("status", "pending")).lower()
        return ProviderRefundResult(
            provider_refund_id=str(data["id"]),
            status="succeeded" if raw_status in {"processed", "succeeded"} else raw_status,
        )
