from fastapi.testclient import TestClient
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models import Category, User


def promote_to_admin(client: TestClient, db_session: Session) -> dict[str, str]:
    token = client.post('/api/v1/auth/register', json={
        'full_name': 'Catalog Admin', 'email': 'admin@example.com', 'mobile': '9876543211',
        'password': 'StrongPassword123!',
    }).json()['access_token']
    user = db_session.scalar(select(User).where(User.email == 'admin@example.com'))
    assert user is not None
    user.role = 'admin'
    db_session.commit()
    return {'Authorization': f'Bearer {token}'}


def test_category_api_and_admin_permissions(client: TestClient, db_session: Session, auth_headers: dict[str, str]) -> None:
    denied = client.post('/api/v1/categories', headers=auth_headers, json={'name': 'Tops', 'slug': 'tops'})
    assert denied.status_code == 403
    admin_headers = promote_to_admin(client, db_session)
    reserved = client.post('/api/v1/categories', headers=admin_headers, json={
        'name': 'Full Sleeve', 'slug': 'full-sleeve', 'description': 'Long-sleeve essentials',
    })
    assert reserved.status_code == 409
    created = client.post('/api/v1/categories', headers=admin_headers, json={
        'name': 'T-Shirts', 'slug': 't-shirts', 'description': 'Long-sleeve essentials',
    })
    assert created.status_code == 201
    listed = client.get('/api/v1/categories')
    fetched = client.get('/api/v1/categories/t-shirts')
    assert listed.status_code == 200
    assert len(listed.json()) == 1
    assert fetched.json()['id'] == created.json()['id']


def test_product_api_variants_images_filters_and_pagination(client: TestClient, db_session: Session) -> None:
    admin_headers = promote_to_admin(client, db_session)
    category = client.post('/api/v1/categories', headers=admin_headers, json={
        'name': 'Full-sleeve T-shirts', 'slug': 'full-sleeve-t-shirts',
    }).json()
    product_response = client.post('/api/v1/products', headers=admin_headers, json={
        'category_id': category['id'], 'collection': 'full-sleeve', 'name': 'Everyday Long Sleeve Tee',
        'slug': 'everyday-long-sleeve-tee', 'description': 'Soft cotton everyday layer',
    })
    assert product_response.status_code == 201
    product_id = product_response.json()['id']
    low_variant = client.post(f'/api/v1/products/{product_id}/variants', headers=admin_headers, json={
        'sku': 'TEE-STONE-M', 'size': 'M', 'colour': 'Stone', 'price': '1290.00', 'stock_quantity': 8,
    })
    high_variant = client.post(f'/api/v1/products/{product_id}/variants', headers=admin_headers, json={
        'sku': 'TEE-BLACK-L', 'size': 'L', 'colour': 'Black', 'price': '1490.00', 'stock_quantity': 4,
    })
    assert low_variant.status_code == high_variant.status_code == 201
    image = client.post(f'/api/v1/products/{product_id}/images', headers=admin_headers, json={
        'image_url': 'https://cdn.example.com/stillform/tee.jpg', 'alt_text': 'Stone long-sleeve tee', 'is_primary': True,
    })
    assert image.status_code == 201
    assert client.patch(f'/api/v1/products/{product_id}', headers=admin_headers, json={'is_active': True}).status_code == 200
    filtered = client.get('/api/v1/products', params={
        'collection': 'full-sleeve', 'category': 'full-sleeve-t-shirts', 'min_price': 1300, 'max_price': 1500,
        'size': 'L', 'colour': 'black',
        'page': 1, 'page_size': 1, 'sort': 'price_asc',
    })
    assert filtered.status_code == 200
    page = filtered.json()
    assert page['pagination'] == {'page': 1, 'page_size': 1, 'total': 1, 'pages': 1}
    assert page['items'][0]['slug'] == 'everyday-long-sleeve-tee'
    detail = client.get('/api/v1/products/everyday-long-sleeve-tee')
    assert detail.status_code == 200
    assert {variant['size'] for variant in detail.json()['variants']} == {'M', 'L'}
    assert detail.json()['images'][0]['is_primary'] is True
    invalid_range = client.get('/api/v1/products', params={'min_price': 2000, 'max_price': 1000})
    assert invalid_range.status_code == 422


def test_product_mutations_require_admin(client: TestClient, auth_headers: dict[str, str]) -> None:
    response = client.post('/api/v1/products', headers=auth_headers, json={})
    assert response.status_code == 403


def test_admin_variant_validation_is_enforced(client: TestClient, db_session: Session) -> None:
    admin_headers = promote_to_admin(client, db_session)
    category = Category(name='Sportswear', slug='sportswear')
    db_session.add(category); db_session.commit(); db_session.refresh(category)
    product = client.post('/api/v1/products', headers=admin_headers, json={
        'category_id': str(category.id), 'collection': 'full-sleeve', 'name': 'Training Layer', 'slug': 'training-layer',
    }).json()
    response = client.post(f"/api/v1/products/{product['id']}/variants", headers=admin_headers, json={
        'sku': 'TRAIN-XS', 'size': 'XS', 'colour': 'Olive', 'price': '-1', 'stock_quantity': -1,
    })
    assert response.status_code == 422

