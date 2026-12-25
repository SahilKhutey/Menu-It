"""Shared URL builders for stored platform files."""

from uuid import UUID

VALID_IMAGE_VARIANTS = frozenset({"original", "display", "thumb"})


def public_file_content_url(
    file_id: UUID | str | None,
    *,
    variant: str = "display",
) -> str | None:
    """Return canonical public API path for a stored file asset."""
    if not file_id:
        return None
    suffix = (
        f"?variant={variant}" if variant in VALID_IMAGE_VARIANTS and variant != "original" else ""
    )
    return f"/api/v1/files/{file_id}/content{suffix}"
