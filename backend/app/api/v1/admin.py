from hashlib import sha1
from time import time
from uuid import UUID

import httpx
from fastapi import APIRouter, Depends, Header, Query, Request
from sqlalchemy import distinct, func, select
from sqlalchemy.orm import Session, selectinload

from app.api.deps import get_session, require_admin
from app.api.v1.catalog import _public_product
from app.core.config import settings
from app.core.errors import AppError
from app.models import Category, Product, ProductVariant, User
from app.schemas.admin import AdminDashboard, ImageUploadResult, RecentProduct
from app.schemas.catalog import CategoryPublic, ProductList, ProductPublic
from app.schemas.common import PageMeta

router = APIRouter(prefix='/admin', tags=['Administration'], dependencies=[Depends(require_admin)])
_ALLOWED_MIME = {'image/jpeg', 'image/png', 'image/webp'}


def _image_format(content: bytes) -> str | None:
    if content.startswith(b'\xff\xd8\xff'):
        return 'jpg'
    if content.startswith(b'\x89PNG\r\n\x1a\n'):
        return 'png'
    if len(content) >= 12 and content[:4] == b'RIFF' and content[8:12] == b'WEBP':
        return 'webp'
    return None


@router.get('/dashboard', response_model=AdminDashboard)
def dashboard(_: User = Depends(require_admin), session: Session = Depends(get_session)) -> AdminDashboard:
    total = session.scalar(select(func.count(Product.id))) or 0
    active = session.scalar(select(func.count(Product.id)).where(Product.is_active.is_(True))) or 0
    low_stock = session.scalar(
        select(func.count(distinct(ProductVariant.product_id)))
        .join(Product, Product.id == ProductVariant.product_id)
        .where(Product.is_active.is_(True), ProductVariant.is_active.is_(True), ProductVariant.stock_quantity <= 5)
    ) or 0
    categories = session.scalar(select(func.count(Category.id)).where(
        Category.is_active.is_(True), Category.slug.notin_(['full-sleeve', 'half-sleeve'])
    )) or 0
    recent = session.scalars(select(Product).order_by(Product.updated_at.desc()).limit(8)).all()
    return AdminDashboard(
        total_products=total,
        active_products=active,
        low_stock_products=low_stock,
        total_categories=categories,
        recent_updates=[RecentProduct.model_validate(item) for item in recent],
    )


@router.get('/categories', response_model=list[CategoryPublic])
def admin_categories(_: User = Depends(require_admin), session: Session = Depends(get_session)) -> list[CategoryPublic]:
    rows = session.scalars(select(Category).where(
        Category.slug.notin_(['full-sleeve', 'half-sleeve'])
    ).order_by(Category.is_active.desc(), Category.name.asc()))
    return [CategoryPublic.model_validate(row) for row in rows]


@router.get('/products', response_model=ProductList)
def admin_products(
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=30, ge=1, le=100),
    search: str | None = Query(default=None, max_length=100),
    session: Session = Depends(get_session),
) -> ProductList:
    statement = select(Product)
    if search and search.strip():
        statement = statement.where(Product.name.ilike(f'%{search.strip()}%'))
    total = session.scalar(select(func.count()).select_from(statement.order_by(None).subquery())) or 0
    items = session.scalars(statement.order_by(Product.updated_at.desc()).offset((page - 1) * page_size).limit(page_size)).all()
    result = []
    for product in items:
        product = session.scalar(select(Product).where(Product.id == product.id).options(
            selectinload(Product.category).selectinload(Category.parent),
            selectinload(Product.variants), selectinload(Product.images),
        ))
        result.append(_public_product(product))
    return ProductList(items=result, pagination=PageMeta(page=page, page_size=page_size, total=total, pages=(total + page_size - 1) // page_size))


@router.get('/products/{product_id}', response_model=ProductPublic)
def admin_product(product_id: UUID, _: User = Depends(require_admin), session: Session = Depends(get_session)) -> ProductPublic:
    product = session.scalar(select(Product).where(Product.id == product_id).options(
        selectinload(Product.category).selectinload(Category.parent),
        selectinload(Product.variants), selectinload(Product.images),
    ))
    if not product:
        raise AppError(404, 'product_not_found', 'The product was not found.')
    return _public_product(product)


@router.post('/images', response_model=ImageUploadResult)
async def upload_image(
    request: Request,
    content_type: str | None = Header(default=None, alias='Content-Type'),
    _: User = Depends(require_admin),
) -> ImageUploadResult:
    if content_type not in _ALLOWED_MIME:
        raise AppError(415, 'unsupported_image_type', 'Upload a JPG, PNG or WebP image.')
    content = bytearray()
    async for chunk in request.stream():
        content.extend(chunk)
        if len(content) > settings.image_upload_max_bytes:
            raise AppError(413, 'image_too_large', f'Images must be {settings.image_upload_max_bytes // (1024 * 1024)} MB or smaller.')
    if not content:
        raise AppError(422, 'empty_image', 'Choose an image file to upload.')
    if _image_format(content) is None:
        raise AppError(415, 'invalid_image_content', 'The selected file is not a supported image.')
    if not settings.cloudinary_cloud_name or not settings.cloudinary_cloud_name.strip() or not settings.cloudinary_api_key or not settings.cloudinary_api_key.strip() or not settings.cloudinary_api_secret or not settings.cloudinary_api_secret.get_secret_value():
        raise AppError(503, 'image_storage_unavailable', 'Image storage is not configured. Set the Cloudinary credentials on the server.')

    timestamp = str(int(time()))
    params = {'folder': 'stillform/products', 'timestamp': timestamp}
    signature_payload = '&'.join(f'{key}={params[key]}' for key in sorted(params))
    api_secret = settings.cloudinary_api_secret.get_secret_value()
    signature = sha1(f'{signature_payload}{api_secret}'.encode()).hexdigest()
    endpoint = f'https://api.cloudinary.com/v1_1/{settings.cloudinary_cloud_name}/image/upload'
    try:
        async with httpx.AsyncClient(timeout=40) as client:
            response = await client.post(
                endpoint,
                data={**params, 'api_key': settings.cloudinary_api_key, 'signature': signature},
                files={'file': (f'product-image.{_image_format(content)}', bytes(content), content_type)},
            )
        response.raise_for_status()
        result = response.json()
        return ImageUploadResult(
            image_url=result['secure_url'], public_id=result['public_id'],
            width=result.get('width'), height=result.get('height'), format=result.get('format'),
        )
    except (httpx.HTTPError, KeyError, ValueError):
        raise AppError(502, 'image_upload_failed', 'The image could not be stored. Please try again.') from None
