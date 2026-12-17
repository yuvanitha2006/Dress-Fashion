from datetime import datetime
from uuid import UUID

from pydantic import Field

from app.schemas.common import ORMModel


class RecentProduct(ORMModel):
    id: UUID
    name: str
    slug: str
    is_active: bool
    updated_at: datetime


class AdminDashboard(ORMModel):
    total_products: int
    active_products: int
    low_stock_products: int
    total_categories: int
    recent_updates: list[RecentProduct] = Field(default_factory=list)


class ImageUploadResult(ORMModel):
    image_url: str
    public_id: str
    width: int | None = None
    height: int | None = None
    format: str | None = None
