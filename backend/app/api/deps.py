from collections.abc import Generator
from uuid import UUID

import jwt
from fastapi import Depends
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy.orm import Session

from app.core.errors import AppError
from app.core.security import decode_token
from app.db.session import SessionLocal
from app.models import User

bearer = HTTPBearer(auto_error=False)


def get_session() -> Generator[Session, None, None]:
    session = SessionLocal()
    try:
        yield session
    finally:
        session.close()


def get_current_user(
    credentials: HTTPAuthorizationCredentials | None = Depends(bearer),
    session: Session = Depends(get_session),
) -> User:
    if not credentials:
        raise AppError(401, 'authentication_required', 'Sign in to continue.')
    try:
        payload = decode_token(credentials.credentials, 'access')
        user_id = UUID(payload['sub'])
        token_version = int(payload['ver'])
    except (jwt.InvalidTokenError, KeyError, TypeError, ValueError):
        raise AppError(401, 'invalid_access_token', 'The access token is invalid or expired.') from None
    user = session.get(User, user_id)
    if not user or not user.is_active or user.token_version != token_version:
        raise AppError(401, 'invalid_access_token', 'The access token is invalid or expired.')
    return user


def require_admin(user: User = Depends(get_current_user)) -> User:
    if user.role != 'admin':
        raise AppError(403, 'admin_required', 'Administrator access is required.')
    return user
