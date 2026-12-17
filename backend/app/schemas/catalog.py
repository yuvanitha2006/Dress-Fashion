from decimal import Decimal
from typing import Literal
from uuid import UUID

from pydantic import Field, HttpUrl, field_validator, model_validator

from app.schemas.common import ORMModel, PageMeta


class CategoryCreate(ORMModel):
    name: str = Field(min_length=1, max_length=100)
    slug: str = Field(min_length=1, max_length=120, pattern=r'^[a-z0-9]+(?:-[a-z0-9]+)*$')
    description: str | None = Field(default=None, max_length=2000)
    parent_id: UUID | None = None
    is_active: bool = True

    @field_validator('name', mode='before')
    @classmethod
    def strip_category_name(cls, value: str) -> str:
        return value.strip()


class CategoryUpdate(ORMModel):
    name: str | None = Field(default=None, min_length=1, max_length=100)
    slug: str | None = Field(default=None, min_length=1, max_length=120, pattern=r'^[a-z0-9]+(?:-[a-z0-9]+)*$')
    description: str | None = Field(default=None, max_length=2000)
    parent_id: UUID | None = None
    is_active: bool | None = None

    @field_validator('name', mode='before')
    @classmethod
    def strip_category_name(cls, value: str | None) -> str | None:
        return value.strip() if value is not None else None


class CategoryPublic(ORMModel):
    id: UUID
    parent_id: UUID | None
    name: str
    slug: str
    description: str | None
    is_active: bool


class ProductVariantCreate(ORMModel):
    sku: str = Field(min_length=2, max_length=80)
    size: str = Field(min_length=1, max_length=30)
    colour: str = Field(min_length=1, max_length=60)
    price: Decimal = Field(gt=0, max_digits=10, decimal_places=2)
    original_price: Decimal | None = Field(default=None, gt=0, max_digits=10, decimal_places=2)
    stock_quantity: int = Field(default=0, ge=0)
    is_active: bool = True

    @field_validator('sku', 'size', 'colour')
    @classmethod
    def strip_text(cls, value: str) -> str:
        return value.strip()

    @model_validator(mode='after')
    def original_price_covers_sale(self):
        if self.original_price is not None and self.original_price < self.price:
            raise ValueError('original_price must be at least the selling price')
        return self


class ProductVariantUpdate(ORMModel):
    sku: str | None = Field(default=None, min_length=2, max_length=80)
    size: str | None = Field(default=None, min_length=1, max_length=30)
    colour: str | None = Field(default=None, min_length=1, max_length=60)
    price: Decimal | None = Field(default=None, gt=0, max_digits=10, decimal_places=2)
    original_price: Decimal | None = Field(default=None, gt=0, max_digits=10, decimal_places=2)
    stock_quantity: int | None = Field(default=None, ge=0)
    is_active: bool | None = None

    @model_validator(mode='after')
    def original_price_covers_sale(self):
        if self.original_price is not None and self.price is not None and self.original_price < self.price:
            raise ValueError('original_price must be at least the selling price')
        return self


class ProductImageCreate(ORMModel):
    image_url: HttpUrl
    alt_text: str | None = Field(default=None, max_length=240)
    position: int = Field(default=0, ge=0)
    is_primary: bool = False
    variant_id: UUID | None = None


class ProductImagePublic(ORMModel):
    id: UUID
    variant_id: UUID | None
    image_url: str
    alt_text: str | None
    position: int
    is_primary: bool


class ProductVariantPublic(ORMModel):
    id: UUID
    sku: str
    size: str
    colour: str
    price: Decimal
    original_price: Decimal | None = None
    stock_quantity: int
    is_active: bool


class ProductCreate(ORMModel):
    category_id: UUID
    collection: Literal['full-sleeve', 'half-sleeve']
    name: str = Field(min_length=1, max_length=180)
    slug: str = Field(min_length=1, max_length=200, pattern=r'^[a-z0-9]+(?:-[a-z0-9]+)*$')
    description: str = Field(default='', max_length=10000)
    is_active: bool = False
    is_featured: bool = False
    is_new_arrival: bool = False
    is_best_seller: bool = False


class ProductUpdate(ORMModel):
    category_id: UUID | None = None
    collection: Literal['full-sleeve', 'half-sleeve'] | None = None
    name: str | None = Field(default=None, min_length=1, max_length=180)
    slug: str | None = Field(default=None, min_length=1, max_length=200, pattern=r'^[a-z0-9]+(?:-[a-z0-9]+)*$')
    description: str | None = Field(default=None, max_length=10000)
    is_active: bool | None = None
    is_featured: bool | None = None
    is_new_arrival: bool | None = None
    is_best_seller: bool | None = None


class ProductPublic(ORMModel):
    id: UUID
    category_id: UUID
    category: CategoryPublic
    collection_slug: str | None = None
    name: str
    slug: str
    description: str
    is_active: bool
    is_featured: bool
    is_new_arrival: bool
    is_best_seller: bool
    popularity: int
    variants: list[ProductVariantPublic] = Field(default_factory=list)
    images: list[ProductImagePublic] = Field(default_factory=list)


class ProductList(ORMModel):
    items: list[ProductPublic]
    pagination: PageMeta
