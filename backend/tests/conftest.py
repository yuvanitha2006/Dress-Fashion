import os
from collections.abc import Iterator
from uuid import uuid4

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, event, text
from sqlalchemy.orm import sessionmaker

os.environ.setdefault('JWT_SECRET_KEY', 'test-only-secret-key-not-for-any-deployment-123456789')

from app.core.config import settings  # noqa: E402
from app.api.deps import get_session  # noqa: E402
from app.db.base import Base  # noqa: E402
from app.main import app  # noqa: E402


@pytest.fixture
def database() -> Iterator[sessionmaker]:
    if not settings.database_url.startswith('postgresql+'):
        pytest.fail('Backend tests require PostgreSQL; SQLite is intentionally not supported.')

    schema = f'stillform_test_{uuid4().hex}'
    admin_engine = create_engine(settings.database_url, pool_pre_ping=True)
    with admin_engine.begin() as connection:
        connection.execute(text(f'CREATE SCHEMA "{schema}"'))

    engine = create_engine(settings.database_url, pool_pre_ping=True)

    @event.listens_for(engine, 'connect')
    def set_test_search_path(dbapi_connection, _connection_record) -> None:
        cursor = dbapi_connection.cursor()
        cursor.execute(f'SET search_path TO "{schema}"')
        cursor.close()

    Base.metadata.create_all(engine)
    factory = sessionmaker(bind=engine, autoflush=False, expire_on_commit=False)
    try:
        yield factory
    finally:
        Base.metadata.drop_all(engine)
        engine.dispose()
        with admin_engine.begin() as connection:
            connection.execute(text(f'DROP SCHEMA "{schema}" CASCADE'))
        admin_engine.dispose()


@pytest.fixture
def db_session(database: sessionmaker):
    session = database()
    try:
        yield session
    finally:
        session.close()


@pytest.fixture
def client(database: sessionmaker) -> Iterator[TestClient]:
    def override_session():
        session = database()
        try:
            yield session
        finally:
            session.close()

    app.dependency_overrides[get_session] = override_session
    with TestClient(app) as test_client:
        yield test_client
    app.dependency_overrides.clear()


@pytest.fixture
def auth_headers(client: TestClient) -> dict[str, str]:
    response = client.post('/api/v1/auth/register', json={
        'full_name': 'Test Customer',
        'email': 'test.customer@example.com',
        'mobile': '9876543210',
        'password': 'StrongPassword123!',
    })
    assert response.status_code == 201
    return {'Authorization': f"Bearer {response.json()['access_token']}"}

