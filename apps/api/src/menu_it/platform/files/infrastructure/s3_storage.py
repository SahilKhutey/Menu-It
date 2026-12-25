"""S3-compatible object storage adapter using boto3 (FCD-09 WP-02)."""

import asyncio
import hashlib
import io
from typing import TYPE_CHECKING, BinaryIO

import boto3
from botocore.exceptions import ClientError

from menu_it.platform.files.domain.storage import FileStorage, StoredObject
from menu_it.platform.files.infrastructure.local_storage import LocalFileStorage

if TYPE_CHECKING:
    from menu_it.core.config import Settings


class S3FileStorage:
    """Stores files in an S3 or S3-compatible object store (MinIO, R2, etc.)."""

    def __init__(
        self,
        *,
        bucket: str,
        region: str = "ap-south-1",
        endpoint_url: str | None = None,
        access_key: str | None = None,
        secret_key: str | None = None,
    ) -> None:
        if not bucket.strip():
            raise ValueError("FILE_STORAGE_S3_BUCKET must be configured when using 's3' backend.")
        self.bucket = bucket.strip()
        kwargs: dict[str, str] = {"region_name": region}
        if endpoint_url:
            kwargs["endpoint_url"] = endpoint_url
        if access_key and secret_key:
            kwargs["aws_access_key_id"] = access_key
            kwargs["aws_secret_access_key"] = secret_key
        self._client = boto3.client("s3", **kwargs)

    @staticmethod
    def _clean_key(key: str) -> str:
        clean = key.lstrip("/").lstrip("\\")
        if ".." in clean.split("/"):
            raise ValueError(f"Storage key '{key}' contains invalid path traversal segment.")
        return clean

    async def put(
        self,
        *,
        key: str,
        content: BinaryIO,
        content_type: str,
    ) -> StoredObject:
        clean = self._clean_key(key)
        data = content.read()
        checksum = hashlib.sha256(data).hexdigest()

        def _upload() -> None:
            self._client.put_object(
                Bucket=self.bucket,
                Key=clean,
                Body=data,
                ContentType=content_type,
            )

        await asyncio.to_thread(_upload)
        return StoredObject(
            storage_key=clean,
            size_bytes=len(data),
            checksum_sha256=checksum,
        )

    async def open(self, *, key: str) -> BinaryIO:
        clean = self._clean_key(key)

        def _download() -> bytes:
            try:
                resp = self._client.get_object(Bucket=self.bucket, Key=clean)
                return bytes(resp["Body"].read())
            except ClientError as exc:
                code = exc.response.get("Error", {}).get("Code", "")
                if code in {"NoSuchKey", "404", "NotFound"}:
                    raise FileNotFoundError(f"Object with key '{key}' does not exist.") from exc
                raise

        return io.BytesIO(await asyncio.to_thread(_download))

    async def delete(self, *, key: str) -> None:
        clean = self._clean_key(key)

        def _delete() -> None:
            self._client.delete_object(Bucket=self.bucket, Key=clean)

        await asyncio.to_thread(_delete)

    async def exists(self, *, key: str) -> bool:
        clean = self._clean_key(key)

        def _head() -> bool:
            try:
                self._client.head_object(Bucket=self.bucket, Key=clean)
                return True
            except ClientError as exc:
                code = exc.response.get("Error", {}).get("Code", "")
                if code in {"NoSuchKey", "404", "NotFound"}:
                    return False
                raise

        return await asyncio.to_thread(_head)


def build_file_storage(settings: "Settings") -> FileStorage:
    """Instantiate configured FileStorage backend without silently falling back."""
    if settings.file_storage_backend == "s3":
        return S3FileStorage(
            bucket=settings.file_storage_s3_bucket,
            region=settings.file_storage_s3_region,
            endpoint_url=settings.file_storage_s3_endpoint_url,
            access_key=settings.file_storage_s3_access_key,
            secret_key=settings.file_storage_s3_secret_key,
        )
    return LocalFileStorage(root=settings.file_storage_root)
