"""Symmetric Fernet secret encryption helper for stored integration credentials."""

from __future__ import annotations

import base64
import hashlib
import json
from typing import Any

from cryptography.fernet import Fernet

from menu_it.core.config import get_settings

_ENCRYPTED_PREFIX = "enc:v1:"


def _get_fernet() -> Fernet:
    cfg = get_settings()
    raw_key = cfg.integration_encryption_key or cfg.auth_secret_key
    digest = hashlib.sha256(raw_key.encode("utf-8")).digest()
    fernet_key = base64.urlsafe_b64encode(digest)
    return Fernet(fernet_key)


def encrypt_credentials(credentials: dict[str, Any]) -> str:
    """Encrypt a credentials mapping into a portable Fernet token string."""
    serialized = json.dumps(credentials, sort_keys=True).encode("utf-8")
    token = _get_fernet().encrypt(serialized).decode("ascii")
    return f"{_ENCRYPTED_PREFIX}{token}"


def decrypt_credentials(stored: str) -> dict[str, Any]:
    """Decrypt a Fernet-encrypted credentials string."""
    if not stored.startswith(_ENCRYPTED_PREFIX):
        return {}
    token = stored[len(_ENCRYPTED_PREFIX) :].encode("ascii")
    raw = _get_fernet().decrypt(token).decode("utf-8")
    data = json.loads(raw)
    return data if isinstance(data, dict) else {}
