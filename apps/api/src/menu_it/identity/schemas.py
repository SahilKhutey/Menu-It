"""Identity Pydantic response and update schemas (FCD-05 §7.2)."""

from datetime import datetime
from uuid import UUID

from pydantic import BaseModel, ConfigDict, EmailStr, Field

from menu_it.database.models.user import UserStatus


class UserResponse(BaseModel):
    """Safe user profile response omitting credentials and security tokens."""

    model_config = ConfigDict(from_attributes=True)

    id: UUID
    email: EmailStr
    display_name: str
    email_verified: bool
    status: UserStatus
    created_at: datetime
    updated_at: datetime


class UserProfileUpdateRequest(BaseModel):
    """Permitted fields for user profile updates."""

    display_name: str | None = Field(
        default=None,
        min_length=2,
        max_length=160,
    )


class ExtendedUserProfileResponse(BaseModel):
    """Extended user profile including personal preferences (P02-08)."""

    model_config = ConfigDict(from_attributes=True)

    user_id: UUID
    email: EmailStr
    display_name: str
    email_verified: bool
    status: UserStatus
    first_name: str | None = None
    last_name: str | None = None
    phone_number: str | None = None
    avatar_url: str | None = None
    timezone: str = "UTC"
    locale: str = "en-US"
    created_at: datetime
    updated_at: datetime


class ExtendedUserProfileUpdateRequest(BaseModel):
    """Permitted personal and preference fields for profile updates."""

    display_name: str | None = Field(default=None, min_length=2, max_length=160)
    first_name: str | None = Field(default=None, max_length=100)
    last_name: str | None = Field(default=None, max_length=100)
    phone_number: str | None = Field(default=None, max_length=32)
    avatar_url: str | None = Field(default=None, max_length=512)
    timezone: str | None = Field(default=None, min_length=1, max_length=64)
    locale: str | None = Field(default=None, min_length=2, max_length=16)
