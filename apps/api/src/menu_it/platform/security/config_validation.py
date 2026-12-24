"""Production configuration security validation (FCD-11 WP-01 / WP-02)."""

from typing import TYPE_CHECKING

if TYPE_CHECKING:
    from menu_it.core.config import Settings


class SecurityConfigurationError(Exception):
    """Raised when application configuration violates production security standards."""

    def __init__(self, violations: list[str]) -> None:
        self.violations = violations
        msg = (
            f"Production security configuration validation failed with {len(violations)} "
            f"violations: {'; '.join(violations)}"
        )
        super().__init__(msg)


class SecurityConfigValidator:
    """Validator that audits runtime settings against security baselines."""

    INSECURE_SECRET_SUBSTRINGS: tuple[str, ...] = (
        "dev-insecure",
        "insecure",
        "changeme",
        "change_me",
        "replace_me",
        "placeholder",
        "default_secret",
        "test_secret",
    )

    @classmethod
    def validate(cls, settings: "Settings") -> list[str]:
        """Validate settings and return a list of security violations."""
        violations: list[str] = []

        # 1. Debug mode in production
        if settings.app_debug:
            violations.append(
                "DEBUG mode must be disabled in production environment (app_debug=False)."
            )

        # 2. Secret Key strength
        secret = settings.auth_secret_key or ""
        if len(secret) < 32:
            violations.append(
                f"AUTH_SECRET_KEY too short ({len(secret)} chars); minimum required is 32 bytes."
            )
        secret_lower = secret.lower()
        if any(substr in secret_lower for substr in cls.INSECURE_SECRET_SUBSTRINGS):
            violations.append(
                "AUTH_SECRET_KEY contains known insecure development placeholder strings."
            )

        # 3. Cookie security in production
        if not settings.auth_cookie_secure:
            violations.append(
                "AUTH_COOKIE_SECURE must be True in production for HTTPS-only cookie transmission."
            )
        if settings.auth_cookie_samesite.lower() not in ("lax", "strict"):
            violations.append(
                f"AUTH_COOKIE_SAMESITE='{settings.auth_cookie_samesite}' is insecure; "
                "must be 'lax' or 'strict'."
            )

        # 4. CORS origins & public web base URL in production
        cors_origins = [o.strip() for o in settings.cors_origins_raw.split(",") if o.strip()]
        if "*" in cors_origins:
            violations.append(
                "CORS_ORIGINS contains wildcard '*' which is forbidden in production."
            )
        if not cors_origins:
            violations.append("CORS_ORIGINS must specify at least one HTTPS origin in production.")
        for origin in cors_origins:
            origin_lower = origin.lower()
            if origin != "*" and (
                not origin_lower.startswith("https://")
                or "localhost" in origin_lower
                or "127.0.0.1" in origin_lower
            ):
                violations.append(
                    f"CORS_ORIGINS entry '{origin}' must be a non-local HTTPS origin in production."
                )

        web_base = (settings.public_web_base_url or "").strip().lower()
        if (
            not web_base.startswith("https://")
            or "localhost" in web_base
            or "127.0.0.1" in web_base
        ):
            violations.append("PUBLIC_WEB_BASE_URL must be a non-local HTTPS URL in production.")

        if settings.integration_encryption_key:
            enc_key = settings.integration_encryption_key
            if len(enc_key) < 32 or any(
                substr in enc_key.lower() for substr in cls.INSECURE_SECRET_SUBSTRINGS
            ):
                violations.append(
                    "INTEGRATION_ENCRYPTION_KEY must be at least 32 characters and non-default."
                )

        # 5. Database credentials
        db_url_lower = settings.database_url.lower()
        if "change_this_local_password" in db_url_lower:
            violations.append(
                "DATABASE_URL uses the default development password 'change_this_local_password'."
            )

        # 6. JWT Algorithm integrity
        if settings.auth_jwt_algorithm.lower() == "none":
            violations.append("AUTH_JWT_ALGORITHM cannot be 'none'.")

        # 7. Payment gateway production safety
        if settings.payment_gateway_mode == "sandbox":
            violations.append(
                "PAYMENT_GATEWAY_MODE cannot be 'sandbox' in production; use 'live' or 'disabled'."
            )
        if settings.payment_gateway_mode == "live" and (
            not settings.razorpay_key_id or not settings.razorpay_key_secret
        ):
            violations.append(
                "RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET are required "
                "when PAYMENT_GATEWAY_MODE='live'."
            )
        webhook_secret = (settings.payment_webhook_secret or "").lower()
        if "change_in_prod" in webhook_secret or len(webhook_secret) < 16:
            violations.append(
                "PAYMENT_WEBHOOK_SECRET must be replaced with a strong random secret in production."
            )

        # 8. Storage & email backend completeness
        if settings.file_storage_backend == "s3" and not settings.file_storage_s3_bucket.strip():
            violations.append("FILE_STORAGE_S3_BUCKET is required when FILE_STORAGE_BACKEND='s3'.")
        if (
            settings.notification_email_enabled
            and settings.notification_email_provider == "smtp"
            and not settings.smtp_host.strip()
        ):
            violations.append(
                "SMTP_HOST is required when NOTIFICATION_EMAIL_PROVIDER='smtp' is enabled."
            )

        return violations


def validate_production_config(settings: "Settings") -> list[str]:
    """Audit settings and return any production security violations."""
    return SecurityConfigValidator.validate(settings)


def ensure_production_config(settings: "Settings") -> None:
    """Enforce production security configuration; raises SecurityConfigurationError if invalid."""
    if settings.app_env == "production":
        violations = validate_production_config(settings)
        if violations:
            raise SecurityConfigurationError(violations)
