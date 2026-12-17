import hashlib
import secrets
from datetime import UTC, datetime, timedelta
from uuid import UUID

import jwt
from argon2 import PasswordHasher
from argon2.exceptions import InvalidHashError, VerificationError, VerifyMismatchError

from app.core.config import settings

password_hasher = PasswordHasher()


def hash_password(password: str) -> str:
    return password_hasher.hash(password)


def verify_password(password: str, password_hash: str) -> bool:
    try:
        return password_hasher.verify(password_hash, password)
    except (VerifyMismatchError, VerificationError, InvalidHashError):
        return False


def hash_token_id(token_id: str) -> str:
    return hashlib.sha256(token_id.encode('utf-8')).hexdigest()


def create_access_token(user_id: UUID, token_version: int) -> tuple[str, datetime]:
    issued = datetime.now(UTC)
    expires = issued + timedelta(minutes=settings.access_token_minutes)
    token = jwt.encode({
        'sub': str(user_id), 'ver': token_version, 'typ': 'access',
        'iat': issued, 'exp': expires, 'jti': secrets.token_urlsafe(18),
    }, settings.jwt_secret_key.get_secret_value(), algorithm=settings.jwt_algorithm)
    return token, expires


def create_refresh_token(user_id: UUID, token_version: int, remember: bool = False) -> tuple[str, str, datetime]:
    issued = datetime.now(UTC)
    expires = issued + timedelta(days=settings.refresh_token_days)
    token_id = secrets.token_urlsafe(32)
    token = jwt.encode({
        'sub': str(user_id), 'ver': token_version, 'typ': 'refresh',
        'iat': issued, 'exp': expires, 'jti': token_id, 'remember': remember,
    }, settings.jwt_secret_key.get_secret_value(), algorithm=settings.jwt_algorithm)
    return token, token_id, expires


def decode_token(token: str, expected_type: str) -> dict:
    payload = jwt.decode(token, settings.jwt_secret_key.get_secret_value(), algorithms=[settings.jwt_algorithm])
    if payload.get('typ') != expected_type:
        raise jwt.InvalidTokenError('Unexpected token type')
    return payload


def create_reset_secret() -> str:
    return secrets.token_urlsafe(40)
