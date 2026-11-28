"""Organization legal and business profile database model (P03-02)."""

import enum
import uuid

from sqlalchemy import Enum, ForeignKey, String
from sqlalchemy.orm import Mapped, mapped_column

from menu_it.database.base import Base
from menu_it.database.models.mixins import TimestampMixin, UUIDPrimaryKeyMixin


class OrganizationVerificationStatus(str, enum.Enum):
    """Verification lifecycle status of an organization's legal profile."""

    UNVERIFIED = "unverified"
    PENDING_REVIEW = "pending_review"
    VERIFIED = "verified"
    REJECTED = "rejected"


class OrganizationProfile(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    """Legal, tax, and contact profile linked 1:1 with an Organization."""

    __tablename__ = "organization_profiles"

    organization_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("organizations.id", ondelete="CASCADE"),
        nullable=False,
        unique=True,
        index=True,
    )
    legal_name: Mapped[str | None] = mapped_column(String(250), nullable=True)
    business_type: Mapped[str | None] = mapped_column(String(80), nullable=True)
    registration_number: Mapped[str | None] = mapped_column(String(100), nullable=True)
    tax_identifier: Mapped[str | None] = mapped_column(String(100), nullable=True)
    contact_email: Mapped[str | None] = mapped_column(String(320), nullable=True)
    contact_phone: Mapped[str | None] = mapped_column(String(30), nullable=True)
    website: Mapped[str | None] = mapped_column(String(500), nullable=True)
    address_line_1: Mapped[str | None] = mapped_column(String(250), nullable=True)
    address_line_2: Mapped[str | None] = mapped_column(String(250), nullable=True)
    city: Mapped[str | None] = mapped_column(String(120), nullable=True)
    state_region: Mapped[str | None] = mapped_column(String(120), nullable=True)
    postal_code: Mapped[str | None] = mapped_column(String(30), nullable=True)
    country_code: Mapped[str] = mapped_column(String(2), nullable=False, default="IN")
    verification_status: Mapped[OrganizationVerificationStatus] = mapped_column(
        Enum(
            OrganizationVerificationStatus,
            name="organization_verification_status",
            native_enum=False,
        ),
        nullable=False,
        default=OrganizationVerificationStatus.UNVERIFIED,
    )
