import math
from datetime import UTC, datetime
from decimal import Decimal
from typing import Literal
from uuid import UUID

from fastapi import APIRouter, Depends, Query, Response, status
from sqlalchemy import and_, func, or_, select, update
from sqlalchemy.orm import Session, selectinload

from app.api.deps import get_session, require_admin
from app.core.errors import AppError
from app.models import Category, Product, ProductImage, ProductVariant, User
from app.schemas.catalog import (
    CategoryCreate, CategoryPublic, CategoryUpdate, ProductCreate, ProductImageCreate,
    ProductImagePublic, ProductList, ProductPublic, ProductUpdate,
    ProductVariantCreate, ProductVariantPublic, ProductVariantUpdate,
)
from app.schemas.common import PageMeta

router = APIRouter(tags=['Catalog'])


def _product_options():
    return (
        selectinload(Product.category).selectinload(Category.parent),
        selectinload(Product.variants.and_(ProductVariant.is_active.is_(True))),
        selectinload(Product.images),
    )


def _public_product(product: Product) -> ProductPublic:
    result = ProductPublic.model_validate(product)
    return result.model_copy(update={'collection_slug': product.collection})


@router.get('/categories', response_model=list[CategoryPublic])
def list_categories(session: Session = Depends(get_session)) -> list[CategoryPublic]:
    rows = session.scalars(select(Category).where(
        Category.is_active.is_(True), Category.slug.notin_(['full-sleeve', 'half-sleeve'])
    ).order_by(Category.name.asc()))
    return [CategoryPublic.model_validate(row) for row in rows]


@router.get('/categories/{slug}', response_model=CategoryPublic)
def get_category(slug: str, session: Session = Depends(get_session)) -> CategoryPublic:
    category = session.scalar(select(Category).where(
        Category.slug == slug, Category.is_active.is_(True), Category.slug.notin_(['full-sleeve', 'half-sleeve'])
    ))
    if not category:
        raise AppError(404, 'category_not_found', 'The category was not found.')
    return CategoryPublic.model_validate(category)


@router.post('/categories', response_model=CategoryPublic, status_code=status.HTTP_201_CREATED)
def create_category(payload: CategoryCreate, _: User = Depends(require_admin), session: Session = Depends(get_session)) -> CategoryPublic:
    if payload.slug in {'full-sleeve', 'half-sleeve'}:
        raise AppError(409, 'reserved_collection_slug', 'Full Sleeve and Half Sleeve are collections, not product categories.')
    parent = session.get(Category, payload.parent_id) if payload.parent_id else None
    if payload.parent_id and (not parent or not parent.is_active or parent.slug in {'full-sleeve', 'half-sleeve'}):
        raise AppError(404, 'parent_category_not_found', 'The parent category was not found.')
    category = Category(**payload.model_dump())
    session.add(category); session.commit(); session.refresh(category)
    return CategoryPublic.model_validate(category)


@router.patch('/categories/{category_id}', response_model=CategoryPublic)
def update_category(category_id: UUID, payload: CategoryUpdate, _: User = Depends(require_admin), session: Session = Depends(get_session)) -> CategoryPublic:
    category = session.get(Category, category_id)
    if not category:
        raise AppError(404, 'category_not_found', 'The category was not found.')
    values = payload.model_dump(exclude_unset=True)
    if values.get('slug') in {'full-sleeve', 'half-sleeve'}:
        raise AppError(409, 'reserved_collection_slug', 'Full Sleeve and Half Sleeve are collections, not product categories.')
    if values.get('parent_id') == category.id:
        raise AppError(422, 'invalid_parent_category', 'A category cannot be its own parent.')
    parent_id = values.get('parent_id')
    if parent_id is not None:
        parent = session.get(Category, parent_id)
        if not parent or not parent.is_active or parent.slug in {'full-sleeve', 'half-sleeve'}:
            raise AppError(404, 'parent_category_not_found', 'The parent category was not found.')
    for key, value in values.items():
        setattr(category, key, value)
    session.commit(); session.refresh(category)
    return CategoryPublic.model_validate(category)


@router.delete('/categories/{category_id}', status_code=status.HTTP_204_NO_CONTENT)
def archive_category(category_id: UUID, _: User = Depends(require_admin), session: Session = Depends(get_session)) -> Response:
    category = session.get(Category, category_id)
    if not category:
        raise AppError(404, 'category_not_found', 'The category was not found.')
    category.is_active = False
    session.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.get('/products', response_model=ProductList)
def list_products(
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=24, ge=1, le=100),
    category: str | None = Query(default=None, max_length=120),
    collection: Literal['full-sleeve', 'half-sleeve'] | None = None,
    size: str | None = Query(default=None, min_length=1, max_length=30),
    colour: str | None = Query(default=None, min_length=1, max_length=60),
    tag: Literal['new_arrival', 'best_seller', 'featured'] | None = None,
    search: str | None = Query(default=None, min_length=1, max_length=100),
    min_price: Decimal | None = Query(default=None, ge=0),
    max_price: Decimal | None = Query(default=None, ge=0),
    sort: Literal['newest', 'popular', 'price_asc', 'price_desc'] = 'newest',
    session: Session = Depends(get_session),
) -> ProductList:
    if min_price is not None and max_price is not None and min_price > max_price:
        raise AppError(422, 'invalid_price_range', 'min_price must be less than or equal to max_price.')
    conditions = [Product.is_active.is_(True), Category.is_active.is_(True)]
    base = select(Product).join(Category).where(*conditions)
    if category:
        base = base.where(Category.slug == category)
    if collection:
        base = base.where(Product.collection == collection)
    if tag == 'new_arrival':
        base = base.where(Product.is_new_arrival.is_(True))
    elif tag == 'best_seller':
        base = base.where(Product.is_best_seller.is_(True))
    elif tag == 'featured':
        base = base.where(Product.is_featured.is_(True))
    if search:
        term = f'%{search.strip()}%'
        base = base.where(or_(Product.name.ilike(term), Product.description.ilike(term)))
    variant_conditions = [ProductVariant.is_active.is_(True)]
    if size:
        variant_conditions.append(func.lower(ProductVariant.size) == size.strip().lower())
    if colour:
        variant_conditions.append(func.lower(ProductVariant.colour) == colour.strip().lower())
    if min_price is not None:
        variant_conditions.append(ProductVariant.price >= min_price)
    if max_price is not None:
        variant_conditions.append(ProductVariant.price <= max_price)
    if len(variant_conditions) > 1:
        base = base.where(Product.variants.any(and_(*variant_conditions)))
    total = session.scalar(select(func.count()).select_from(base.order_by(None).subquery())) or 0
    if sort == 'popular':
        base = base.order_by(Product.popularity.desc(), Product.created_at.desc())
    elif sort in ('price_asc', 'price_desc'):
        price_query = select(func.min(ProductVariant.price)).where(
            ProductVariant.product_id == Product.id, ProductVariant.is_active.is_(True)
        ).scalar_subquery()
        base = base.order_by(price_query.asc() if sort == 'price_asc' else price_query.desc())
    else:
        base = base.order_by(Product.created_at.desc())
    rows = session.scalars(
        base.options(*_product_options())
        .offset((page - 1) * page_size).limit(page_size)
    ).all()
    return ProductList(items=[_public_product(row) for row in rows], pagination=PageMeta(
        page=page, page_size=page_size, total=total, pages=math.ceil(total / page_size) if total else 0,
    ))


@router.get('/products/{slug}', response_model=ProductPublic)
def get_product(slug: str, session: Session = Depends(get_session)) -> ProductPublic:
    product = session.scalar(
        select(Product).join(Category).where(
            Product.slug == slug,
            Product.is_active.is_(True),
            Category.is_active.is_(True),
        ).options(*_product_options())
    )
    if not product:
        raise AppError(404, 'product_not_found', 'The product was not found.')
    return _public_product(product)


@router.post('/products', response_model=ProductPublic, status_code=status.HTTP_201_CREATED)
def create_product(payload: ProductCreate, _: User = Depends(require_admin), session: Session = Depends(get_session)) -> ProductPublic:
    if payload.is_active:
        raise AppError(422, 'product_not_ready', 'Create products as drafts, add an image and an active size/colour variant, then publish the product.')
    if not session.scalar(select(Category.id).where(Category.id == payload.category_id, Category.is_active.is_(True), Category.slug.notin_(['full-sleeve', 'half-sleeve']))):
        raise AppError(404, 'category_not_found', 'The active category was not found.')
    product = Product(**payload.model_dump())
    session.add(product); session.commit(); session.refresh(product)
    product = session.scalar(select(Product).where(Product.id == product.id).options(*_product_options()))
    return _public_product(product)


@router.patch('/products/{product_id}', response_model=ProductPublic)
def update_product(product_id: UUID, payload: ProductUpdate, _: User = Depends(require_admin), session: Session = Depends(get_session)) -> ProductPublic:
    product = session.get(Product, product_id)
    if not product:
        raise AppError(404, 'product_not_found', 'The product was not found.')
    values = payload.model_dump(exclude_unset=True)
    if 'collection' in values and values['collection'] is None:
        raise AppError(422, 'invalid_collection', 'Choose Full Sleeve or Half Sleeve for this product.')
    if values.get('category_id') and not session.scalar(select(Category.id).where(Category.id == values['category_id'], Category.is_active.is_(True), Category.slug.notin_(['full-sleeve', 'half-sleeve']))):
        raise AppError(404, 'category_not_found', 'The active category was not found.')
    if values.get('is_active') is True and not product.is_active:
        has_variant = session.scalar(select(ProductVariant.id).where(ProductVariant.product_id == product_id, ProductVariant.is_active.is_(True)).limit(1))
        has_image = session.scalar(select(ProductImage.id).where(ProductImage.product_id == product_id).limit(1))
        if not has_variant or not has_image:
            raise AppError(422, 'product_not_ready', 'Add an active size/colour variant and at least one image before publishing this product.')
    for key, value in values.items():
        setattr(product, key, value)
    session.commit()
    product = session.scalar(select(Product).where(Product.id == product_id).options(*_product_options()))
    return _public_product(product)


@router.delete('/products/{product_id}', status_code=status.HTTP_204_NO_CONTENT)
def archive_product(product_id: UUID, _: User = Depends(require_admin), session: Session = Depends(get_session)) -> Response:
    product = session.get(Product, product_id)
    if not product:
        raise AppError(404, 'product_not_found', 'The product was not found.')
    product.is_active = False
    session.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.post('/products/{product_id}/variants', response_model=ProductVariantPublic, status_code=status.HTTP_201_CREATED)
def create_variant(product_id: UUID, payload: ProductVariantCreate, _: User = Depends(require_admin), session: Session = Depends(get_session)) -> ProductVariantPublic:
    product = session.get(Product, product_id)
    if not product:
        raise AppError(404, 'product_not_found', 'The product was not found.')
    variant = ProductVariant(product_id=product_id, **payload.model_dump())
    product.updated_at = datetime.now(UTC)
    session.add(variant); session.commit(); session.refresh(variant)
    return ProductVariantPublic.model_validate(variant)


@router.patch('/products/{product_id}/variants/{variant_id}', response_model=ProductVariantPublic)
def update_variant(product_id: UUID, variant_id: UUID, payload: ProductVariantUpdate, _: User = Depends(require_admin), session: Session = Depends(get_session)) -> ProductVariantPublic:
    variant = session.scalar(select(ProductVariant).where(ProductVariant.id == variant_id, ProductVariant.product_id == product_id))
    if not variant:
        raise AppError(404, 'variant_not_found', 'The product variant was not found.')
    for key, value in payload.model_dump(exclude_unset=True).items():
        setattr(variant, key, value)
    if variant.original_price is not None and variant.original_price < variant.price:
        raise AppError(422, 'invalid_discount', 'The original price must be at least the selling price.')
    product = session.get(Product, product_id)
    product.updated_at = datetime.now(UTC)
    session.commit(); session.refresh(variant)
    return ProductVariantPublic.model_validate(variant)


@router.post('/products/{product_id}/images', response_model=ProductImagePublic, status_code=status.HTTP_201_CREATED)
def create_product_image(product_id: UUID, payload: ProductImageCreate, _: User = Depends(require_admin), session: Session = Depends(get_session)) -> ProductImagePublic:
    product = session.get(Product, product_id)
    if not product:
        raise AppError(404, 'product_not_found', 'The product was not found.')
    if payload.variant_id and not session.scalar(select(ProductVariant.id).where(ProductVariant.id == payload.variant_id, ProductVariant.product_id == product_id)):
        raise AppError(404, 'variant_not_found', 'The product variant was not found.')
    if payload.is_primary:
        session.execute(update(ProductImage).where(ProductImage.product_id == product_id).values(is_primary=False))
    image = ProductImage(product_id=product_id, image_url=str(payload.image_url), **payload.model_dump(exclude={'image_url'}))
    product.updated_at = datetime.now(UTC)
    session.add(image); session.commit(); session.refresh(image)
    return ProductImagePublic.model_validate(image)
