from datetime import UTC, datetime, timedelta

import jwt
from fastapi.testclient import TestClient
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.security import verify_password
from app.models import User

PASSWORD = 'StrongPassword123!'


def register(client: TestClient, email: str = 'customer@example.com', mobile: str = '9876543210') -> dict:
    response = client.post('/api/v1/auth/register', json={
        'full_name': 'Stillform Customer', 'email': email, 'mobile': mobile, 'password': PASSWORD,
    })
    assert response.status_code == 201, response.text
    return response.json()


def test_database_connection_health_uses_request_database(client: TestClient) -> None:
    response = client.get('/api/v1/health')
    assert response.status_code == 200
    assert response.json() == {'status': 'ok', 'database': 'ok'}


def test_register_hashes_password_and_returns_safe_user(client: TestClient, db_session: Session) -> None:
    result = register(client)
    assert 'password_hash' not in result['user']
    user = db_session.scalar(select(User).where(User.email == 'customer@example.com'))
    assert user is not None
    assert user.password_hash != PASSWORD
    assert user.password_hash.startswith('$argon2id$')
    assert verify_password(PASSWORD, user.password_hash)


def test_login_accepts_email_or_mobile(client: TestClient) -> None:
    register(client)
    by_email = client.post('/api/v1/auth/login', json={'identifier': 'CUSTOMER@example.com', 'password': PASSWORD})
    by_mobile = client.post('/api/v1/auth/login', json={'identifier': '+91 98765 43210', 'password': PASSWORD})
    assert by_email.status_code == 200
    assert by_mobile.status_code == 200
    assert by_email.json()['user']['email'] == 'customer@example.com'
    assert by_email.json()['token_type'] == 'bearer'
    assert 'refresh_token' not in by_email.json()
    assert client.cookies.get('stillform_refresh')
    cookie = next(value for value in by_email.headers.get_list('set-cookie') if value.startswith('stillform_refresh='))
    assert 'httponly' in cookie.lower()


def test_invalid_credentials_are_generic(client: TestClient) -> None:
    register(client)
    response = client.post('/api/v1/auth/login', json={'identifier': 'customer@example.com', 'password': 'WrongPassword123!'})
    assert response.status_code == 401
    assert response.json()['error']['code'] == 'invalid_credentials'
    assert 'customer@example.com' not in response.text


def test_duplicate_email_or_mobile_is_rejected(client: TestClient) -> None:
    register(client)
    response = client.post('/api/v1/auth/register', json={
        'full_name': 'Another Customer', 'email': 'customer@example.com', 'mobile': '9123456789', 'password': PASSWORD,
    })
    assert response.status_code == 409
    assert response.json()['error']['code'] == 'account_exists'


def test_token_validation_and_current_user(client: TestClient) -> None:
    result = register(client)
    token = result['access_token']
    current = client.get('/api/v1/auth/me', headers={'Authorization': f'Bearer {token}'})
    missing = client.get('/api/v1/auth/me')
    invalid = client.get('/api/v1/auth/me', headers={'Authorization': 'Bearer not-a-jwt'})
    assert current.status_code == 200
    assert current.json()['id'] == result['user']['id']
    assert 'password_hash' not in current.json()
    assert missing.status_code == 401
    assert invalid.status_code == 401


def test_expired_access_token_is_rejected(client: TestClient, db_session: Session) -> None:
    result = register(client)
    user = db_session.scalar(select(User).where(User.email == 'customer@example.com'))
    assert user is not None
    expired = jwt.encode({
        'sub': str(user.id), 'ver': user.token_version, 'typ': 'access',
        'iat': datetime.now(UTC) - timedelta(minutes=5), 'exp': datetime.now(UTC) - timedelta(minutes=1),
        'jti': 'expired-test-token',
    }, settings.jwt_secret_key.get_secret_value(), algorithm=settings.jwt_algorithm)
    response = client.get('/api/v1/auth/me', headers={'Authorization': f'Bearer {expired}'})
    assert response.status_code == 401


def test_refresh_rotates_and_logout_invalidates_tokens(client: TestClient) -> None:
    tokens = register(client)
    original_cookie = client.cookies.get('stillform_refresh')
    rotated = client.post('/api/v1/auth/refresh', headers={'X-Storefront-Request': 'refresh-v1'})
    assert rotated.status_code == 200
    assert 'refresh_token' not in rotated.json()
    old_refresh = client.post('/api/v1/auth/refresh', headers={'Cookie': f'stillform_refresh={original_cookie}', 'X-Storefront-Request': 'refresh-v1'})
    assert old_refresh.status_code == 401
    logout = client.post('/api/v1/auth/logout', headers={'Authorization': f"Bearer {rotated.json()['access_token']}"})
    assert logout.status_code == 200
    current = client.get('/api/v1/auth/me', headers={'Authorization': f"Bearer {rotated.json()['access_token']}"})
    next_refresh = client.post('/api/v1/auth/refresh', headers={'X-Storefront-Request': 'refresh-v1'})
    assert current.status_code == 401
    assert next_refresh.status_code == 401


def test_refresh_requires_same_site_request_header(client: TestClient) -> None:
    register(client)
    assert client.post('/api/v1/auth/refresh').status_code == 403


def test_customer_profile_addresses_and_orders_are_scoped(client: TestClient) -> None:
    registered = register(client)
    headers = {'Authorization': f"Bearer {registered['access_token']}"}
    profile = client.get('/api/v1/users/me', headers=headers)
    assert profile.status_code == 200
    assert profile.json()['email'] == 'customer@example.com'
    updated = client.patch('/api/v1/users/me', headers=headers, json={'full_name': 'Updated Stillform Customer'})
    assert updated.status_code == 200
    assert updated.json()['full_name'] == 'Updated Stillform Customer'

    created = client.post('/api/v1/addresses', headers=headers, json={
        'label': 'Home', 'full_name': 'Stillform Customer', 'mobile': '9876543210',
        'house_number': '12A', 'street': 'Garden Road', 'area': 'Central', 'city': 'Mumbai',
        'state': 'Maharashtra', 'pin_code': '400001', 'is_default': True,
    })
    assert created.status_code == 201
    listed = client.get('/api/v1/addresses', headers=headers)
    assert [address['id'] for address in listed.json()] == [created.json()['id']]
    assert client.get('/api/v1/orders/me', headers=headers).json() == []

    other = client.post('/api/v1/auth/register', json={
        'full_name': 'Other Customer', 'email': 'other@example.com', 'mobile': '9876543211', 'password': PASSWORD,
    }).json()
    other_headers = {'Authorization': f"Bearer {other['access_token']}"}
    assert client.get('/api/v1/addresses', headers=other_headers).json() == []
    assert client.get('/api/v1/orders/me', headers=other_headers).json() == []


def test_registration_validation_errors(client: TestClient) -> None:
    response = client.post('/api/v1/auth/register', json={
        'full_name': 'X', 'email': 'invalid', 'mobile': '123', 'password': 'weak',
    })
    assert response.status_code == 422
    assert response.json()['error']['code'] == 'validation_error'
    assert response.json()['error']['details']

