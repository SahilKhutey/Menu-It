"""Concrete worker task implementations backed by DB, storage, email, and cache."""

import io
import logging
from datetime import UTC, datetime
from uuid import UUID

from PIL import Image, ImageOps
from sqlalchemy import select

from menu_it.core.config import get_settings
from menu_it.database.models.file import FileModel
from menu_it.database.models.menu import Menu
from menu_it.database.models.notification import NotificationModel
from menu_it.database.models.user import User
from menu_it.database.session import AsyncSessionFactory
from menu_it.platform.cache.keys import public_key
from menu_it.platform.files.infrastructure.s3_storage import build_file_storage
from menu_it.platform.notifications.infrastructure.email_adapter import build_email_provider

logger = logging.getLogger("menu_it.platform.jobs.tasks")


async def send_notification(
    ctx: dict,
    notification_id: str,
    organization_id: str | None,
    correlation_id: str,
) -> dict:
    """Load notification record and deliver via configured EmailProvider."""
    settings = get_settings()
    async with AsyncSessionFactory() as session:
        notif = await session.get(NotificationModel, UUID(notification_id))
        if notif is None:
            return {"status": "not_found", "notification_id": notification_id}
        user = await session.get(User, notif.recipient_user_id)
        if user is None:
            return {"status": "recipient_missing", "notification_id": notification_id}
        provider = build_email_provider(settings)
        ref = await provider.send_email(
            recipient=user.email,
            subject=notif.title,
            html_body=f"<p>{notif.body}</p>",
            text_body=notif.body,
            idempotency_key=f"notif-{notif.id}",
        )
        return {
            "status": "sent",
            "notification_id": notification_id,
            "provider_reference": ref,
            "processed_at": datetime.now(UTC).isoformat(),
        }


async def process_file(
    ctx: dict,
    file_id: str,
    organization_id: str | None,
    correlation_id: str,
) -> dict:
    """Pre-generate cached display and thumbnail image variants in storage."""
    settings = get_settings()
    storage = build_file_storage(settings)
    generated: list[str] = []
    async with AsyncSessionFactory() as session:
        rec = (
            await session.execute(select(FileModel).where(FileModel.id == UUID(file_id)))
        ).scalar_one_or_none()
        if rec is None:
            return {"status": "not_found", "file_id": file_id}
        if not rec.mime_type.startswith("image/"):
            return {"status": "skipped_non_image", "file_id": file_id}
        raw = (await storage.open(key=rec.storage_key)).read()
        for variant, max_size in (("display", (1200, 1200)), ("thumb", (400, 400))):
            variant_key = f".variants/{rec.id}_{variant}_{rec.checksum_sha256[:12]}"
            with Image.open(io.BytesIO(raw)) as opened:
                img = ImageOps.exif_transpose(opened)
                img.thumbnail(max_size, Image.Resampling.LANCZOS)
                out = io.BytesIO()
                fmt = (
                    "WEBP"
                    if rec.mime_type == "image/webp"
                    else "PNG"
                    if img.mode in {"RGBA", "LA"}
                    else "JPEG"
                )
                if fmt == "JPEG" and img.mode != "RGB":
                    img = img.convert("RGB")
                img.save(out, format=fmt)
                await storage.put(
                    key=variant_key,
                    content=io.BytesIO(out.getvalue()),
                    content_type=f"image/{fmt.lower()}",
                )
                generated.append(variant)
    return {"status": "processed", "file_id": file_id, "variants": generated}


async def rebuild_menu(
    ctx: dict,
    menu_id: str,
    organization_id: str,
    correlation_id: str,
) -> dict:
    """Invalidate public menu caches for the given menu's restaurant."""
    services = ctx.get("services")
    cache = getattr(services, "cache_service", None) if services else None
    async with AsyncSessionFactory() as session:
        menu = await session.get(Menu, UUID(menu_id))
        if menu is None:
            return {"status": "not_found", "menu_id": menu_id}
        if cache is not None:
            await cache.delete(public_key("storefront", str(menu.restaurant_id)))
            await cache.delete_pattern(f"menu-it:v1:public:*{menu.restaurant_id}*")
    logger.info(
        "Rebuilt cache for menu=%s org=%s corr=%s", menu_id, organization_id, correlation_id
    )
    return {"status": "rebuilt", "menu_id": menu_id}
