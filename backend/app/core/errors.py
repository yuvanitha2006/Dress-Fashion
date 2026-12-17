import logging

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from sqlalchemy.exc import IntegrityError
from starlette.exceptions import HTTPException as StarletteHTTPException

logger = logging.getLogger('stillform.api')


class AppError(Exception):
    def __init__(self, status_code: int, code: str, message: str):
        self.status_code = status_code
        self.code = code
        self.message = message


async def app_error_handler(_: Request, exc: AppError) -> JSONResponse:
    return JSONResponse(status_code=exc.status_code, content={'error': {'code': exc.code, 'message': exc.message}})


async def validation_error_handler(_: Request, exc: RequestValidationError) -> JSONResponse:
    details = [
        {'field': '.'.join(str(part) for part in error['loc'][1:]), 'message': error['msg']}
        for error in exc.errors()
    ]
    return JSONResponse(status_code=422, content={'error': {'code': 'validation_error', 'message': 'The request data is invalid.', 'details': details}})


async def http_error_handler(_: Request, exc: StarletteHTTPException) -> JSONResponse:
    message = exc.detail if isinstance(exc.detail, str) else 'The request could not be completed.'
    return JSONResponse(status_code=exc.status_code, content={'error': {'code': 'http_error', 'message': message}})


async def integrity_error_handler(_: Request, __: IntegrityError) -> JSONResponse:
    return JSONResponse(status_code=409, content={'error': {'code': 'resource_conflict', 'message': 'A record with those details already exists or the requested change conflicts with existing data.'}})


async def unhandled_error_handler(_: Request, exc: Exception) -> JSONResponse:
    logger.exception('Unhandled API exception', exc_info=exc)
    return JSONResponse(status_code=500, content={'error': {'code': 'internal_error', 'message': 'An unexpected server error occurred.'}})


def install_exception_handlers(app: FastAPI) -> None:
    app.add_exception_handler(AppError, app_error_handler)
    app.add_exception_handler(RequestValidationError, validation_error_handler)
    app.add_exception_handler(StarletteHTTPException, http_error_handler)
    app.add_exception_handler(IntegrityError, integrity_error_handler)
    app.add_exception_handler(Exception, unhandled_error_handler)
