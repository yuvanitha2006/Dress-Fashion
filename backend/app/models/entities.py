from datetime import datetime
from decimal import Decimal
from uuid import UUID, uuid4

from sqlalchemy import (
    Boolean, CheckConstraint, DateTime, ForeignKey, Index, Integer, Numeric,
    String, Text, UniqueConstraint, Uuid, func,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.base import Base


class TimestampMixin:
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), nullable=False)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), onupdate=func.now(), nullable=False)


class User(TimestampMixin, Base):
    __tablename__ = 'users'
    __table_args__ = (
        CheckConstraint("role IN ('customer', 'admin')", name='ck_users_role'),
        Index('ix_users_role_active', 'role', 'is_active'),
    )

    id: Mapped[UUID] = mapped_column(Uuid(as_uuid=True), primary_key=True, default=uuid4)
    full_name: Mapped[str] = mapped_column(String(160), nullable=False)
    email: Mapped[str] = mapped_column(String(320), nullable=False, unique=True)
    mobile: Mapped[str] = mapped_column(String(16), nullable=False, unique=True)
    password_hash: Mapped[str] = mapped_column(String(255), nullable=False)
    role: Mapped[str] = mapped_column(String(20), default='customer', server_default='customer', nullable=False)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, server_default='true', nullable=False)
    token_version: Mapped[int] = mapped_column(Integer, default=0, server_default='0', nullable=False)

    addresses: Mapped[list['Address']] = relationship(back_populates='user', cascade='all, delete-orphan')
    cart: Mapped['Cart | None'] = relationship(back_populates='user', cascade='all, delete-orphan', uselist=False)
    wishlist: Mapped['Wishlist | None'] = relationship(back_populates='user', cascade='all, delete-orphan', uselist=False)
    orders: Mapped[list['Order']] = relationship(back_populates='user')
    reviews: Mapped[list['ProductReview']] = relationship(back_populates='user', cascade='all, delete-orphan')
    refresh_tokens: Mapped[list['RefreshToken']] = relationship(back_populates='user', cascade='all, delete-orphan')
    password_reset_tokens: Mapped[list['PasswordResetToken']] = relationship(back_populates='user', cascade='all, delete-orphan')


class Address(TimestampMixin, Base):
    __tablename__ = 'addresses'
    __table_args__ = (Index('ix_addresses_user_default', 'user_id', 'is_default'),)

    id: Mapped[UUID] = mapped_column(Uuid(as_uuid=True), primary_key=True, default=uuid4)
    user_id: Mapped[UUID] = mapped_column(ForeignKey('users.id', ondelete='CASCADE'), nullable=False)
    label: Mapped[str] = mapped_column(String(40), default='Home', nullable=False)
    full_name: Mapped[str] = mapped_column(String(160), nullable=False)
    mobile: Mapped[str] = mapped_column(String(16), nullable=False)
    house_number: Mapped[str] = mapped_column(String(120), nullable=False)
    street: Mapped[str] = mapped_column(String(180), nullable=False)
    area: Mapped[str] = mapped_column(String(160), nullable=False)
    city: Mapped[str] = mapped_column(String(100), nullable=False)
    state: Mapped[str] = mapped_column(String(100), nullable=False)
    pin_code: Mapped[str] = mapped_column(String(6), nullable=False)
    delivery_instructions: Mapped[str | None] = mapped_column(String(500))
    is_default: Mapped[bool] = mapped_column(Boolean, default=False, server_default='false', nullable=False)
    user: Mapped[User] = relationship(back_populates='addresses')


class Category(TimestampMixin, Base):
    __tablename__ = 'categories'

    id: Mapped[UUID] = mapped_column(Uuid(as_uuid=True), primary_key=True, default=uuid4)
    parent_id: Mapped[UUID | None] = mapped_column(ForeignKey('categories.id', ondelete='SET NULL'))
    name: Mapped[str] = mapped_column(String(100), nullable=False)
    slug: Mapped[str] = mapped_column(String(120), unique=True, nullable=False)
    description: Mapped[str | None] = mapped_column(Text)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, server_default='true', nullable=False)
    parent: Mapped['Category | None'] = relationship(remote_side='Category.id', back_populates='children')
    children: Mapped[list['Category']] = relationship(back_populates='parent')
    products: Mapped[list['Product']] = relationship(back_populates='category')


class Product(TimestampMixin, Base):
    __tablename__ = 'products'
    __table_args__ = (
        Index('ix_products_category_active_created', 'category_id', 'is_active', 'created_at'),
        Index('ix_products_featured_active', 'is_featured', 'is_active'),
        Index('ix_products_collection_active_created', 'collection', 'is_active', 'created_at'),
        CheckConstraint("collection IS NULL OR collection IN ('full-sleeve', 'half-sleeve')", name='ck_products_collection'),
    )

    id: Mapped[UUID] = mapped_column(Uuid(as_uuid=True), primary_key=True, default=uuid4)
    category_id: Mapped[UUID] = mapped_column(ForeignKey('categories.id', ondelete='RESTRICT'), nullable=False)
    collection: Mapped[str | None] = mapped_column(String(20))
    name: Mapped[str] = mapped_column(String(180), nullable=False)
    slug: Mapped[str] = mapped_column(String(200), unique=True, nullable=False)
    description: Mapped[str] = mapped_column(Text, default='', nullable=False)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, server_default='true', nullable=False)
    is_featured: Mapped[bool] = mapped_column(Boolean, default=False, server_default='false', nullable=False)
    is_new_arrival: Mapped[bool] = mapped_column(Boolean, default=False, server_default='false', nullable=False)
    is_best_seller: Mapped[bool] = mapped_column(Boolean, default=False, server_default='false', nullable=False)
    popularity: Mapped[int] = mapped_column(Integer, default=0, server_default='0', nullable=False)
    category: Mapped[Category] = relationship(back_populates='products')
    variants: Mapped[list['ProductVariant']] = relationship(back_populates='product', cascade='all, delete-orphan')
    images: Mapped[list['ProductImage']] = relationship(back_populates='product', cascade='all, delete-orphan', order_by='ProductImage.position')
    reviews: Mapped[list['ProductReview']] = relationship(back_populates='product', cascade='all, delete-orphan')


class ProductVariant(TimestampMixin, Base):
    __tablename__ = 'product_variants'
    __table_args__ = (
        UniqueConstraint('product_id', 'size', 'colour', name='uq_variant_product_size_colour'),
        CheckConstraint('price >= 0', name='ck_variant_price_nonnegative'),
        CheckConstraint('original_price IS NULL OR original_price >= price', name='ck_variant_original_price_gte_price'),
        CheckConstraint('stock_quantity >= 0', name='ck_variant_stock_nonnegative'),
        Index('ix_variants_product_stock', 'product_id', 'stock_quantity'),
    )

    id: Mapped[UUID] = mapped_column(Uuid(as_uuid=True), primary_key=True, default=uuid4)
    product_id: Mapped[UUID] = mapped_column(ForeignKey('products.id', ondelete='CASCADE'), nullable=False)
    sku: Mapped[str] = mapped_column(String(80), unique=True, nullable=False)
    size: Mapped[str] = mapped_column(String(30), nullable=False)
    colour: Mapped[str] = mapped_column(String(60), nullable=False)
    price: Mapped[Decimal] = mapped_column(Numeric(10, 2), nullable=False)
    original_price: Mapped[Decimal | None] = mapped_column(Numeric(10, 2))
    stock_quantity: Mapped[int] = mapped_column(Integer, default=0, server_default='0', nullable=False)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, server_default='true', nullable=False)
    product: Mapped[Product] = relationship(back_populates='variants')
    images: Mapped[list['ProductImage']] = relationship(back_populates='variant')
    cart_items: Mapped[list['CartItem']] = relationship(back_populates='variant')
    order_items: Mapped[list['OrderItem']] = relationship(back_populates='variant')


class ProductImage(TimestampMixin, Base):
    __tablename__ = 'product_images'
    __table_args__ = (Index('ix_product_images_product_position', 'product_id', 'position'),)

    id: Mapped[UUID] = mapped_column(Uuid(as_uuid=True), primary_key=True, default=uuid4)
    product_id: Mapped[UUID] = mapped_column(ForeignKey('products.id', ondelete='CASCADE'), nullable=False)
    variant_id: Mapped[UUID | None] = mapped_column(ForeignKey('product_variants.id', ondelete='SET NULL'))
    image_url: Mapped[str] = mapped_column(String(1000), nullable=False)
    alt_text: Mapped[str | None] = mapped_column(String(240))
    position: Mapped[int] = mapped_column(Integer, default=0, server_default='0', nullable=False)
    is_primary: Mapped[bool] = mapped_column(Boolean, default=False, server_default='false', nullable=False)
    product: Mapped[Product] = relationship(back_populates='images')
    variant: Mapped[ProductVariant | None] = relationship(back_populates='images')


class Cart(TimestampMixin, Base):
    __tablename__ = 'carts'

    id: Mapped[UUID] = mapped_column(Uuid(as_uuid=True), primary_key=True, default=uuid4)
    user_id: Mapped[UUID] = mapped_column(ForeignKey('users.id', ondelete='CASCADE'), unique=True, nullable=False)
    user: Mapped[User] = relationship(back_populates='cart')
    items: Mapped[list['CartItem']] = relationship(back_populates='cart', cascade='all, delete-orphan')


class CartItem(TimestampMixin, Base):
    __tablename__ = 'cart_items'
    __table_args__ = (
        UniqueConstraint('cart_id', 'variant_id', name='uq_cart_item_variant'),
        CheckConstraint('quantity > 0', name='ck_cart_item_quantity_positive'),
        Index('ix_cart_items_cart', 'cart_id'),
    )

    id: Mapped[UUID] = mapped_column(Uuid(as_uuid=True), primary_key=True, default=uuid4)
    cart_id: Mapped[UUID] = mapped_column(ForeignKey('carts.id', ondelete='CASCADE'), nullable=False)
    variant_id: Mapped[UUID] = mapped_column(ForeignKey('product_variants.id', ondelete='RESTRICT'), nullable=False)
    quantity: Mapped[int] = mapped_column(Integer, nullable=False)
    cart: Mapped[Cart] = relationship(back_populates='items')
    variant: Mapped[ProductVariant] = relationship(back_populates='cart_items')


class Wishlist(TimestampMixin, Base):
    __tablename__ = 'wishlists'

    id: Mapped[UUID] = mapped_column(Uuid(as_uuid=True), primary_key=True, default=uuid4)
    user_id: Mapped[UUID] = mapped_column(ForeignKey('users.id', ondelete='CASCADE'), unique=True, nullable=False)
    user: Mapped[User] = relationship(back_populates='wishlist')
    items: Mapped[list['WishlistItem']] = relationship(back_populates='wishlist', cascade='all, delete-orphan')


class WishlistItem(TimestampMixin, Base):
    __tablename__ = 'wishlist_items'
    __table_args__ = (UniqueConstraint('wishlist_id', 'product_id', name='uq_wishlist_product'),)

    id: Mapped[UUID] = mapped_column(Uuid(as_uuid=True), primary_key=True, default=uuid4)
    wishlist_id: Mapped[UUID] = mapped_column(ForeignKey('wishlists.id', ondelete='CASCADE'), nullable=False)
    product_id: Mapped[UUID] = mapped_column(ForeignKey('products.id', ondelete='CASCADE'), nullable=False)
    wishlist: Mapped[Wishlist] = relationship(back_populates='items')
    product: Mapped[Product] = relationship()


class Order(TimestampMixin, Base):
    __tablename__ = 'orders'
    __table_args__ = (
        CheckConstraint("status IN ('pending','confirmed','processing','packed','shipped','out_for_delivery','delivered','cancelled','returned')", name='ck_orders_status'),
        CheckConstraint('subtotal >= 0 AND delivery_charge >= 0 AND discount_amount >= 0 AND total >= 0', name='ck_orders_amounts_nonnegative'),
        Index('ix_orders_user_created', 'user_id', 'created_at'),
        Index('ix_orders_status_created', 'status', 'created_at'),
    )

    id: Mapped[UUID] = mapped_column(Uuid(as_uuid=True), primary_key=True, default=uuid4)
    order_number: Mapped[str] = mapped_column(String(40), unique=True, nullable=False)
    user_id: Mapped[UUID] = mapped_column(ForeignKey('users.id', ondelete='RESTRICT'), nullable=False)
    address_id: Mapped[UUID | None] = mapped_column(ForeignKey('addresses.id', ondelete='SET NULL'))
    status: Mapped[str] = mapped_column(String(30), default='pending', server_default='pending', nullable=False)
    subtotal: Mapped[Decimal] = mapped_column(Numeric(12, 2), nullable=False)
    delivery_charge: Mapped[Decimal] = mapped_column(Numeric(12, 2), default=0, server_default='0', nullable=False)
    discount_amount: Mapped[Decimal] = mapped_column(Numeric(12, 2), default=0, server_default='0', nullable=False)
    total: Mapped[Decimal] = mapped_column(Numeric(12, 2), nullable=False)
    customer_note: Mapped[str | None] = mapped_column(String(500))
    user: Mapped[User] = relationship(back_populates='orders')
    address: Mapped[Address | None] = relationship()
    items: Mapped[list['OrderItem']] = relationship(back_populates='order', cascade='all, delete-orphan')
    payments: Mapped[list['Payment']] = relationship(back_populates='order', cascade='all, delete-orphan')
    shipments: Mapped[list['Shipment']] = relationship(back_populates='order', cascade='all, delete-orphan')


class OrderItem(TimestampMixin, Base):
    __tablename__ = 'order_items'
    __table_args__ = (
        CheckConstraint('quantity > 0 AND unit_price >= 0', name='ck_order_item_quantity_price'),
        Index('ix_order_items_order', 'order_id'),
    )

    id: Mapped[UUID] = mapped_column(Uuid(as_uuid=True), primary_key=True, default=uuid4)
    order_id: Mapped[UUID] = mapped_column(ForeignKey('orders.id', ondelete='CASCADE'), nullable=False)
    product_id: Mapped[UUID | None] = mapped_column(ForeignKey('products.id', ondelete='SET NULL'))
    variant_id: Mapped[UUID | None] = mapped_column(ForeignKey('product_variants.id', ondelete='SET NULL'))
    product_name: Mapped[str] = mapped_column(String(180), nullable=False)
    variant_sku: Mapped[str | None] = mapped_column(String(80))
    size: Mapped[str | None] = mapped_column(String(30))
    colour: Mapped[str | None] = mapped_column(String(60))
    quantity: Mapped[int] = mapped_column(Integer, nullable=False)
    unit_price: Mapped[Decimal] = mapped_column(Numeric(10, 2), nullable=False)
    order: Mapped[Order] = relationship(back_populates='items')
    product: Mapped[Product | None] = relationship()
    variant: Mapped[ProductVariant | None] = relationship(back_populates='order_items')


class Payment(TimestampMixin, Base):
    __tablename__ = 'payments'
    __table_args__ = (
        CheckConstraint("status IN ('pending','authorized','captured','failed','refunded')", name='ck_payments_status'),
        CheckConstraint('amount >= 0', name='ck_payments_amount_nonnegative'),
        Index('ix_payments_order_status', 'order_id', 'status'),
    )

    id: Mapped[UUID] = mapped_column(Uuid(as_uuid=True), primary_key=True, default=uuid4)
    order_id: Mapped[UUID] = mapped_column(ForeignKey('orders.id', ondelete='CASCADE'), nullable=False)
    provider: Mapped[str] = mapped_column(String(40), nullable=False)
    provider_transaction_id: Mapped[str | None] = mapped_column(String(180), unique=True)
    amount: Mapped[Decimal] = mapped_column(Numeric(12, 2), nullable=False)
    currency: Mapped[str] = mapped_column(String(3), default='INR', server_default='INR', nullable=False)
    status: Mapped[str] = mapped_column(String(20), default='pending', server_default='pending', nullable=False)
    order: Mapped[Order] = relationship(back_populates='payments')


class Coupon(TimestampMixin, Base):
    __tablename__ = 'coupons'
    __table_args__ = (
        CheckConstraint('discount_value > 0', name='ck_coupons_discount_positive'),
        CheckConstraint('usage_limit IS NULL OR usage_limit >= 0', name='ck_coupons_usage_limit'),
        Index('ix_coupons_active_dates', 'is_active', 'starts_at', 'ends_at'),
    )

    id: Mapped[UUID] = mapped_column(Uuid(as_uuid=True), primary_key=True, default=uuid4)
    code: Mapped[str] = mapped_column(String(40), unique=True, nullable=False)
    discount_type: Mapped[str] = mapped_column(String(20), nullable=False)
    discount_value: Mapped[Decimal] = mapped_column(Numeric(10, 2), nullable=False)
    minimum_order_amount: Mapped[Decimal] = mapped_column(Numeric(12, 2), default=0, server_default='0', nullable=False)
    usage_limit: Mapped[int | None] = mapped_column(Integer)
    usage_count: Mapped[int] = mapped_column(Integer, default=0, server_default='0', nullable=False)
    starts_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    ends_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, server_default='true', nullable=False)


class Shipment(TimestampMixin, Base):
    __tablename__ = 'shipments'
    __table_args__ = (Index('ix_shipments_order_created', 'order_id', 'created_at'),)

    id: Mapped[UUID] = mapped_column(Uuid(as_uuid=True), primary_key=True, default=uuid4)
    order_id: Mapped[UUID] = mapped_column(ForeignKey('orders.id', ondelete='CASCADE'), nullable=False)
    courier_name: Mapped[str | None] = mapped_column(String(100))
    tracking_number: Mapped[str | None] = mapped_column(String(120))
    tracking_url: Mapped[str | None] = mapped_column(String(1000))
    status: Mapped[str] = mapped_column(String(40), default='pending', server_default='pending', nullable=False)
    shipped_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    delivered_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    order: Mapped[Order] = relationship(back_populates='shipments')


class ProductReview(TimestampMixin, Base):
    __tablename__ = 'product_reviews'
    __table_args__ = (
        UniqueConstraint('user_id', 'product_id', name='uq_product_review_user_product'),
        CheckConstraint('rating BETWEEN 1 AND 5', name='ck_product_reviews_rating'),
        Index('ix_product_reviews_product_created', 'product_id', 'created_at'),
    )

    id: Mapped[UUID] = mapped_column(Uuid(as_uuid=True), primary_key=True, default=uuid4)
    user_id: Mapped[UUID] = mapped_column(ForeignKey('users.id', ondelete='CASCADE'), nullable=False)
    product_id: Mapped[UUID] = mapped_column(ForeignKey('products.id', ondelete='CASCADE'), nullable=False)
    rating: Mapped[int] = mapped_column(Integer, nullable=False)
    title: Mapped[str | None] = mapped_column(String(120))
    body: Mapped[str | None] = mapped_column(String(2000))
    is_approved: Mapped[bool] = mapped_column(Boolean, default=False, server_default='false', nullable=False)
    user: Mapped[User] = relationship(back_populates='reviews')
    product: Mapped[Product] = relationship(back_populates='reviews')


class RefreshToken(Base):
    __tablename__ = 'refresh_tokens'
    __table_args__ = (Index('ix_refresh_tokens_user_revoked', 'user_id', 'revoked_at'),)

    id: Mapped[UUID] = mapped_column(Uuid(as_uuid=True), primary_key=True, default=uuid4)
    user_id: Mapped[UUID] = mapped_column(ForeignKey('users.id', ondelete='CASCADE'), nullable=False)
    token_id_hash: Mapped[str] = mapped_column(String(64), unique=True, nullable=False)
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    revoked_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    replaced_by_id: Mapped[UUID | None] = mapped_column(ForeignKey('refresh_tokens.id', ondelete='SET NULL'))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), nullable=False)
    user: Mapped[User] = relationship(back_populates='refresh_tokens')


class PasswordResetToken(Base):
    __tablename__ = 'password_reset_tokens'
    __table_args__ = (Index('ix_password_reset_user_expires', 'user_id', 'expires_at'),)

    id: Mapped[UUID] = mapped_column(Uuid(as_uuid=True), primary_key=True, default=uuid4)
    user_id: Mapped[UUID] = mapped_column(ForeignKey('users.id', ondelete='CASCADE'), nullable=False)
    token_hash: Mapped[str] = mapped_column(String(64), unique=True, nullable=False)
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    used_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), nullable=False)
    user: Mapped[User] = relationship(back_populates='password_reset_tokens')
