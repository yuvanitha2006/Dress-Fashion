"""Separate collections from categories and insert default menswear categories.

Revision ID: d67ab81f4c29
Revises: c2e5da781f04
Create Date: 2026-11-13
"""
from datetime import UTC, datetime
from uuid import uuid4

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects.postgresql import insert

revision = 'd67ab81f4c29'
down_revision = 'c2e5da781f04'
branch_labels = None
depends_on = None

_DEFAULT_CATEGORIES = (
    ('T-Shirts', 't-shirts', 'Everyday and printed T-shirts.'),
    ('Shirts', 'shirts', 'Casual and smart-casual shirts.'),
    ('Polo T-Shirts', 'polo-t-shirts', 'Classic polo shirts.'),
    ('Jeans', 'jeans', 'Everyday denim.'),
    ('Trousers', 'trousers', 'Casual and tailored trousers.'),
    ('Shorts', 'shorts', 'Casual shorts and boxer shorts.'),
    ('Track Pants', 'track-pants', 'Comfortable track pants and sportswear.'),
    ('Hoodies', 'hoodies', 'Layering hoodies and sweatshirts.'),
)


def upgrade() -> None:
    op.add_column('products', sa.Column('collection', sa.String(length=20), nullable=True))
    op.execute(sa.text("""
        WITH RECURSIVE category_tree(category_id, root_slug) AS (
            SELECT id, slug FROM categories WHERE parent_id IS NULL
            UNION
            SELECT child.id, category_tree.root_slug
            FROM categories AS child
            JOIN category_tree ON child.parent_id = category_tree.category_id
        )
        UPDATE products AS product
        SET collection = CASE category_tree.root_slug
            WHEN 'full-sleeve' THEN 'full-sleeve'
            WHEN 'half-sleeve' THEN 'half-sleeve'
            ELSE NULL
        END
        FROM category_tree
        WHERE product.category_id = category_tree.category_id
    """))
    op.execute(sa.text("""
        UPDATE categories AS child SET parent_id = NULL
        FROM categories AS legacy_collection
        WHERE child.parent_id = legacy_collection.id
          AND legacy_collection.slug IN ('full-sleeve', 'half-sleeve')
    """))

    category_table = sa.table(
        'categories',
        sa.column('id', sa.Uuid()),
        sa.column('parent_id', sa.Uuid()),
        sa.column('name', sa.String()),
        sa.column('slug', sa.String()),
        sa.column('description', sa.Text()),
        sa.column('is_active', sa.Boolean()),
        sa.column('created_at', sa.DateTime(timezone=True)),
        sa.column('updated_at', sa.DateTime(timezone=True)),
    )
    now = datetime.now(UTC)
    values = [
        {'id': uuid4(), 'parent_id': None, 'name': name, 'slug': slug, 'description': description,
         'is_active': True, 'created_at': now, 'updated_at': now}
        for name, slug, description in _DEFAULT_CATEGORIES
    ]
    op.get_bind().execute(insert(category_table).values(values).on_conflict_do_nothing(index_elements=['slug']))

    op.create_check_constraint(
        'ck_products_collection', 'products',
        "collection IS NULL OR collection IN ('full-sleeve', 'half-sleeve')",
    )
    op.create_index('ix_products_collection_active_created', 'products', ['collection', 'is_active', 'created_at'])


def downgrade() -> None:
    # Default category rows are retained to avoid deleting business data.
    op.drop_index('ix_products_collection_active_created', table_name='products')
    op.drop_constraint('ck_products_collection', 'products', type_='check')
    op.drop_column('products', 'collection')
