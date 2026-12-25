"""Email provider protocol and channel adapter (FCD-09 WP-03)."""

import asyncio
import logging
import smtplib
from dataclasses import dataclass
from email.message import EmailMessage
from typing import TYPE_CHECKING, Protocol, runtime_checkable
from uuid import uuid4

if TYPE_CHECKING:
    from menu_it.core.config import Settings

from menu_it.platform.notifications.application.renderer import TemplateRenderer
from menu_it.platform.notifications.domain.contracts import (
    NotificationMessage,
    NotificationResult,
    NotificationStatus,
)

logger = logging.getLogger("menu_it.platform.notifications.email")


@runtime_checkable
class EmailProvider(Protocol):
    """Protocol for sending raw emails through an underlying transport."""

    async def send_email(
        self,
        *,
        recipient: str,
        subject: str,
        html_body: str,
        text_body: str,
        idempotency_key: str,
    ) -> str | None:
        """Deliver email and return provider message reference ID."""
        ...


@dataclass(frozen=True)
class SentEmailRecord:
    recipient: str
    subject: str
    html_body: str
    text_body: str
    idempotency_key: str
    reference_id: str


class InMemoryEmailProvider:
    """Test double recording sent emails in memory."""

    def __init__(self) -> None:
        self.sent: list[SentEmailRecord] = []
        self.should_fail: bool = False
        self.fail_error: str = "Simulated email provider failure"

    async def send_email(
        self,
        *,
        recipient: str,
        subject: str,
        html_body: str,
        text_body: str,
        idempotency_key: str,
    ) -> str | None:
        if self.should_fail:
            raise RuntimeError(self.fail_error)
        ref = f"mem-{uuid4().hex[:12]}"
        self.sent.append(
            SentEmailRecord(
                recipient=recipient,
                subject=subject,
                html_body=html_body,
                text_body=text_body,
                idempotency_key=idempotency_key,
                reference_id=ref,
            )
        )
        return ref


class ConsoleEmailProvider:
    """Development provider logging emails to console."""

    async def send_email(
        self,
        *,
        recipient: str,
        subject: str,
        html_body: str,
        text_body: str,
        idempotency_key: str,
    ) -> str | None:
        ref = f"console-{uuid4().hex[:12]}"
        logger.info(
            "EMAIL_DISPATCH [idempotency=%s, ref=%s] -> To: %s | Subject: %s\nText:\n%s",
            idempotency_key,
            ref,
            recipient,
            subject,
            text_body,
        )
        return ref


class SmtpEmailProvider:
    """Real SMTP email delivery provider using stdlib smtplib via thread executor."""

    def __init__(
        self,
        *,
        host: str,
        port: int = 587,
        from_email: str,
        username: str | None = None,
        password: str | None = None,
        use_tls: bool = True,
        use_ssl: bool = False,
        timeout: float = 10.0,
    ) -> None:
        if not host.strip():
            raise ValueError("SMTP_HOST must be configured when using 'smtp' email provider.")
        self.host = host.strip()
        self.port = port
        self.from_email = from_email
        self.username = username
        self.password = password
        self.use_tls = use_tls
        self.use_ssl = use_ssl
        self.timeout = timeout

    async def send_email(
        self,
        *,
        recipient: str,
        subject: str,
        html_body: str,
        text_body: str,
        idempotency_key: str,
    ) -> str | None:
        msg = EmailMessage()
        msg["From"] = self.from_email
        msg["To"] = recipient
        msg["Subject"] = subject
        msg["X-Idempotency-Key"] = idempotency_key
        msg.set_content(text_body)
        if html_body:
            msg.add_alternative(html_body, subtype="html")

        ref = f"smtp-{uuid4().hex[:12]}"

        def _send() -> None:
            if self.use_ssl:
                with smtplib.SMTP_SSL(self.host, self.port, timeout=self.timeout) as server:
                    if self.username and self.password:
                        server.login(self.username, self.password)
                    server.send_message(msg)
            else:
                with smtplib.SMTP(self.host, self.port, timeout=self.timeout) as server:
                    server.ehlo()
                    if self.use_tls:
                        server.starttls()
                        server.ehlo()
                    if self.username and self.password:
                        server.login(self.username, self.password)
                    server.send_message(msg)

        await asyncio.to_thread(_send)
        return ref


def build_email_provider(settings: "Settings") -> EmailProvider:
    """Build configured email provider without silently faking SMTP delivery."""
    if settings.notification_email_provider == "smtp" and settings.notification_email_enabled:
        return SmtpEmailProvider(
            host=settings.smtp_host,
            port=settings.smtp_port,
            from_email=settings.notification_default_from,
            username=settings.smtp_username,
            password=settings.smtp_password,
            use_tls=settings.smtp_use_tls,
            use_ssl=settings.smtp_use_ssl,
            timeout=settings.smtp_timeout_seconds,
        )
    if settings.notification_email_provider == "memory":
        return InMemoryEmailProvider()
    return ConsoleEmailProvider()


class EmailNotificationAdapter:
    """Renders approved email templates and dispatches via configured EmailProvider."""

    def __init__(self, provider: EmailProvider, renderer: TemplateRenderer | None = None) -> None:
        self.provider = provider
        self.renderer = renderer or TemplateRenderer()

    async def send(self, message: NotificationMessage) -> NotificationResult:
        try:
            subject, html_body, text_body = self.renderer.render_email(
                template_id=message.template_id,
                variables=message.variables,
                locale=message.locale,
            )
            ref = await self.provider.send_email(
                recipient=message.recipient,
                subject=subject,
                html_body=html_body,
                text_body=text_body,
                idempotency_key=message.idempotency_key,
            )
            return NotificationResult(
                provider_reference=ref,
                accepted=True,
                status=NotificationStatus.SENT,
            )
        except Exception as exc:
            logger.error("Failed to send email notification %s: %s", message.notification_id, exc)
            return NotificationResult(
                provider_reference=None,
                accepted=False,
                status=NotificationStatus.FAILED,
                error=str(exc),
            )
