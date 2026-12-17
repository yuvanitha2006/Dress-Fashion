from pydantic import EmailStr, Field, field_validator

from app.schemas.auth import normalize_indian_mobile
from app.schemas.common import ORMModel


class UserUpdate(ORMModel):
    full_name: str | None = Field(default=None, min_length=2, max_length=160)
    email: EmailStr | None = None
    mobile: str | None = Field(default=None, min_length=10, max_length=20)

    @field_validator('full_name')
    @classmethod
    def clean_name(cls, value: str | None) -> str | None:
        return ' '.join(value.split()) if value is not None else None

    @field_validator('email')
    @classmethod
    def normalize_email(cls, value: EmailStr | None) -> str | None:
        return str(value).strip().lower() if value is not None else None

    @field_validator('mobile')
    @classmethod
    def normalize_mobile(cls, value: str | None) -> str | None:
        return normalize_indian_mobile(value) if value is not None else None
