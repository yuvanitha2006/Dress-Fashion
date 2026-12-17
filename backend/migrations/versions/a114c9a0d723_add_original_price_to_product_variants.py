"""Add an optional reference price for storefront discounts.

Revision ID: a114c9a0d723
Revises: e777137355fa
Create Date: 2026-11-13
"""
from alembic import op
import sqlalchemy as sa

revision = 'a114c9a0d723'
down_revision = 'e777137355fa'
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column('product_variants', sa.Column('original_price', sa.Numeric(10, 2), nullable=True))


def downgrade() -> None:
    op.drop_column('product_variants', 'original_price')
