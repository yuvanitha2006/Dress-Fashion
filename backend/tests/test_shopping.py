from decimal import Decimal
from uuid import uuid4

from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from app.models import Category, Product, ProductImage, ProductVariant


def _piece(session: Session, stock: int = 3):
    suffix = uuid4().hex[:8]
    category = Category(name='T-Shirts', slug=f't-shirts-{suffix}', is_active=True)
    session.add(category); session.flush()
    product = Product(category_id=category.id, collection='full-sleeve', name='Everyday Tee', slug=f'everyday-tee-{suffix}', description='', is_active=True)
    session.add(product); session.flush()
    variant = ProductVariant(product_id=product.id, sku=f'TEE-{suffix}', size='M', colour='Navy', price=Decimal('80.00'), original_price=Decimal('100.00'), stock_quantity=stock, is_active=True)
    session.add(variant); session.flush()
    session.add(ProductImage(product_id=product.id, image_url='https://example.test/tee.jpg', is_primary=True))
    session.commit()
    return product, variant


def test_cart_add_quantity_stock_price_and_remove(client: TestClient, db_session: Session, auth_headers: dict[str, str]):
    _, variant = _piece(db_session, 3)
    added = client.post('/api/v1/cart/items', json={'variant_id': str(variant.id), 'quantity': 2}, headers=auth_headers)
    assert added.status_code == 200
    payload = added.json()
    assert payload['subtotal'] == '160.00'
    assert payload['savings'] == '40.00'
    assert payload['items'][0]['size'] == 'M'
    assert payload['items'][0]['colour'] == 'Navy'
    merged = client.post('/api/v1/cart/items', json={'variant_id': str(variant.id), 'quantity': 1}, headers=auth_headers)
    assert merged.status_code == 200 and len(merged.json()['items']) == 1
    assert merged.json()['items'][0]['quantity'] == 3
    assert client.post('/api/v1/cart/items', json={'variant_id': str(variant.id), 'quantity': 1}, headers=auth_headers).status_code == 409
    updated = client.patch(f"/api/v1/cart/items/{payload['items'][0]['id']}", json={'quantity': 3}, headers=auth_headers)
    assert updated.status_code == 200 and updated.json()['item_count'] == 3
    assert client.delete(f"/api/v1/cart/items/{payload['items'][0]['id']}", headers=auth_headers).status_code == 204
    assert client.get('/api/v1/cart', headers=auth_headers).json()['items'] == []


def test_guest_quote_uses_current_database_price_and_stock(db_session: Session, client: TestClient):
    _, variant = _piece(db_session, 1)
    response = client.post('/api/v1/cart/quote', json={'items': [{'variant_id': str(variant.id), 'quantity': 5}]})
    assert response.status_code == 200
    assert response.json()['items'][0]['quantity'] == 1
    assert response.json()['subtotal'] == '80.00'


def test_cart_recalculates_using_latest_database_price(client: TestClient, db_session: Session, auth_headers: dict[str, str]):
    _, variant = _piece(db_session)
    added = client.post('/api/v1/cart/items', json={'variant_id': str(variant.id), 'quantity': 1}, headers=auth_headers)
    assert added.status_code == 200
    variant.price = Decimal('72.00')
    db_session.commit()
    current = client.get('/api/v1/cart', headers=auth_headers).json()
    assert current['subtotal'] == '72.00'


def test_wishlist_is_idempotent_and_customer_data_isolated(client: TestClient, db_session: Session, auth_headers: dict[str, str]):
    product, _ = _piece(db_session)
    first = client.post('/api/v1/wishlist/items', json={'product_id': str(product.id)}, headers=auth_headers)
    second = client.post('/api/v1/wishlist/items', json={'product_id': str(product.id)}, headers=auth_headers)
    assert first.status_code == second.status_code == 201
    assert len(second.json()['items']) == 1
    other = client.post('/api/v1/auth/register', json={'full_name': 'Other Customer', 'email': 'other@example.com', 'mobile': '9876501234', 'password': 'StrongPassword123!'}).json()
    headers = {'Authorization': f"Bearer {other['access_token']}"}
    assert client.get('/api/v1/cart', headers=headers).json()['items'] == []
    assert client.get('/api/v1/wishlist', headers=headers).json()['items'] == []
    assert client.delete(f'/api/v1/wishlist/items/{product.id}', headers=auth_headers).status_code == 204


def test_guest_merge_deduplicates_and_caps_to_stock(client: TestClient, db_session: Session, auth_headers: dict[str, str]):
    _, variant = _piece(db_session, 4)
    client.post('/api/v1/cart/items', json={'variant_id': str(variant.id), 'quantity': 2}, headers=auth_headers)
    response = client.post('/api/v1/cart/merge', json={'items': [{'variant_id': str(variant.id), 'quantity': 4}]}, headers=auth_headers)
    assert response.status_code == 200
    assert len(response.json()['items']) == 1
    assert response.json()['items'][0]['quantity'] == 4
