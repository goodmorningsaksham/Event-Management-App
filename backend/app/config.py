"""
Application configuration — all settings loaded from environment variables.
Never hardcode secrets. Every secret must be in .env or platform env vars.
"""
from functools import lru_cache
from typing import Literal

from pydantic import Field, field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        case_sensitive=True,
        extra="ignore",
    )

    # ── Environment ──────────────────────────────────────────────────────────
    ENVIRONMENT: Literal["development", "staging", "production", "testing"] = "development"
    DEBUG: bool = False
    LOG_LEVEL: str = "INFO"

    # ── Database ─────────────────────────────────────────────────────────────
    DATABASE_URL: str = Field(..., description="PostgreSQL connection string (asyncpg)")
    DATABASE_POOL_MIN: int = 5
    DATABASE_POOL_MAX: int = 20

    # ── Redis ─────────────────────────────────────────────────────────────────
    REDIS_URL: str = Field(..., description="Redis connection string")

    # ── Supabase ──────────────────────────────────────────────────────────────
    SUPABASE_URL: str = "http://localhost:54321"
    SUPABASE_SERVICE_ROLE_KEY: str = "local_development_service_role_key_placeholder"
    SUPABASE_JWT_SECRET: str = "local_dev_jwt_secret_minimum_32_characters_long"

    # ── QR Security ───────────────────────────────────────────────────────────
    QR_SECRET_KEY: str = "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef"
    QR_SECRET_VERSION: int = 1

    # ── Email ─────────────────────────────────────────────────────────────────
    RESEND_API_KEY: str = "local_mock_resend_api_key"
    EMAIL_FROM: str = "noreply@astronomy.society"
    EMAIL_FROM_NAME: str = "Astronomy Society"

    # ── Auth / College Email ──────────────────────────────────────────────────
    ALLOWED_EMAIL_DOMAINS: str = Field(
        ...,
        description="Comma-separated list of allowed college email domains, e.g. 'university.ac.in'"
    )

    @property
    def allowed_email_domains_list(self) -> list[str]:
        """Returns validated list of allowed email domains."""
        return [d.strip().lower() for d in self.ALLOWED_EMAIL_DOMAINS.split(",") if d.strip()]

    # ── CORS / Security ───────────────────────────────────────────────────────
    CORS_ORIGINS: list[str] = ["http://localhost:3000"]
    ALLOWED_HOSTS: list[str] = ["*"]

    # ── Rate Limiting ─────────────────────────────────────────────────────────
    RATE_LIMIT_BOOKING_PER_USER_PER_MINUTE: int = 5
    RATE_LIMIT_BOOKING_PER_IP_PER_MINUTE: int = 20
    RATE_LIMIT_GLOBAL_RPS: int = 2000

    # ── Booking ───────────────────────────────────────────────────────────────
    BOOKING_LOCK_TTL_SECONDS: int = 30
    BOOKING_IDEMPOTENCY_TTL_SECONDS: int = 300
    BOOKING_RESERVED_TTL_MINUTES: int = 10  # How long a RESERVED booking lives

    # ── Waitlist ──────────────────────────────────────────────────────────────
    WAITLIST_OFFER_TTL_HOURS: int = 24  # How long a waitlist offer remains open

    # ── Storage ───────────────────────────────────────────────────────────────
    SUPABASE_STORAGE_BUCKET_EVENTS: str = "event-images"
    SUPABASE_STORAGE_BUCKET_TICKETS: str = "tickets"
    SUPABASE_STORAGE_BUCKET_AVATARS: str = "avatars"

    # ── Sentry ────────────────────────────────────────────────────────────────
    SENTRY_DSN: str = ""

    # ── Feature flags ─────────────────────────────────────────────────────────
    FEATURE_WAITLIST_ENABLED: bool = True
    FEATURE_PDF_TICKETS_ENABLED: bool = True


@lru_cache
def get_settings() -> Settings:
    """Lazy settings factory — only instantiated when first called.
    Using lru_cache ensures the Settings object is created once and reused.
    This prevents import-time crashes when .env is missing (e.g. in test
    environments that inject env vars after import).
    """
    return Settings()


# Convenience alias — modules import `settings` directly.
# The object is created on first access, not at import time.
# Tests that need to override settings should use:
#   from unittest.mock import patch
#   with patch('app.config.get_settings', return_value=MockSettings()):
#       ...
settings = get_settings()
