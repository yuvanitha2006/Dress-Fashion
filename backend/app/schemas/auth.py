from uuid import UUID

from pydantic import EmailStr, Field, field_validator, model_validator

from app.schemas.common import ORMModel


def normalize_indian_mobile(value: str) -> str:
    digits = ''.join(character for character in value if character.isdigit())
    if digits.startswith('91') and len(digits) == 12:
        digits = digits[2:]
    if len(digits) != 10 or digits[0] not in '6789':
        raise ValueError('Enter a valid 10-digit Indian mobile number.')
    return f'+91{digits}'


class RegisterRequest(ORMModel):
    full_name: str = Field(min_length=2, max_length=160)
    email: EmailStr
    mobile: str = Field(min_length=10, max_length=20)
    password: str = Field(min_length=12, max_length=128)

    @field_validator('full_name')
    @classmethod
    def clean_name(cls, value: str) -> str:
        normalized = ' '.join(value.split())
        if len(normalized) < 2:
            raise ValueError('Enter your full name.')
        return normalized

    @field_validator('email')
    @classmethod
    def normalize_email(cls, value: EmailStr) -> str:
        return str(value).strip().lower()

    @field_validator('mobile')
    @classmethod
    def normalize_mobile(cls, value: str) -> str:
        return normalize_indian_mobile(value)

    @field_validator('password')
    @classmethod
    def validate_password_strength(cls, value: str) -> str:
        if not any(character.islower() for character in value) or not any(character.isupper() for character in value):
            raise ValueError('Password must include upper and lower case letters.')
        if not any(character.isdigit() for character in value):
            raise ValueError('Password must include a number.')
        return value


class LoginRequest(ORMModel):
    identifier: str = Field(min_length=3, max_length=320)
    password: str = Field(min_length=1, max_length=128)
    remember: bool = False


class ForgotPasswordRequest(ORMModel):
    identifier: str = Field(min_length=3, max_length=320)


class ResetPasswordRequest(ORMModel):
    token: str = Field(min_length=20, max_length=200)
    new_password: str = Field(min_length=12, max_length=128)

    @field_validator('new_password')
    @classmethod
    def validate_password_strength(cls, value: str) -> str:
        if not any(character.islower() for character in value) or not any(character.isupper() for character in value):
            raise ValueError('Password must include upper and lower case letters.')
        if not any(character.isdigit() for character in value):
            raise ValueError('Password must include a number.')
        return value


class UserPublic(ORMModel):
    id: UUID
    full_name: str
    email: str
    mobile: str
    role: str
    is_active: bool


class TokenResponse(ORMModel):
    access_token: str
    token_type: str = 'bearer'
    expires_in: int
    user: UserPublic


class MessageResponse(ORMModel):
    message: str

