"""Real Razorpay REST API payment provider adapter backed by httpx."""

from __future__ import annotations

from urllib.parse import urlparse

import httpx

from menu_it.domain.payments.providers import (
    CreatePaymentRequest,
    ProviderPaymentResult,
    ProviderRefundResult,
)
from menu_it.domain.payments.rules import verify_hmac_sha256_signature


class RazorpayLiveAdapter:
    """Real Razorpay REST API adapter using Payment Links, Basic Auth & HMAC-SHA256 webhooks."""

    API_BASE = "https://api.razorpay.com/v1"

    def __init__(self, *, key_id: str, key_secret: str, webhook_secret: str) -> None:
        if not key_id or not key_secret:
            raise ValueError("RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET are required for live mode.")
        self.key_id = key_id
        self.key_secret = key_secret
        self.webhook_secret = webhook_secret

    async def create_payment(self, request: CreatePaymentRequest) -> ProviderPaymentResult:
        """Create a hosted Razorpay Payment Link so diners can complete checkout via short_url."""
        payload: dict[str, object] = {
            "amount": request.amount_minor,
            "currency": request.currency.upper(),
            "accept_partial": False,
            "reference_id": request.internal_payment_id[:40],
            "description": (request.description or "Menu-It Order")[:200],
            "notes": {
                "internal_payment_id": request.internal_payment_id,
                "order_id": request.order_id,
            },
        }
        parsed_return = urlparse(request.return_url or "")
        if parsed_return.scheme == "https" and parsed_return.netloc:
            payload["callback_url"] = request.return_url
            payload["callback_method"] = "get"

        async with httpx.AsyncClient(timeout=15.0) as client:
            resp = await client.post(
                f"{self.API_BASE}/payment_links",
                auth=(self.key_id, self.key_secret),
                json=payload,
            )
            resp.raise_for_status()
            data = resp.json()
        link_ref = str(data["id"])
        checkout_url = data.get("short_url")
        return ProviderPaymentResult(
            provider_payment_id=link_ref,
            provider_order_id=link_ref,
            checkout_url=str(checkout_url) if checkout_url else None,
            status="pending",
            raw_reference=link_ref,
        )

    async def fetch_payment(self, provider_payment_id: str) -> ProviderPaymentResult:
        is_payment_link = provider_payment_id.startswith("plink_")
        endpoint = (
            f"{self.API_BASE}/payment_links/{provider_payment_id}"
            if is_payment_link
            else f"{self.API_BASE}/payments/{provider_payment_id}"
        )
        async with httpx.AsyncClient(timeout=15.0) as client:
            resp = await client.get(endpoint, auth=(self.key_id, self.key_secret))
            resp.raise_for_status()
            data = resp.json()

        raw_status = str(data.get("status", "pending")).lower()
        if is_payment_link:
            normalized = "succeeded" if raw_status == "paid" else raw_status
            link_payments = data.get("payments")
            resolved_payment_id = provider_payment_id
            if isinstance(link_payments, list) and link_payments:
                captured = next(
                    (
                        item
                        for item in link_payments
                        if isinstance(item, dict)
                        and str(item.get("status", "")).lower() == "captured"
                        and item.get("payment_id")
                    ),
                    None,
                )
                chosen = captured or next(
                    (
                        item
                        for item in reversed(link_payments)
                        if isinstance(item, dict) and item.get("payment_id")
                    ),
                    None,
                )
                if chosen is not None:
                    resolved_payment_id = str(chosen["payment_id"])
            return ProviderPaymentResult(
                provider_payment_id=resolved_payment_id,
                provider_order_id=str(data.get("id", provider_payment_id)),
                checkout_url=str(data["short_url"]) if data.get("short_url") else None,
                status=normalized,
                raw_reference=str(data.get("id", provider_payment_id)),
            )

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
