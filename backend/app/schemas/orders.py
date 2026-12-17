from datetime import datetime
from decimal import Decimal
from uuid import UUID

from app.schemas.common import ORMModel


class OrderItemPublic(ORMModel):
    id: UUID
    product_name: str
    variant_sku: str | None
    size: str | None
    colour: str | None
    quantity: int
    unit_price: Decimal


class OrderPublic(ORMModel):
    id: UUID
    order_number: str
    status: str
    subtotal: Decimal
    delivery_charge: Decimal
    discount_amount: Decimal
    total: Decimal
    created_at: datetime
    items: list[OrderItemPublic]
