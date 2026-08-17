"""
FastAPI dependencies — reusable injectable dependencies for auth, roles, DB, Redis.

Design: Roles are ALWAYS fetched from the database.
        JWT claims are only used to extract the user UUID.
        Never trust client-provided role information.
"""
from typing import Annotated
from uuid import UUID

import structlog
from fastapi import Depends, Header, HTTPException, Request, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer

from app.config import settings
from app.db.connection import db_pool
from app.utils.security import verify_supabase_jwt

log = structlog.get_logger(__name__)

bearer_scheme = HTTPBearer(auto_error=False)


# ── Auth Dependencies ─────────────────────────────────────────────────────────

async def get_current_user_id(
    credentials: Annotated[HTTPAuthorizationCredentials | None, Depends(bearer_scheme)],
) -> str:
    """
    Verify the JWT and return the authenticated user's UUID.
    Raises 401 if token is missing, expired, or invalid.
    """
    if not credentials:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authentication required",
            headers={"WWW-Authenticate": "Bearer"},
        )

    try:
        claims = verify_supabase_jwt(credentials.credentials)
        user_id = claims.get("sub")
        if not user_id:
            raise ValueError("Missing subject claim")
        return user_id
    except ValueError as e:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or expired token",
            headers={"WWW-Authenticate": "Bearer"},
        ) from e


async def get_current_user(
    user_id: Annotated[str, Depends(get_current_user_id)],
) -> dict:
    """
    Fetch full user profile from DB including role.
    Raises 401 if user not found or inactive.
    """
    row = await db_pool.fetchrow(
        """
        SELECT id, email, full_name, role, is_active, email_verified
        FROM public.profiles
        WHERE id = $1
        """,
        UUID(user_id),
    )

    if not row:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="User not found",
        )

    if not row["is_active"]:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Account is suspended",
        )

    if not row["email_verified"]:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Email verification required",
        )

    return dict(row)


async def require_admin(
    user: Annotated[dict, Depends(get_current_user)],
) -> dict:
    """
    Require admin or super_admin role.
    Role is fetched from DB — never from JWT claims.
    """
    if user["role"] not in ("admin", "super_admin"):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Admin access required",
        )
    return user


async def require_super_admin(
    user: Annotated[dict, Depends(get_current_user)],
) -> dict:
    """Require super_admin role — for destructive / audit-sensitive operations."""
    if user["role"] != "super_admin":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Super admin access required",
        )
    return user


# ── IDOR Prevention Helper ────────────────────────────────────────────────────

def verify_resource_ownership(resource_user_id: str | UUID, current_user_id: str | UUID) -> None:
    """
    Verify the authenticated user owns the resource.
    Raises 403 if they do not.

    Use this in every endpoint that accesses user-specific data.
    """
    if str(resource_user_id) != str(current_user_id):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Access denied",
        )


# ── Idempotency ───────────────────────────────────────────────────────────────

async def get_idempotency_key(
    x_idempotency_key: Annotated[str | None, Header()] = None,
) -> str | None:
    """Extract the optional X-Idempotency-Key header for booking requests."""
    return x_idempotency_key


# ── Type aliases for use in route functions ───────────────────────────────────

CurrentUserId = Annotated[str, Depends(get_current_user_id)]
CurrentUser = Annotated[dict, Depends(get_current_user)]
AdminUser = Annotated[dict, Depends(require_admin)]
SuperAdminUser = Annotated[dict, Depends(require_super_admin)]
IdempotencyKey = Annotated[str | None, Depends(get_idempotency_key)]
