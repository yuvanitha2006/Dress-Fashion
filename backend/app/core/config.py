from functools import lru_cache

from pydantic import Field, SecretStr
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file='.env', env_file_encoding='utf-8', extra='ignore', case_sensitive=False
    )

    app_name: str = 'Stillform API'
    app_env: str = 'development'
    debug: bool = False
    database_url: str = Field(min_length=1)
    jwt_secret_key: SecretStr = Field(min_length=32)
    jwt_algorithm: str = 'HS256'
    access_token_minutes: int = Field(default=15, ge=1, le=120)
    refresh_token_days: int = Field(default=14, ge=1, le=90)
    password_reset_minutes: int = Field(default=30, ge=5, le=120)
    cors_origins: str = 'http://localhost:5173,http://127.0.0.1:5173'
    api_v1_prefix: str = '/api/v1'
    cloudinary_cloud_name: str | None = None
    cloudinary_api_key: str | None = None
    cloudinary_api_secret: SecretStr | None = None
    image_upload_max_bytes: int = Field(default=5_242_880, ge=1024, le=25_000_000)

    @property
    def allowed_origins(self) -> list[str]:
        return [origin.strip() for origin in self.cors_origins.split(',') if origin.strip()]


@lru_cache
def get_settings() -> Settings:
    return Settings()


settings = get_settings()
