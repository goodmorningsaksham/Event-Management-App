"""
Rate limiting middleware using Redis sliding window algorithm.
Implemented as FastAPI middleware — applied before route handlers.
"""
import time
from collections.abc import Callable

import structlog
from fastapi import Request, Response
from fastapi.responses import JSONResponse
from starlette.middleware.base import BaseHTTPMiddleware

from app.config import settings
from app.services.cache_service import redis_client

log = structlog.get_logger(__name__)

# Routes that have strict rate limiting
BOOKING_PATHS = {"/api/v1/events"}  # Matched by prefix


class RateLimitMiddleware(BaseHTTPMiddleware):
    async def dispatch(self, request: Request, call_next: Callable) -> Response:
        path = request.url.path

        # Only rate-limit booking-related POST requests
        is_booking_request = (
            request.method == "POST"
            and any(path.startswith(p) for p in BOOKING_PATHS)
            and path.endswith("/register")
        )

        if is_booking_request:
            # Extract user ID from Authorization header (if present)
            user_id = await self._extract_user_id(request)
            client_ip = self._get_client_ip(request)

            rate_limit_result = await self._check_limits(user_id, client_ip)
            if not rate_limit_result["allowed"]:
                log.warning(
                    "Rate limit exceeded",
                    user_id=user_id,
                    ip=client_ip,
                    reason=rate_limit_result["reason"],
                )
                return JSONResponse(
                    status_code=429,
                    content={
                        "detail": "Too many requests. Please wait before trying again.",
                        "retry_after": rate_limit_result.get("retry_after", 60),
                    },
                    headers={"Retry-After": str(rate_limit_result.get("retry_after", 60))},
                )

        return await call_next(request)

    async def _check_limits(self, user_id: str | None, client_ip: str) -> dict:
        """Check all rate limit tiers. Returns allowed=False on first breach."""
        try:
            # Per-user limit (stricter)
            if user_id:
                allowed, count = await redis_client.check_rate_limit(
                    key=f"booking:user:{user_id}",
                    max_requests=settings.RATE_LIMIT_BOOKING_PER_USER_PER_MINUTE,
                    window_seconds=60,
                )
                if not allowed:
                    return {"allowed": False, "reason": "user_limit", "retry_after": 60}

            # Per-IP limit
            allowed, count = await redis_client.check_rate_limit(
                key=f"booking:ip:{client_ip}",
                max_requests=settings.RATE_LIMIT_BOOKING_PER_IP_PER_MINUTE,
                window_seconds=60,
            )
            if not allowed:
                return {"allowed": False, "reason": "ip_limit", "retry_after": 60}

            return {"allowed": True}

        except Exception as e:
            # Redis unavailable — allow through (fail open)
            # The DB transaction is still the safety net
            log.warning("Rate limiter unavailable", error=str(e))
            return {"allowed": True}

    async def _extract_user_id(self, request: Request) -> str | None:
        """Extract user ID from JWT without blocking — failure returns None."""
        try:
            auth_header = request.headers.get("Authorization", "")
            if not auth_header.startswith("Bearer "):
                return None
            from app.utils.security import verify_supabase_jwt
            claims = verify_supabase_jwt(auth_header[7:])
            return claims.get("sub")
        except Exception:
            return None

    def _get_client_ip(self, request: Request) -> str:
        """Extract real IP respecting common proxy headers."""
        # Trust X-Forwarded-For only in production behind known proxy
        forwarded_for = request.headers.get("X-Forwarded-For")
        if forwarded_for:
            # Take the first (original client) IP
            return forwarded_for.split(",")[0].strip()
        return request.client.host if request.client else "unknown"
