"""
Authentication, Authorization, and IDOR Prevention Tests:
- Token validation & claim extraction
- Server-side role resolution from DB (never trusting client JWT role)
- IDOR defense: User A cannot retrieve or cancel User B's tickets
- Admin route enforcement: Normal members get 403 Forbidden
"""
import uuid
import pytest
from fastapi import HTTPException

from app.dependencies import require_admin, verify_resource_ownership
from app.utils.security import verify_supabase_jwt
from tests.conftest import USER_A_ID, USER_B_ID, ADMIN_USER_ID


class TestAuthAndTokens:
    def test_verify_valid_token(self, user_a_token):
        claims = verify_supabase_jwt(user_a_token)
        assert claims["sub"] == USER_A_ID
        assert claims["email"] == "user_a@thapar.edu"

    def test_invalid_token_rejected(self):
        with pytest.raises(ValueError, match="Invalid or expired token"):
            verify_supabase_jwt("invalid.garbage.token")

    def test_wrong_secret_rejected(self):
        from jose import jwt
        tampered_token = jwt.encode(
            {"sub": USER_A_ID}, "wrong-secret-key-that-does-not-match", algorithm="HS256"
        )
        with pytest.raises(ValueError, match="Invalid or expired token"):
            verify_supabase_jwt(tampered_token)


class TestRoleBasedAccessControl:
    @pytest.mark.asyncio
    async def test_normal_user_denied_admin(self):
        """Member role must be rejected with 403 from admin operations."""
        normal_user_profile = {
            "id": USER_A_ID,
            "email": "user_a@thapar.edu",
            "role": "member",
            "is_active": True,
            "email_verified": True,
        }
        with pytest.raises(HTTPException) as exc_info:
            await require_admin(normal_user_profile)
        assert exc_info.value.status_code == 403
        assert "Admin access required" in exc_info.value.detail

    @pytest.mark.asyncio
    async def test_admin_user_allowed(self):
        """Admin profile passes admin gate."""
        admin_profile = {
            "id": ADMIN_USER_ID,
            "email": "admin@thapar.edu",
            "role": "admin",
            "is_active": True,
            "email_verified": True,
        }
        result = await require_admin(admin_profile)
        assert result["role"] == "admin"


class TestIDORPrevention:
    def test_owner_access_allowed(self):
        """User accessing their own resource must succeed."""
        # No exception raised
        verify_resource_ownership(USER_A_ID, USER_A_ID)

    def test_foreign_user_access_forbidden(self):
        """User A accessing User B's resource must raise 403 Forbidden."""
        with pytest.raises(HTTPException) as exc_info:
            verify_resource_ownership(USER_B_ID, USER_A_ID)
        assert exc_info.value.status_code == 403
        assert "Access denied" in exc_info.value.detail
