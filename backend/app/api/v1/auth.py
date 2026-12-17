from datetime import UTC, datetime, timedelta

import jwt
from argon2 import PasswordHasher
from fastapi import APIRouter, Cookie, Depends, Header, Response, status
from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session

from app.api.deps import get_current_user, get_session
from app.core.config import settings
from app.core.errors import AppError
from app.core.security import (
    create_access_token, create_refresh_token, create_reset_secret,
    decode_token, hash_password, hash_token_id, verify_password,
)
from app.models import PasswordResetToken, RefreshToken, User
from app.schemas.auth import (
    ForgotPasswordRequest, LoginRequest, MessageResponse,
    RegisterRequest, ResetPasswordRequest, TokenResponse,
    UserPublic,
)

router = APIRouter(prefix='/auth', tags=['Authentication'])
_dummy_hash = PasswordHasher().hash('not-a-real-password-used-for-timing-equalization')
_refresh_cookie = 'stillform_refresh'
_refresh_cookie_path = '/api/v1/auth'


def _normalize_identifier(value: str) -> str:
    candidate = value.strip()
    if '@' in candidate:
        return candidate.lower()
    digits = ''.join(character for character in candidate if character.isdigit())
    if digits.startswith('91') and len(digits) == 12:
        digits = digits[2:]
    return f'+91{digits}' if len(digits) == 10 else candidate


def _find_user(session: Session, identifier: str) -> User | None:
    normalized = _normalize_identifier(identifier)
    if '@' in normalized:
        statement = select(User).where(func.lower(User.email) == normalized)
    else:
        statement = select(User).where(User.mobile == normalized)
    return session.scalar(statement)


def _token_response(session: Session, user: User, response: Response, remember: bool = False) -> TokenResponse:
    access, access_expires = create_access_token(user.id, user.token_version)
    refresh, token_id, refresh_expires = create_refresh_token(user.id, user.token_version, remember=remember)
    token_row = RefreshToken(
        user_id=user.id,
        token_id_hash=hash_token_id(token_id),
        expires_at=refresh_expires,
    )
    session.add(token_row)
    session.flush()
    response.set_cookie(
        key=_refresh_cookie,
        value=refresh,
        max_age=settings.refresh_token_days * 24 * 60 * 60 if remember else None,
        httponly=True,
        secure=settings.app_env == 'production',
        samesite='lax',
        path=_refresh_cookie_path,
    )
    return TokenResponse(
        access_token=access,
        expires_in=max(1, int((access_expires - datetime.now(UTC)).total_seconds())),
        user=UserPublic.model_validate(user),
    )


def _utc(value: datetime) -> datetime:
    return value.replace(tzinfo=UTC) if value.tzinfo is None else value


@router.post('/register', response_model=TokenResponse, status_code=status.HTTP_201_CREATED)
def register(payload: RegisterRequest, response: Response, session: Session = Depends(get_session)) -> TokenResponse:
    email = str(payload.email).lower()
    existing = session.scalar(select(User.id).where(or_(func.lower(User.email) == email, User.mobile == payload.mobile)))
    if existing:
        raise AppError(409, 'account_exists', 'An account already exists for those contact details.')
    user = User(
        full_name=payload.full_name,
        email=email,
        mobile=payload.mobile,
        password_hash=hash_password(payload.password),
        role='customer',
    )
    session.add(user)
    session.flush()
    token_response = _token_response(session, user, response)
    session.commit()
    session.refresh(user)
    token_response.user = UserPublic.model_validate(user)
    return token_response


@router.post('/login', response_model=TokenResponse)
def login(payload: LoginRequest, response: Response, session: Session = Depends(get_session)) -> TokenResponse:
    user = _find_user(session, payload.identifier)
    password_hash = user.password_hash if user else _dummy_hash
    valid = verify_password(payload.password, password_hash)
    if not user or not valid or not user.is_active:
        raise AppError(401, 'invalid_credentials', 'The email/mobile number or password is incorrect.')
    token_response = _token_response(session, user, response, remember=payload.remember)
    session.commit()
    return token_response


@router.post('/refresh', response_model=TokenResponse)
def refresh(
    response: Response,
    refresh_cookie: str | None = Cookie(default=None, alias=_refresh_cookie),
    storefront_request: str | None = Header(default=None, alias='X-Storefront-Request'),
    session: Session = Depends(get_session),
) -> TokenResponse:
    if storefront_request != 'refresh-v1':
        raise AppError(403, 'invalid_refresh_request', 'The refresh request could not be verified.')
    if not refresh_cookie:
        raise AppError(401, 'invalid_refresh_token', 'The refresh token is invalid or expired.')
    try:
        claims = decode_token(refresh_cookie, 'refresh')
        token_id = claims['jti']
    except (jwt.InvalidTokenError, KeyError, TypeError):
        raise AppError(401, 'invalid_refresh_token', 'The refresh token is invalid or expired.') from None
    token_record = session.scalar(
        select(RefreshToken).where(RefreshToken.token_id_hash == hash_token_id(token_id)).with_for_update()
    )
    if not token_record or token_record.revoked_at or _utc(token_record.expires_at) <= datetime.now(UTC):
        raise AppError(401, 'invalid_refresh_token', 'The refresh token is invalid or expired.')
    user = session.get(User, token_record.user_id)
    if not user or str(user.id) != claims.get('sub') or not user.is_active or user.token_version != int(claims.get('ver', -1)):
        raise AppError(401, 'invalid_refresh_token', 'The refresh token is invalid or expired.')
    token_record.revoked_at = datetime.now(UTC)
    remember = bool(claims.get('remember', False))
    token_response = _token_response(session, user, response, remember=remember)
    session.flush()
    new_claims = decode_token(response.headers['set-cookie'].split(';', 1)[0].split('=', 1)[1], 'refresh')
    replacement = session.scalar(select(RefreshToken).where(RefreshToken.token_id_hash == hash_token_id(new_claims['jti'])))
    token_record.replaced_by_id = replacement.id if replacement else None
    session.commit()
    return token_response


@router.post('/logout', response_model=MessageResponse)
def logout(
    response: Response,
    current_user: User = Depends(get_current_user),
    session: Session = Depends(get_session),
) -> MessageResponse:
    current_user.token_version += 1
    now = datetime.now(UTC)
    active_tokens = session.scalars(
        select(RefreshToken).where(RefreshToken.user_id == current_user.id, RefreshToken.revoked_at.is_(None))
    )
    for token in active_tokens:
        token.revoked_at = now
    session.commit()
    response.delete_cookie(
        key=_refresh_cookie,
        path=_refresh_cookie_path,
        httponly=True,
        secure=settings.app_env == 'production',
        samesite='lax',
    )
    return MessageResponse(message='You have been signed out.')


@router.get('/me', response_model=UserPublic)
def current_user(user: User = Depends(get_current_user)) -> UserPublic:
    return UserPublic.model_validate(user)


@router.post('/password/reset-request', response_model=MessageResponse, status_code=202)
def request_password_reset(payload: ForgotPasswordRequest, session: Session = Depends(get_session)) -> MessageResponse:
    user = _find_user(session, payload.identifier)
    if user and user.is_active:
        raw_token = create_reset_secret()
        session.add(PasswordResetToken(
            user_id=user.id,
            token_hash=hash_token_id(raw_token),
            expires_at=datetime.now(UTC) + timedelta(minutes=settings.password_reset_minutes),
        ))
        session.commit()
        # Delivery intentionally awaits a configured email/SMS provider; never log or return the token.
    return MessageResponse(message='If an account matches those details, recovery instructions will be sent.')


@router.post('/password/reset', response_model=MessageResponse)
def reset_password(payload: ResetPasswordRequest, session: Session = Depends(get_session)) -> MessageResponse:
    reset_record = session.scalar(
        select(PasswordResetToken).where(PasswordResetToken.token_hash == hash_token_id(payload.token)).with_for_update()
    )
    if not reset_record or reset_record.used_at or _utc(reset_record.expires_at) <= datetime.now(UTC):
        raise AppError(400, 'invalid_reset_token', 'The password reset token is invalid or expired.')
    user = session.get(User, reset_record.user_id)
    if not user or not user.is_active:
        raise AppError(400, 'invalid_reset_token', 'The password reset token is invalid or expired.')
    user.password_hash = hash_password(payload.new_password)
    user.token_version += 1
    reset_record.used_at = datetime.now(UTC)
    for token in session.scalars(select(RefreshToken).where(RefreshToken.user_id == user.id, RefreshToken.revoked_at.is_(None))):
        token.revoked_at = datetime.now(UTC)
    session.commit()
    return MessageResponse(message='Password updated. Sign in again with your new password.')
