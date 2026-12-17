"""Require reference prices to be at least selling prices.

Revision ID: c2e5da781f04
Revises: a114c9a0d723
Create Date: 2026-11-13
"""
from alembic import op

revision = 'c2e5da781f04'
down_revision = 'a114c9a0d723'
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_check_constraint(
        'ck_variant_original_price_gte_price', 'product_variants',
        'original_price IS NULL OR original_price >= price',
    )


def downgrade() -> None:
    op.drop_constraint('ck_variant_original_price_gte_price', 'product_variants', type_='check')
