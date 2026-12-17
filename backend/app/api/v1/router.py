from fastapi import APIRouter, Depends
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.api.deps import get_session
from app.api.v1.auth import router as auth_router
from app.api.v1.admin import router as admin_router
from app.api.v1.catalog import router as catalog_router
from app.api.v1.users import router as users_router
from app.api.v1.shopping import router as shopping_router
from app.core.errors import AppError

api_router = APIRouter()


@api_router.get('/health', tags=['Health'])
def health(session: Session = Depends(get_session)) -> dict[str, str]:
    try:
        session.execute(text('SELECT 1'))
    except Exception:
        session.rollback()
        raise AppError(503, 'database_unavailable', 'The database is currently unavailable.') from None
    return {'status': 'ok', 'database': 'ok'}


api_router.include_router(auth_router)
api_router.include_router(users_router)
api_router.include_router(catalog_router)
api_router.include_router(admin_router)
api_router.include_router(shopping_router)
