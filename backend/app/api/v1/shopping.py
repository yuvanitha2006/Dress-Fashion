from decimal import Decimal
from uuid import UUID

from fastapi import APIRouter, Depends, Response, status
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.orm import Session, joinedload, selectinload

from app.api.deps import get_current_user, get_session
from app.core.errors import AppError
from app.models import Cart, CartItem, Category, Product, ProductImage, ProductVariant, User, Wishlist, WishlistItem

router = APIRouter(tags=['Shopping'])


class CartLineInput(BaseModel):
    variant_id: UUID
    quantity: int = Field(ge=1, le=99)


class CartQuantityInput(BaseModel):
    quantity: int = Field(ge=1, le=99)


class GuestCartInput(BaseModel):
    items: list[CartLineInput] = Field(max_length=100)


class WishlistInput(BaseModel):
    product_id: UUID


class GuestWishlistInput(BaseModel):
    product_ids: list[UUID] = Field(max_length=100)


def _variant_query(variant_id: UUID, lock: bool = False):
    query = select(ProductVariant).where(ProductVariant.id == variant_id).options(
        joinedload(ProductVariant.product).joinedload(Product.category),
        joinedload(ProductVariant.product).selectinload(Product.images),
    )
    return query.with_for_update(of=ProductVariant) if lock else query


def _available(variant: ProductVariant) -> bool:
    return bool(variant.is_active and variant.product.is_active and variant.product.category.is_active)


def _image(product: Product) -> str | None:
    images = sorted(product.images, key=lambda image: (not image.is_primary, image.position))
    return images[0].image_url if images else None


def _line(variant: ProductVariant, quantity: int, item_id: UUID | None = None) -> dict:
    product = variant.product
    available = _available(variant)
    return {
        'id': str(item_id or variant.id), 'variant_id': str(variant.id), 'product_id': str(product.id),
        'name': product.name, 'slug': product.slug, 'image_url': _image(product),
        'size': variant.size, 'colour': variant.colour, 'quantity': quantity,
        'price': variant.price, 'original_price': variant.original_price,
        'stock_quantity': variant.stock_quantity, 'is_available': available and variant.stock_quantity > 0,
        'unavailable_reason': None if available and variant.stock_quantity > 0 else ('This piece is no longer available.' if not available else 'Currently out of stock.'),
    }


def _cart(user_id: UUID, session: Session) -> dict:
    cart = session.scalar(select(Cart).where(Cart.user_id == user_id).options(
        selectinload(Cart.items).joinedload(CartItem.variant).joinedload(ProductVariant.product).joinedload(Product.category),
        selectinload(Cart.items).joinedload(CartItem.variant).joinedload(ProductVariant.product).selectinload(Product.images),
    ))
    lines = [_line(item.variant, item.quantity, item.id) for item in cart.items] if cart else []
    subtotal = sum((line['price'] * line['quantity'] for line in lines if line['is_available']), Decimal('0'))
    savings = sum(((line['original_price'] - line['price']) * line['quantity'] for line in lines if line['is_available'] and line['original_price'] and line['original_price'] > line['price']), Decimal('0'))
    return {'items': lines, 'subtotal': subtotal, 'savings': savings, 'total': subtotal, 'item_count': sum(line['quantity'] for line in lines if line['is_available'])}


def _product(product: Product) -> dict:
    variants = list(product.variants)
    return {
        'id': str(product.id), 'name': product.name, 'slug': product.slug,
        'image_url': _image(product), 'is_available': bool(product.is_active and product.category.is_active and any(v.is_active and v.stock_quantity > 0 for v in variants)),
        'variants': [{'id': str(v.id), 'size': v.size, 'colour': v.colour, 'price': v.price, 'original_price': v.original_price, 'stock_quantity': v.stock_quantity, 'is_active': v.is_active} for v in variants],
    }


@router.get('/cart')
def get_cart(user: User = Depends(get_current_user), session: Session = Depends(get_session)) -> dict:
    return _cart(user.id, session)


@router.post('/cart/items')
def add_cart_item(payload: CartLineInput, user: User = Depends(get_current_user), session: Session = Depends(get_session)) -> dict:
    variant = session.scalar(_variant_query(payload.variant_id, lock=True))
    if not variant or not _available(variant):
        raise AppError(404, 'variant_unavailable', 'This product variant is unavailable.')
    if variant.stock_quantity < 1:
        raise AppError(409, 'out_of_stock', 'This product variant is out of stock.')
    cart = session.scalar(select(Cart).where(Cart.user_id == user.id).with_for_update())
    if not cart:
        cart = Cart(user_id=user.id); session.add(cart); session.flush()
    item = session.scalar(select(CartItem).where(CartItem.cart_id == cart.id, CartItem.variant_id == variant.id).with_for_update())
    quantity = (item.quantity if item else 0) + payload.quantity
    if quantity > variant.stock_quantity:
        raise AppError(409, 'stock_limit', f'Only {variant.stock_quantity} of this size and colour are available.')
    if item: item.quantity = quantity
    else: session.add(CartItem(cart_id=cart.id, variant_id=variant.id, quantity=quantity))
    session.commit()
    return _cart(user.id, session)


@router.patch('/cart/items/{item_id}')
def update_cart_item(item_id: UUID, payload: CartQuantityInput, user: User = Depends(get_current_user), session: Session = Depends(get_session)) -> dict:
    item = session.scalar(select(CartItem).join(Cart).where(CartItem.id == item_id, Cart.user_id == user.id).with_for_update())
    if not item:
        raise AppError(404, 'cart_item_not_found', 'The cart item was not found.')
    variant = session.scalar(_variant_query(item.variant_id, lock=True))
    if not variant or not _available(variant): raise AppError(409, 'variant_unavailable', 'This product variant is unavailable.')
    if payload.quantity > variant.stock_quantity: raise AppError(409, 'stock_limit', f'Only {variant.stock_quantity} of this size and colour are available.')
    item.quantity = payload.quantity; session.commit()
    return _cart(user.id, session)


@router.delete('/cart/items/{item_id}', status_code=status.HTTP_204_NO_CONTENT)
def remove_cart_item(item_id: UUID, user: User = Depends(get_current_user), session: Session = Depends(get_session)) -> Response:
    item = session.scalar(select(CartItem).join(Cart).where(CartItem.id == item_id, Cart.user_id == user.id))
    if not item: raise AppError(404, 'cart_item_not_found', 'The cart item was not found.')
    session.delete(item); session.commit(); return Response(status_code=204)


@router.post('/cart/quote')
def quote_guest_cart(payload: GuestCartInput, session: Session = Depends(get_session)) -> dict:
    lines = []
    for entry in payload.items:
        variant = session.scalar(_variant_query(entry.variant_id))
        if variant: lines.append(_line(variant, min(entry.quantity, variant.stock_quantity), variant.id))
    subtotal = sum((line['price'] * line['quantity'] for line in lines if line['is_available']), Decimal('0'))
    savings = sum(((line['original_price'] - line['price']) * line['quantity'] for line in lines if line['is_available'] and line['original_price'] and line['original_price'] > line['price']), Decimal('0'))
    return {'items': lines, 'subtotal': subtotal, 'savings': savings, 'total': subtotal, 'item_count': sum(line['quantity'] for line in lines if line['is_available'])}


@router.post('/cart/merge')
def merge_guest_cart(payload: GuestCartInput, user: User = Depends(get_current_user), session: Session = Depends(get_session)) -> dict:
    for entry in payload.items:
        variant = session.scalar(_variant_query(entry.variant_id, lock=True))
        if not variant or not _available(variant) or variant.stock_quantity < 1: continue
        cart = session.scalar(select(Cart).where(Cart.user_id == user.id).with_for_update())
        if not cart: cart = Cart(user_id=user.id); session.add(cart); session.flush()
        item = session.scalar(select(CartItem).where(CartItem.cart_id == cart.id, CartItem.variant_id == variant.id).with_for_update())
        target = min(variant.stock_quantity, entry.quantity + (item.quantity if item else 0))
        if item: item.quantity = target
        else: session.add(CartItem(cart_id=cart.id, variant_id=variant.id, quantity=target))
    session.commit()
    return _cart(user.id, session)


@router.get('/wishlist')
def get_wishlist(user: User = Depends(get_current_user), session: Session = Depends(get_session)) -> dict:
    wishlist = session.scalar(select(Wishlist).where(Wishlist.user_id == user.id).options(
        selectinload(Wishlist.items).joinedload(WishlistItem.product).joinedload(Product.category),
        selectinload(Wishlist.items).joinedload(WishlistItem.product).selectinload(Product.variants),
        selectinload(Wishlist.items).joinedload(WishlistItem.product).selectinload(Product.images),
    ))
    return {'items': [{'id': str(item.product_id), **_product(item.product)} for item in wishlist.items] if wishlist else []}


@router.post('/wishlist/items', status_code=status.HTTP_201_CREATED)
def add_wishlist_item(payload: WishlistInput, user: User = Depends(get_current_user), session: Session = Depends(get_session)) -> dict:
    product = session.scalar(select(Product).where(Product.id == payload.product_id).options(joinedload(Product.category)))
    if not product: raise AppError(404, 'product_not_found', 'The product was not found.')
    wishlist = session.scalar(select(Wishlist).where(Wishlist.user_id == user.id).with_for_update())
    if not wishlist: wishlist = Wishlist(user_id=user.id); session.add(wishlist); session.flush()
    exists = session.scalar(select(WishlistItem.id).where(WishlistItem.wishlist_id == wishlist.id, WishlistItem.product_id == product.id))
    if not exists: session.add(WishlistItem(wishlist_id=wishlist.id, product_id=product.id)); session.commit()
    return get_wishlist(user, session)


@router.delete('/wishlist/items/{product_id}', status_code=status.HTTP_204_NO_CONTENT)
def remove_wishlist_item(product_id: UUID, user: User = Depends(get_current_user), session: Session = Depends(get_session)) -> Response:
    item = session.scalar(select(WishlistItem).join(Wishlist).where(Wishlist.user_id == user.id, WishlistItem.product_id == product_id))
    if item: session.delete(item); session.commit()
    return Response(status_code=204)


@router.post('/wishlist/merge')
def merge_guest_wishlist(payload: GuestWishlistInput, user: User = Depends(get_current_user), session: Session = Depends(get_session)) -> dict:
    wishlist = session.scalar(select(Wishlist).where(Wishlist.user_id == user.id).with_for_update())
    for product_id in set(payload.product_ids):
        if not session.scalar(select(Product.id).where(Product.id == product_id)): continue
        if not wishlist: wishlist = Wishlist(user_id=user.id); session.add(wishlist); session.flush()
        if not session.scalar(select(WishlistItem.id).where(WishlistItem.wishlist_id == wishlist.id, WishlistItem.product_id == product_id)):
            session.add(WishlistItem(wishlist_id=wishlist.id, product_id=product_id))
    session.commit()
    return get_wishlist(user, session)
