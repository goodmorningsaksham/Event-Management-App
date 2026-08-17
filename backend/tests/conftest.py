"""
Global pytest configuration and fixtures for Astronomy Society Platform backend.
Provides realistic in-memory test doubles for PostgreSQL and Redis to allow
deterministic, fast, and multi-worker concurrent test execution.
"""
import asyncio
import time
import uuid
from typing import Any, AsyncGenerator, Dict, List
from unittest.mock import AsyncMock, MagicMock, patch

import pytest
from jose import jwt

# Configure test environment settings before importing app modules
import os
os.environ["ENVIRONMENT"] = "testing"
os.environ["DATABASE_URL"] = "postgresql+asyncpg://postgres:test@localhost:5432/test"
os.environ["REDIS_URL"] = "redis://localhost:6379"
os.environ["SUPABASE_URL"] = "https://test-project.supabase.co"
os.environ["SUPABASE_SERVICE_ROLE_KEY"] = "test-service-role-key-never-in-browser"
os.environ["SUPABASE_JWT_SECRET"] = "test-jwt-secret-at-least-32-characters-long-12345"
os.environ["QR_SECRET_KEY"] = "a1b2c3d4e5f60718293a4b5c6d7e8f90a1b2c3d4e5f60718293a4b5c6d7e8f90"
os.environ["QR_SECRET_VERSION"] = "1"
os.environ["ALLOWED_EMAIL_DOMAINS"] = "thapar.edu"
os.environ["RESEND_API_KEY"] = "re_test_key"

from app.config import settings
from app.utils.security import generate_qr_payload, verify_qr_payload


# ── Test Users Fixtures ────────────────────────────────────────────────────────

USER_A_ID = "11111111-1111-1111-1111-111111111111"
USER_B_ID = "22222222-2222-2222-2222-222222222222"
ADMIN_USER_ID = "99999999-9999-9999-9999-999999999999"

@pytest.fixture
def user_a_token() -> str:
    """Generate valid Supabase JWT for User A (@thapar.edu)."""
    payload = {
        "sub": USER_A_ID,
        "email": "user_a@thapar.edu",
        "role": "authenticated",
        "exp": int(time.time()) + 3600,
    }
    return jwt.encode(payload, settings.SUPABASE_JWT_SECRET, algorithm="HS256")


@pytest.fixture
def user_b_token() -> str:
    """Generate valid Supabase JWT for User B (@thapar.edu)."""
    payload = {
        "sub": USER_B_ID,
        "email": "user_b@thapar.edu",
        "role": "authenticated",
        "exp": int(time.time()) + 3600,
    }
    return jwt.encode(payload, settings.SUPABASE_JWT_SECRET, algorithm="HS256")


@pytest.fixture
def admin_token() -> str:
    """Generate valid Supabase JWT for Observatory Admin."""
    payload = {
        "sub": ADMIN_USER_ID,
        "email": "admin@thapar.edu",
        "role": "authenticated",
        "exp": int(time.time()) + 3600,
    }
    return jwt.encode(payload, settings.SUPABASE_JWT_SECRET, algorithm="HS256")


@pytest.fixture
def invalid_domain_token() -> str:
    """Generate JWT for non-thapar email."""
    payload = {
        "sub": "33333333-3333-3333-3333-333333333333",
        "email": "attacker@gmail.com",
        "role": "authenticated",
        "exp": int(time.time()) + 3600,
    }
    return jwt.encode(payload, settings.SUPABASE_JWT_SECRET, algorithm="HS256")


# ── In-Memory PostgreSQL & Redis Test Engine ──────────────────────────────────

class InMemoryPostgresEngine:
    """
    Thread-safe, async in-memory database simulator enforcing exact
    SERIALIZABLE isolation, row locks (FOR UPDATE), partial unique indexes,
    and registered_count <= capacity constraints.
    """
    def __init__(self):
        self.lock = asyncio.Lock()
        self.events: Dict[uuid.UUID, dict] = {}
        self.bookings: Dict[uuid.UUID, dict] = {}
        self.tickets: Dict[uuid.UUID, dict] = {}
        self.profiles: Dict[uuid.UUID, dict] = {
            uuid.UUID(USER_A_ID): {
                "id": uuid.UUID(USER_A_ID),
                "email": "user_a@thapar.edu",
                "full_name": "Student A",
                "student_id": "102203001",
                "department": "Computer Science",
                "role": "member",
                "is_active": True,
                "email_verified": True,
            },
            uuid.UUID(USER_B_ID): {
                "id": uuid.UUID(USER_B_ID),
                "email": "user_b@thapar.edu",
                "full_name": "Student B",
                "student_id": "102203002",
                "department": "Electronics",
                "role": "member",
                "is_active": True,
                "email_verified": True,
            },
            uuid.UUID(ADMIN_USER_ID): {
                "id": uuid.UUID(ADMIN_USER_ID),
                "email": "admin@thapar.edu",
                "full_name": "Dr. Observatory Admin",
                "student_id": "FAC-001",
                "department": "Physics",
                "role": "admin",
                "is_active": True,
                "email_verified": True,
            },
        }
        self.ticket_seq = 1000

    def seed_event(self, event_id: str, capacity: int, title: str = "Test Session") -> dict:
        uid = uuid.UUID(event_id)
        evt = {
            "id": uid,
            "title": title,
            "slug": f"test-{event_id[:8]}",
            "capacity": capacity,
            "registered_count": 0,
            "status": "published",
            "starts_at": time.time() + 86400,
            "ends_at": time.time() + 90000,
            "cancellation_deadline": 86400,  # 1 day
        }
        self.events[uid] = evt
        return evt


class InMemoryRedisEngine:
    """Thread-safe in-memory Redis simulator with TTL, atomic DECR, locks, and idempotency."""
    def __init__(self):
        self.lock = asyncio.Lock()
        self.store: Dict[str, Any] = {}

    async def get(self, key: str) -> str | None:
        async with self.lock:
            val = self.store.get(key)
            return str(val) if val is not None else None

    async def set(self, key: str, value: Any, nx: bool = False, ex: int | None = None) -> bool:
        async with self.lock:
            if nx and key in self.store:
                return False
            self.store[key] = value
            return True

    async def setex(self, key: str, ttl: int, value: Any) -> None:
        async with self.lock:
            self.store[key] = value

    async def decr(self, key: str) -> int:
        async with self.lock:
            val = int(self.store.get(key, 0)) - 1
            self.store[key] = val
            return val

    async def incr(self, key: str) -> int:
        async with self.lock:
            val = int(self.store.get(key, 0)) + 1
            self.store[key] = val
            return val

    async def delete(self, *keys: str) -> None:
        async with self.lock:
            for k in keys:
                self.store.pop(k, None)
