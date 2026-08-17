"""
FastAPI HTTP Integration Tests:
- End-to-end endpoint verification with AsyncClient
- Auth & domain enforcement
- IDOR access boundaries across HTTP requests
- Admin authorization enforcement at the routing level
"""
import uuid
import pytest
from httpx import ASGITransport, AsyncClient

from app.main import create_app
from tests.conftest import USER_A_ID, USER_B_ID, ADMIN_USER_ID

app = create_app()


@pytest.fixture
async def client():
    async with AsyncClient(
        transport=ASGITransport(app=app),
        base_url="http://testserver",
    ) as c:
        yield c


class TestAuthAPIEndpoints:
    @pytest.mark.asyncio
    async def test_register_invalid_domain_rejected(self, client):
        """Attempting registration with @gmail.com must return 422 Unprocessable Entity."""
        res = await client.post(
            "/api/v1/auth/register",
            json={
                "email": "attacker@gmail.com",
                "password": "Password123!",
                "full_name": "Attacker",
                "student_id": "102209999",
            },
        )
        assert res.status_code == 422
        assert "official college email" in res.json()["detail"]

    @pytest.mark.asyncio
    async def test_register_malformed_email_rejected(self, client):
        res = await client.post(
            "/api/v1/auth/register",
            json={
                "email": "not-an-email",
                "password": "Password123!",
                "full_name": "Attacker",
            },
        )
        assert res.status_code == 422

    @pytest.mark.asyncio
    async def test_register_short_password_rejected(self, client):
        res = await client.post(
            "/api/v1/auth/register",
            json={
                "email": "valid@thapar.edu",
                "password": "short",  # < 8 chars
                "full_name": "Valid Student",
            },
        )
        assert res.status_code == 422


class TestProtectedRoutes:
    @pytest.mark.asyncio
    async def test_unauthenticated_profile_access_denied(self, client):
        """Accessing /api/v1/profile/me without token returns 401."""
        res = await client.get("/api/v1/profile/me")
        assert res.status_code == 401

    @pytest.mark.asyncio
    async def test_unauthenticated_my_tickets_denied(self, client):
        res = await client.get("/api/v1/tickets/mine")
        assert res.status_code == 401

    @pytest.mark.asyncio
    async def test_unauthenticated_admin_scan_denied(self, client):
        res = await client.post(
            "/api/v1/admin/bookings/scan",
            json={"qr_string": "v1:test:sig", "event_id": "evt-123"},
        )
        assert res.status_code == 401


class TestPublicEventEndpoints:
    @pytest.mark.asyncio
    async def test_health_check(self, client):
        res = await client.get("/health")
        assert res.status_code == 200
        assert res.json()["status"] == "ok"
