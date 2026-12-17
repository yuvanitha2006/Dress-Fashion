from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.api.v1.router import api_router
from app.core.config import settings
from app.core.errors import install_exception_handlers

app = FastAPI(
    title=settings.app_name,
    version='0.1.0',
    description='Versioned API foundation for the Stillform menswear store.',
    debug=settings.debug,
    docs_url=f'{settings.api_v1_prefix}/docs',
    redoc_url=f'{settings.api_v1_prefix}/redoc',
    openapi_url=f'{settings.api_v1_prefix}/openapi.json',
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.allowed_origins,
    allow_credentials=True,
    allow_methods=['GET', 'POST', 'PATCH', 'PUT', 'DELETE', 'OPTIONS'],
    allow_headers=['Authorization', 'Content-Type', 'Accept', 'X-Storefront-Request'],
)
install_exception_handlers(app)
app.include_router(api_router, prefix=settings.api_v1_prefix)
