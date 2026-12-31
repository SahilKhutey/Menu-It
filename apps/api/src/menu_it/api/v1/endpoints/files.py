"""File management REST API endpoints (FCD-09 WP-02)."""

import asyncio
import io
import logging
import re
from datetime import datetime
from typing import Annotated, Literal
from uuid import UUID

from fastapi import (
    APIRouter,
    Depends,
    File,
    Form,
    Header,
    HTTPException,
    Query,
    Response,
    UploadFile,
    status,
)
from PIL import Image, ImageOps
from pydantic import BaseModel, ConfigDict
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from menu_it.api.dependencies.authentication import (
    get_authenticated_principal,
    get_optional_principal,
)
from menu_it.api.dependencies.tenant import get_optional_organization_id
from menu_it.api.schemas.common import APIResponse, ResponseMeta
from menu_it.auth.principal import AuthenticatedPrincipal
from menu_it.core.config import get_settings
from menu_it.database.models.organization_membership import (
    MembershipStatus,
    OrganizationMembership,
)
from menu_it.database.session import get_db_session
from menu_it.platform.files.application.service import (
    FileAccessDeniedError,
    FileNotFoundException,
    FileService,
)
from menu_it.platform.files.application.validation import FileValidationError
from menu_it.platform.files.dependencies import get_file_service
from menu_it.platform.files.domain.models import FileMetadata, FileVisibility
from menu_it.platform.files.urls import public_file_content_url

router = APIRouter(
    prefix="/files",
    tags=["Files"],
)

logger = logging.getLogger(__name__)
_IMAGE_VARIANT_SIZES: dict[str, tuple[int, int]] = {
    "display": (1200, 1200),
    "thumb": (360, 360),
}


class FileResponseData(BaseModel):
    """File metadata transport representation (excluding internal storage paths)."""

    model_config = ConfigDict(extra="forbid")

    id: UUID
    filename: str
    mime_type: str
    size_bytes: int
    visibility: str
    status: str
    created_at: datetime
    content_url: str | None = None
    thumbnail_url: str | None = None


def _to_file_response_data(metadata: FileMetadata) -> FileResponseData:
    return FileResponseData(
        id=metadata.id,
        filename=metadata.original_filename,
        mime_type=metadata.mime_type,
        size_bytes=metadata.size_bytes,
        visibility=str(metadata.visibility),
        status=str(metadata.status),
        created_at=metadata.created_at,
        content_url=public_file_content_url(metadata.id, variant="display"),
        thumbnail_url=public_file_content_url(metadata.id, variant="thumb"),
    )


async def _resolve_authorized_org_id(
    session: AsyncSession,
    principal: AuthenticatedPrincipal | None,
    organization_id: UUID | None,
) -> UUID | None:
    if principal is None or organization_id is None:
        return None
    res = await session.execute(
        select(OrganizationMembership.id).where(
            OrganizationMembership.organization_id == organization_id,
            OrganizationMembership.user_id == principal.user_id,
            OrganizationMembership.status == MembershipStatus.ACTIVE,
        )
    )
    if res.scalar_one_or_none() is None:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Access to requested organization is forbidden.",
        )
    return organization_id


def _render_image_variant(raw_bytes: bytes, mime_type: str, variant: str) -> tuple[bytes, str]:
    max_size = _IMAGE_VARIANT_SIZES.get(variant)
    if max_size is None or not mime_type.startswith("image/"):
        return raw_bytes, mime_type
    try:
        with Image.open(io.BytesIO(raw_bytes)) as opened:
            image = ImageOps.exif_transpose(opened)
            image.thumbnail(max_size, Image.Resampling.LANCZOS)
            out = io.BytesIO()
            has_alpha = image.mode in {"RGBA", "LA"} or (
                image.mode == "P" and "transparency" in image.info
            )
            if mime_type == "image/webp":
                image.save(out, format="WEBP", quality=85, method=4)
                return out.getvalue(), "image/webp"
            if mime_type == "image/png" or has_alpha:
                image.save(out, format="PNG", optimize=True)
                return out.getvalue(), "image/png"
            if image.mode != "RGB":
                image = image.convert("RGB")
            image.save(out, format="JPEG", quality=85, optimize=True)
            return out.getvalue(), "image/jpeg"
    except Exception as exc:
        logger.warning("Image variant '%s' rendering failed: %s", variant, exc)
        return raw_bytes, mime_type


@router.post(
    "",
    response_model=APIResponse[FileResponseData],
    status_code=status.HTTP_201_CREATED,
    summary="Upload File",
)
async def upload_file(
    file: Annotated[UploadFile, File(description="File binary to upload")],
    service: Annotated[FileService, Depends(get_file_service)],
    principal: Annotated[AuthenticatedPrincipal, Depends(get_authenticated_principal)],
    session: Annotated[AsyncSession, Depends(get_db_session)],
    visibility: Annotated[FileVisibility, Form()] = FileVisibility.TENANT_PRIVATE,
    organization_id: Annotated[UUID | None, Depends(get_optional_organization_id)] = None,
    x_request_id: Annotated[str | None, Header(alias="X-Request-ID")] = None,
) -> APIResponse[FileResponseData]:
    """Upload a file securely with MIME verification, size checks, and tenant isolation."""
    effective_org_id = await _resolve_authorized_org_id(session, principal, organization_id)
    if visibility == FileVisibility.TENANT_PRIVATE and effective_org_id is None:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            detail="Organization ID is required for tenant-private file uploads.",
        )
    max_bytes = get_settings().file_max_upload_bytes
    content = await file.read(max_bytes + 1)
    if len(content) > max_bytes:
        raise HTTPException(
            status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
            detail=f"File exceeds maximum allowed size of {max_bytes} bytes.",
        )
    original_filename = file.filename or "uploaded-file"

    try:
        metadata = await service.upload(
            content=content,
            original_filename=original_filename,
            organization_id=effective_org_id,
            uploaded_by=principal.user_id,
            visibility=visibility,
            correlation_id=x_request_id,
        )
        await session.commit()
    except FileValidationError as exc:
        await session.rollback()
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            detail=str(exc),
        ) from exc

    return APIResponse(
        success=True,
        data=_to_file_response_data(metadata),
        meta=ResponseMeta(request_id=x_request_id or str(metadata.id)),
    )


@router.get(
    "/{file_id}",
    response_model=APIResponse[FileResponseData],
    summary="Get File Metadata",
)
async def get_file_metadata(
    file_id: UUID,
    service: Annotated[FileService, Depends(get_file_service)],
    session: Annotated[AsyncSession, Depends(get_db_session)],
    principal: Annotated[AuthenticatedPrincipal | None, Depends(get_optional_principal)] = None,
    organization_id: Annotated[UUID | None, Depends(get_optional_organization_id)] = None,
    x_request_id: Annotated[str | None, Header(alias="X-Request-ID")] = None,
) -> APIResponse[FileResponseData]:
    """Retrieve authorized file metadata."""
    effective_org_id = await _resolve_authorized_org_id(session, principal, organization_id)
    user_id = principal.user_id if principal else None
    try:
        metadata = await service.get_metadata(
            file_id=file_id,
            current_org_id=effective_org_id,
            current_user_id=user_id,
        )
    except FileNotFoundException as exc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(exc)) from exc
    except FileAccessDeniedError as exc:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail=str(exc)) from exc

    return APIResponse(
        success=True,
        data=_to_file_response_data(metadata),
        meta=ResponseMeta(request_id=x_request_id or str(metadata.id)),
    )


@router.get(
    "/{file_id}/content",
    summary="Download File Content",
)
async def get_file_content(
    file_id: UUID,
    service: Annotated[FileService, Depends(get_file_service)],
    session: Annotated[AsyncSession, Depends(get_db_session)],
    variant: Annotated[Literal["original", "display", "thumb"], Query()] = "original",
    principal: Annotated[AuthenticatedPrincipal | None, Depends(get_optional_principal)] = None,
    organization_id: Annotated[UUID | None, Depends(get_optional_organization_id)] = None,
) -> Response:
    """Stream authorized file binary content or optimized image variant."""
    effective_org_id = await _resolve_authorized_org_id(session, principal, organization_id)
    user_id = principal.user_id if principal else None
    try:
        metadata, stream = await service.get_content(
            file_id=file_id,
            current_org_id=effective_org_id,
            current_user_id=user_id,
        )
    except FileNotFoundException as exc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(exc)) from exc
    except FileAccessDeniedError as exc:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail=str(exc)) from exc

    try:
        raw_bytes = stream.read()
    finally:
        if hasattr(stream, "close"):
            stream.close()
    body_bytes, media_type = raw_bytes, metadata.mime_type
    if variant in _IMAGE_VARIANT_SIZES and metadata.mime_type.startswith("image/"):
        variant_key = f".variants/{metadata.id}_{variant}_{metadata.checksum_sha256[:12]}"
        try:
            if await service.storage.exists(key=variant_key):
                cached_stream = await service.storage.open(key=variant_key)
                try:
                    body_bytes = cached_stream.read()
                finally:
                    if hasattr(cached_stream, "close"):
                        cached_stream.close()
                if body_bytes.startswith(b"\x89PNG\r\n\x1a\n"):
                    media_type = "image/png"
                elif body_bytes.startswith(b"\xff\xd8\xff"):
                    media_type = "image/jpeg"
                elif body_bytes.startswith(b"RIFF") and body_bytes[8:12] == b"WEBP":
                    media_type = "image/webp"
            else:
                body_bytes, media_type = await asyncio.to_thread(
                    _render_image_variant, raw_bytes, metadata.mime_type, variant
                )
                await service.storage.put(
                    key=variant_key,
                    content=io.BytesIO(body_bytes),
                    content_type=media_type,
                )
        except Exception as exc:
            logger.warning("Variant cache fallback for %s: %s", variant_key, exc)
            body_bytes, media_type = await asyncio.to_thread(
                _render_image_variant, raw_bytes, metadata.mime_type, variant
            )
    is_public = metadata.visibility == FileVisibility.PUBLIC
    cache_control = "public, max-age=86400" if is_public else "private, no-store"
    safe_filename = (
        re.sub(r"[^A-Za-z0-9._-]+", "_", metadata.original_filename).strip("_") or "file"
    )
    response_headers = {
        "Content-Disposition": f'inline; filename="{safe_filename}"',
        "Content-Length": str(len(body_bytes)),
        "Cache-Control": cache_control,
        "X-Content-Type-Options": "nosniff",
    }
    if is_public:
        response_headers["Cross-Origin-Resource-Policy"] = "cross-origin"
    return Response(
        content=body_bytes,
        media_type=media_type,
        headers=response_headers,
    )


@router.delete(
    "/{file_id}",
    response_model=APIResponse[dict[str, str]],
    summary="Delete File",
)
async def delete_file(
    file_id: UUID,
    service: Annotated[FileService, Depends(get_file_service)],
    principal: Annotated[AuthenticatedPrincipal, Depends(get_authenticated_principal)],
    session: Annotated[AsyncSession, Depends(get_db_session)],
    organization_id: Annotated[UUID | None, Depends(get_optional_organization_id)] = None,
    x_request_id: Annotated[str | None, Header(alias="X-Request-ID")] = None,
) -> APIResponse[dict[str, str]]:
    """Mark a file as deleted and purge cached display/thumb image variants post-commit."""
    effective_org_id = await _resolve_authorized_org_id(session, principal, organization_id)
    try:
        metadata = await service.delete_file(
            file_id=file_id,
            current_org_id=effective_org_id,
            current_user_id=principal.user_id,
            correlation_id=x_request_id,
        )
        await session.commit()
    except FileNotFoundException as exc:
        await session.rollback()
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(exc)) from exc
    except FileAccessDeniedError as exc:
        await session.rollback()
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail=str(exc)) from exc

    if metadata.mime_type.startswith("image/"):
        for variant_name in _IMAGE_VARIANT_SIZES:
            variant_key = f".variants/{metadata.id}_{variant_name}_{metadata.checksum_sha256[:12]}"
            try:
                if await service.storage.exists(key=variant_key):
                    await service.storage.delete(key=variant_key)
            except Exception as exc:
                logger.warning("Failed to delete cached variant %s: %s", variant_key, exc)

    return APIResponse(
        success=True,
        data={"status": "deleted", "id": str(file_id)},
        meta=ResponseMeta(request_id=x_request_id or str(file_id)),
    )
