from uuid import UUID

from pydantic import Field, field_validator

from app.schemas.auth import normalize_indian_mobile
from app.schemas.common import ORMModel


class AddressCreate(ORMModel):
    label: str = Field(default='Home', min_length=1, max_length=40)
    full_name: str = Field(min_length=2, max_length=160)
    mobile: str = Field(min_length=10, max_length=20)
    house_number: str = Field(min_length=1, max_length=120)
    street: str = Field(min_length=1, max_length=180)
    area: str = Field(min_length=1, max_length=160)
    city: str = Field(min_length=1, max_length=100)
    state: str = Field(min_length=1, max_length=100)
    pin_code: str = Field(pattern=r'^\d{6}$')
    delivery_instructions: str | None = Field(default=None, max_length=500)
    is_default: bool = False

    @field_validator('mobile')
    @classmethod
    def normalize_mobile(cls, value: str) -> str:
        return normalize_indian_mobile(value)


class AddressUpdate(ORMModel):
    label: str | None = Field(default=None, min_length=1, max_length=40)
    full_name: str | None = Field(default=None, min_length=2, max_length=160)
    mobile: str | None = Field(default=None, min_length=10, max_length=20)
    house_number: str | None = Field(default=None, min_length=1, max_length=120)
    street: str | None = Field(default=None, min_length=1, max_length=180)
    area: str | None = Field(default=None, min_length=1, max_length=160)
    city: str | None = Field(default=None, min_length=1, max_length=100)
    state: str | None = Field(default=None, min_length=1, max_length=100)
    pin_code: str | None = Field(default=None, pattern=r'^\d{6}$')
    delivery_instructions: str | None = Field(default=None, max_length=500)
    is_default: bool | None = None

    @field_validator('mobile')
    @classmethod
    def normalize_mobile(cls, value: str | None) -> str | None:
        return normalize_indian_mobile(value) if value is not None else None


class AddressPublic(ORMModel):
    id: UUID
    label: str
    full_name: str
    mobile: str
    house_number: str
    street: str
    area: str
    city: str
    state: str
    pin_code: str
    delivery_instructions: str | None
    is_default: bool

