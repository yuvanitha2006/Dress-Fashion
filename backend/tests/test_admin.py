from decimal import Decimal

import httpx
from pydantic import SecretStr
from sqlalchemy import select
from sqlalchemy.orm import Session
from fastapi.testclient import TestClient

from app.core.config import settings
from app.models import User
from app import cli


def admin_headers(client: TestClient, db_session: Session) -> dict[str, str]:
    response = client.post('/api/v1/auth/register', json={
        'full_name': 'Store Owner', 'email': 'owner@example.com', 'mobile': '9876543221',
        'password': 'StoreOwnerPassword123!',
    })
    user = db_session.scalar(select(User).where(User.email == 'owner@example.com'))
    assert user is not None
    user.role = 'admin'
    db_session.commit()
    return {'Authorization': f"Bearer {response.json()['access_token']}"}


def test_admin_api_access_is_denied_to_customers(client: TestClient, auth_headers: dict[str, str]) -> None:
    assert client.get('/api/v1/admin/dashboard').status_code == 401
    assert client.get('/api/v1/admin/products', headers=auth_headers).status_code == 403
    assert client.post('/api/v1/admin/images', headers={**auth_headers, 'Content-Type': 'image/jpeg'}, content=b'bad').status_code == 403


def test_public_registration_cannot_assign_admin_role(client: TestClient, db_session: Session) -> None:
    response = client.post('/api/v1/auth/register', json={
        'full_name': 'Not an Admin', 'email': 'not-admin@example.com', 'mobile': '9876543230',
        'password': 'CustomerPassword123!', 'role': 'admin',
    })
    assert response.status_code == 201
    created = db_session.scalar(select(User).where(User.email == 'not-admin@example.com'))
    assert created is not None and created.role == 'customer'


def test_categories_load_edit_and_deactivate(client: TestClient, db_session: Session, auth_headers: dict[str, str]) -> None:
    headers = admin_headers(client, db_session)
    created = client.post('/api/v1/categories', headers=headers, json={'name': 'T-Shirts', 'slug': 't-shirts'})
    assert created.status_code == 201
    category_id = created.json()['id']
    listed = client.get('/api/v1/admin/categories', headers=headers)
    assert listed.status_code == 200 and any(row['id'] == category_id for row in listed.json())
    updated = client.patch(f'/api/v1/categories/{category_id}', headers=headers, json={'name': 'Printed T-Shirts'})
    assert updated.status_code == 200 and updated.json()['name'] == 'Printed T-Shirts'
    assert client.get('/api/v1/categories').json()[0]['name'] == 'Printed T-Shirts'
    assert client.delete(f'/api/v1/categories/{category_id}', headers=headers).status_code == 204
    assert all(row['id'] != category_id for row in client.get('/api/v1/categories').json())
    inactive = client.get('/api/v1/admin/categories', headers=headers).json()
    assert next(row for row in inactive if row['id'] == category_id)['is_active'] is False
    assert client.get('/api/v1/admin/categories', headers=auth_headers).status_code == 403


def test_first_admin_cli_prompts_without_echoing_password(db_session: Session, monkeypatch, capsys) -> None:
    answers = iter(['y', 'Store Owner', 'cli-owner@example.com', '+919876543234'])
    passwords = iter(['OwnerPasswordSecure123!', 'OwnerPasswordSecure123!'])
    monkeypatch.setattr('builtins.input', lambda _prompt='': next(answers))
    monkeypatch.setattr(cli.getpass, 'getpass', lambda _prompt='': next(passwords))
    monkeypatch.setattr(cli, 'SessionLocal', lambda: db_session)
    cli.create_first_admin()
    owner = db_session.scalar(select(User).where(User.email == 'cli-owner@example.com'))
    assert owner is not None and owner.role == 'admin'
    assert 'OwnerPasswordSecure123!' not in capsys.readouterr().out


def test_dashboard_product_category_variant_stock_and_archive(client: TestClient, db_session: Session, auth_headers: dict[str, str]) -> None:
    customer = db_session.scalar(select(User).where(User.email == 'test.customer@example.com'))
    assert customer is not None and customer.role == 'customer'
    headers = admin_headers(client, db_session)
    category = client.post('/api/v1/categories', headers=headers, json={
        'name': 'T-Shirts', 'slug': 't-shirts', 'description': 'Everyday tees',
    })
    assert category.status_code == 201
    second_category = client.post('/api/v1/categories', headers=headers, json={'name': 'Shorts', 'slug': 'shorts'})
    assert second_category.status_code == 201
    product = client.post('/api/v1/products', headers=headers, json={
        'category_id': category.json()['id'], 'collection': 'full-sleeve', 'name': 'Everyday Layer', 'slug': 'everyday-layer',
        'description': 'Soft cotton layer', 'is_new_arrival': True,
    })
    assert product.status_code == 201
    product_id = product.json()['id']
    variant = client.post(f'/api/v1/products/{product_id}/variants', headers=headers, json={
        'sku': 'LAYER-OLIVE-M', 'size': 'M', 'colour': 'Olive', 'price': '1299.00',
        'original_price': '1799.00', 'stock_quantity': 3,
    })
    assert variant.status_code == 201
    assert Decimal(variant.json()['original_price']) == Decimal('1799.00')
    assert client.get(f'/api/v1/admin/products/{product_id}', headers=headers).json()['is_active'] is False
    image = client.post(f'/api/v1/products/{product_id}/images', headers=headers, json={
        'image_url': 'https://cdn.example.com/stillform/layer.jpg', 'alt_text': 'Everyday layer', 'is_primary': True,
    })
    assert image.status_code == 201
    patched = client.patch(f"/api/v1/products/{product_id}", headers=headers, json={'name': 'Everyday Layer V2'})
    assert patched.status_code == 200 and patched.json()['name'] == 'Everyday Layer V2'
    published = client.patch(f'/api/v1/products/{product_id}', headers=headers, json={'is_active': True})
    assert published.status_code == 200 and published.json()['is_active'] is True
    stock = client.patch(f"/api/v1/products/{product_id}/variants/{variant.json()['id']}", headers=headers, json={'stock_quantity': 12})
    assert stock.status_code == 200 and stock.json()['stock_quantity'] == 12
    dashboard = client.get('/api/v1/admin/dashboard', headers=headers)
    assert dashboard.status_code == 200
    assert dashboard.json()['total_products'] == dashboard.json()['active_products'] == 1
    assert dashboard.json()['low_stock_products'] == 0
    assert dashboard.json()['total_categories'] == 2
    assert dashboard.json()['recent_updates'][0]['name'] == 'Everyday Layer V2'
    admin_list = client.get('/api/v1/admin/products', headers=headers)
    assert admin_list.status_code == 200 and len(admin_list.json()['items']) == 1
    assert admin_list.json()['items'][0]['collection_slug'] == 'full-sleeve'
    archived = client.delete(f'/api/v1/products/{product_id}', headers=headers)
    assert archived.status_code == 204
    assert client.get('/api/v1/products/everyday-layer', headers=headers).status_code == 404
    assert client.get('/api/v1/admin/dashboard', headers=headers).json()['active_products'] == 0


def test_admin_image_validation_and_cloudinary_upload(client: TestClient, monkeypatch, db_session: Session) -> None:
    headers = admin_headers(client, db_session)
    endpoint = '/api/v1/admin/images'
    monkeypatch.setattr(settings, 'cloudinary_cloud_name', '')
    monkeypatch.setattr(settings, 'cloudinary_api_key', '')
    monkeypatch.setattr(settings, 'cloudinary_api_secret', SecretStr(''))
    unsupported = client.post(endpoint, headers={**headers, 'Content-Type': 'image/gif'}, content=b'GIF89a')
    assert unsupported.status_code == 415
    invalid_content = client.post(endpoint, headers={**headers, 'Content-Type': 'image/png'}, content=b'not png')
    assert invalid_content.status_code == 415
    monkeypatch.setattr(settings, 'image_upload_max_bytes', 1024)
    too_large = client.post(endpoint, headers={**headers, 'Content-Type': 'image/jpeg'}, content=b'\xff\xd8\xff' + b'0' * 1022)
    assert too_large.status_code == 413
    monkeypatch.setattr(settings, 'image_upload_max_bytes', 5_242_880)
    valid_image = b'\xff\xd8\xff' + b'0' * 20
    not_configured = client.post(endpoint, headers={**headers, 'Content-Type': 'image/jpeg'}, content=valid_image)
    assert not_configured.status_code == 503

    class MockResponse:
        def raise_for_status(self):
            return None

        def json(self):
            return {'secure_url': 'https://res.cloudinary.com/demo/image/upload/v1/test.jpg', 'public_id': 'stillform/products/test', 'width': 40, 'height': 40, 'format': 'jpg'}

    class MockClient:
        def __init__(self, *args, **kwargs):
            pass

        async def __aenter__(self):
            return self

        async def __aexit__(self, *args):
            return None

        async def post(self, *args, **kwargs):
            assert kwargs['data']['api_key'] == 'public-test-key'
            assert kwargs['data']['signature'] != 'test-secret'
            return MockResponse()

    monkeypatch.setattr(settings, 'cloudinary_cloud_name', 'test-cloud')
    monkeypatch.setattr(settings, 'cloudinary_api_key', 'public-test-key')
    monkeypatch.setattr(settings, 'cloudinary_api_secret', SecretStr('test-secret'))
    monkeypatch.setattr(httpx, 'AsyncClient', MockClient)
    uploaded = client.post(endpoint, headers={**headers, 'Content-Type': 'image/jpeg', 'X-Image-Filename': 'front.jpg'}, content=valid_image)
    assert uploaded.status_code == 200
    assert uploaded.json()['image_url'].startswith('https://res.cloudinary.com/')
    assert 'test-secret' not in uploaded.text

